import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { CLIENT_READERS, MAX_CLIENT_LIMIT_MINUTES, canManageClients, type ClientDirectoryCommand, type DirectoryClient } from '@/contracts/clients';
import type { RoleKey } from '@/contracts/domain';
import { success, type Result } from '@/contracts/results';
import { AuditWriter, MysqlAuditSink } from '@/server/audit/writer';
import { indistinguishableNotFound } from '@/server/authorization/policy';
import { invalid } from '@/server/time/validation';

const view = (row: RowDataPacket): DirectoryClient => ({
  id: String(row.id), name: String(row.name), isActive: Boolean(row.is_active),
  weeklyLimitMinutes: row.weekly_limit_minutes === null ? null : Number(row.weekly_limit_minutes),
  monthlyLimitMinutes: row.monthly_limit_minutes === null ? null : Number(row.monthly_limit_minutes),
});
const clientColumns = 'id,name,is_active,weekly_limit_minutes,monthly_limit_minutes';
const hourLimitColumns = {
  weeklyLimitMinutes: 'weekly_limit_minutes',
  monthlyLimitMinutes: 'monthly_limit_minutes',
} as const;

export async function isActiveClient(db: Pool | PoolConnection, id: string) {
  return (await activeClientName(db, id)) !== null;
}

export async function activeClientName(db: Pool | PoolConnection, id: string): Promise<string | null> {
  const [rows] = await db.execute<RowDataPacket[]>(
    'SELECT name FROM clients WHERE id=? AND is_active=TRUE FOR SHARE', [id],
  );
  return rows[0] ? String(rows[0].name) : null;
}

export async function manageClients(
  pool: Pool, actor: { userId: string; roles: readonly RoleKey[] }, command: ClientDirectoryCommand,
): Promise<Result<readonly DirectoryClient[]>> {
  if (!CLIENT_READERS.some(role => actor.roles.includes(role))) return indistinguishableNotFound();
  const manager = canManageClients(actor.roles);
  if (command.action === 'list') {
    if (command.includeArchived && !manager) return indistinguishableNotFound();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT ${clientColumns} FROM clients ${command.includeArchived ? '' : 'WHERE is_active=TRUE'} ORDER BY is_active DESC,name`,
    );
    return success(rows.map(view));
  }
  if (!manager) return indistinguishableNotFound();

  const limitUpdates: string[] = [];
  const limitValues: (number | null)[] = [];
  if (command.action === 'setHourLimits' || command.action === 'create') {
    for (const field of ['weeklyLimitMinutes', 'monthlyLimitMinutes'] as const) {
      const value = command[field];
      if (value === undefined) continue;
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > MAX_CLIENT_LIMIT_MINUTES)) {
        return invalid(field, 'Enter a valid hour limit or leave it blank.');
      }
      if (command.action === 'setHourLimits') {
        limitUpdates.push(`${hourLimitColumns[field]}=?`);
        limitValues.push(value);
      }
    }
    if (command.action === 'setHourLimits' && !limitUpdates.length) {
      return invalid('hourLimits', 'Enter or change a weekly or monthly limit.');
    }
  }

  const name = 'name' in command ? command.name.trim().replace(/\s+/gu, ' ') : null;
  if (name !== null && (!name || name.length > 120)) {
    return invalid('name', 'Enter a client name of up to 120 characters.');
  }
  const id = command.action === 'create' ? randomUUID() : command.id;
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    let before: DirectoryClient | null = null;
    if (command.action !== 'create') {
      const [rows] = await db.execute<RowDataPacket[]>(`SELECT ${clientColumns} FROM clients WHERE id=? FOR UPDATE`, [id]);
      if (!rows[0]) {
        await db.rollback();
        return indistinguishableNotFound();
      }
      before = view(rows[0]);
    }
    if (command.action === 'create') {
      await db.execute('INSERT INTO clients(id,name,weekly_limit_minutes,monthly_limit_minutes) VALUES(?,?,?,?)', [
        id, name, command.weeklyLimitMinutes ?? null, command.monthlyLimitMinutes ?? null,
      ]);
    } else if (command.action === 'rename') {
      await db.execute('UPDATE clients SET name=? WHERE id=?', [name, id]);
    } else if (command.action === 'setHourLimits') {
      await db.execute(`UPDATE clients SET ${limitUpdates.join(',')} WHERE id=?`, [...limitValues, id]);
    } else {
      await db.execute('UPDATE clients SET is_active=? WHERE id=?', [command.isActive, id]);
    }
    const [updated] = await db.execute<RowDataPacket[]>(`SELECT ${clientColumns} FROM clients WHERE id=?`, [id]);
    const after = view(updated[0]);
    await new AuditWriter(new MysqlAuditSink(db)).append({
      actorUserId: actor.userId, action: `client.${command.action}`, resourceType: 'client',
      resourceId: id, scope: {}, correlationId: randomUUID(), before, after,
    });
    await db.commit();
    return success([after]);
  } catch (error) {
    await db.rollback();
    if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
      return invalid('name', 'A client with that name already exists. Check the archived list too.');
    }
    throw error;
  } finally {
    db.release();
  }
}
