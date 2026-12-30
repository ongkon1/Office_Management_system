import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { CLIENT_READERS, MAX_CLIENT_LIMIT_MINUTES, canManageClients, type ClientDirectoryCommand, type DirectoryClient } from '@/contracts/clients';
import { success, type Result } from '@/contracts/results';
import { businessToday, calendarMonthRange } from '@/lib/business-date';
import { addDays } from '@/lib/format';
import { AuditWriter, MysqlAuditSink } from '@/server/audit/writer';
import { listedEmployeeExists } from '@/server/authorization/employee-visibility';
import { hasPermission, indistinguishableNotFound, type ActorPolicyContext } from '@/server/authorization/policy';
import { invalid } from '@/server/time/validation';
import { placementsLedBy } from './department-authority';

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
type ClientActor = Pick<ActorPolicyContext, 'userId' | 'roles'> &
  Partial<Pick<ActorPolicyContext, 'permissions' | 'employeeId' | 'employeeIds' | 'divisionIds' | 'departmentLeadScopes'>>;

async function addHourUsage(
  pool: Pool, actor: ClientActor, clients: readonly DirectoryClient[], today: string, mode: 'limits' | 'summary',
): Promise<readonly DirectoryClient[]> {
  const organizationWide = actor.roles.includes('super_admin') || actor.roles.includes('hr_manager');
  const canSeeGovernment = hasPermission({
    userId: actor.userId, roles: actor.roles, employeeId: actor.employeeId ?? null,
    permissions: actor.permissions ?? new Set(), employeeIds: actor.employeeIds ?? new Set(),
    divisionIds: actor.divisionIds ?? new Set(), projectIds: new Set(), teamIds: new Set(),
  }, 'organization.government.view');
  const weekFrom = addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  const monthFrom = calendarMonthRange(today).from;
  const employeeIds = [...(actor.employeeIds ?? [])];
  const divisionIds = [...(actor.divisionIds ?? [])];
  const hasTeamScope = employeeIds.length > 0 && divisionIds.length > 0;
  const placeholders = (ids: readonly string[]) => ids.map(() => '?').join(',');
  let teamScope = '';
  let teamParams: string[] = [];
  if (!organizationWide && actor.employeeId && mode === 'summary') {
    // Keep the employee and division paired so a multi-division employee's
    // work under a different lead cannot enter this dashboard's totals.
    const placements = await placementsLedBy(pool, actor.employeeId, today);
    if (placements.length > 0) {
      teamScope = `OR (te.employee_id,te.division_id) IN (${placements.map(() => '(?,?)').join(',')})`;
      teamParams = placements.flatMap(({ employeeId, divisionId }) => [employeeId, divisionId]);
    }
  } else if (!organizationWide && mode === 'limits' && hasTeamScope) {
    teamScope = `OR (te.employee_id IN (${placeholders(employeeIds)}) AND te.division_id IN (${placeholders(divisionIds)}))`;
    teamParams = [...employeeIds, ...divisionIds];
  }
  const workScope = organizationWide ? '' : `AND (te.employee_id=? ${teamScope})`;
  const [rows] = await pool.execute<RowDataPacket[]>(`
    SELECT c.id AS client_id,
      SUM(CASE WHEN te.work_date>=? THEN te.active_minutes ELSE 0 END) AS weekly_minutes,
      SUM(CASE WHEN te.work_date>=? THEN te.active_minutes ELSE 0 END) AS monthly_minutes
    FROM time_entries te
    LEFT JOIN tasks t ON t.id=te.task_id
    LEFT JOIN projects p ON p.id=COALESCE(te.project_id,t.project_id)
    LEFT JOIN projects tp ON tp.id=t.project_id
    JOIN divisions wd ON wd.id=te.division_id
    LEFT JOIN divisions td ON td.id=t.division_id
    LEFT JOIN divisions pd ON pd.id=p.division_id
    LEFT JOIN divisions tpd ON tpd.id=tp.division_id
    LEFT JOIN clients legacy ON t.client_id IS NULL
      AND CONVERT(TRIM(p.client_name) USING utf8mb4) COLLATE utf8mb4_0900_as_ci=legacy.name
    JOIN clients c ON c.id=COALESCE(t.client_id,legacy.id)
    WHERE te.is_active=TRUE AND te.status<>'draft' AND te.work_date BETWEEN ? AND ?
      ${mode === 'limits' ? 'AND (c.weekly_limit_minutes IS NOT NULL OR c.monthly_limit_minutes IS NOT NULL)' : ''}
      AND ${listedEmployeeExists('te.employee_id')}
      ${canSeeGovernment ? '' : 'AND wd.is_government=FALSE AND COALESCE(td.is_government,FALSE)=FALSE AND COALESCE(pd.is_government,FALSE)=FALSE AND COALESCE(tpd.is_government,FALSE)=FALSE'}
      ${workScope}
    GROUP BY c.id
  `, [weekFrom, monthFrom, weekFrom < monthFrom ? weekFrom : monthFrom, today,
    ...(organizationWide ? [] : [actor.employeeId ?? null, ...teamParams])]);
  const totals = new Map(rows.map(row => [String(row.client_id), row]));

  return clients.flatMap<DirectoryClient>(client => {
    const total = totals.get(client.id);
    const weeklyMinutes = Number(total?.weekly_minutes ?? 0);
    const monthlyMinutes = Number(total?.monthly_minutes ?? 0);
    if (mode === 'summary' && weeklyMinutes === 0 && monthlyMinutes === 0) return [];
    if (mode === 'limits' && client.weeklyLimitMinutes === null && client.monthlyLimitMinutes === null) return client;
    return { ...client, hourUsage: {
      weeklyMinutes,
      monthlyMinutes,
      scope: organizationWide && canSeeGovernment ? 'organization' : 'visible-work',
    } };
  });
}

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
  pool: Pool, actor: ClientActor, command: ClientDirectoryCommand, today = businessToday(),
): Promise<Result<readonly DirectoryClient[]>> {
  if (!CLIENT_READERS.some(role => actor.roles.includes(role))) return indistinguishableNotFound();
  const manager = canManageClients(actor.roles);
  if (command.action === 'usageSummary') {
    if (!manager && !actor.departmentLeadScopes?.length) return indistinguishableNotFound();
    const [rows] = await pool.query<RowDataPacket[]>(`SELECT ${clientColumns} FROM clients ORDER BY name`);
    return success(await addHourUsage(pool, actor, rows.map(view), today, 'summary'));
  }
  if (command.action === 'list') {
    if (command.includeArchived && !manager) return indistinguishableNotFound();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT ${clientColumns} FROM clients ${command.includeArchived ? '' : 'WHERE is_active=TRUE'} ORDER BY is_active DESC,name`,
    );
    const clients = rows.map(view);
    if (command.includeHourUsage && manager && clients.some(client => client.weeklyLimitMinutes !== null || client.monthlyLimitMinutes !== null)) {
      return success(await addHourUsage(pool, actor, clients, today, 'limits'));
    }
    return success(clients);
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
