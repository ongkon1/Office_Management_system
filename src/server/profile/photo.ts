import 'server-only';

import { randomUUID } from 'node:crypto';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import sharp from 'sharp';
import { PROFILE_PHOTO_MAX_BYTES, PROFILE_PHOTO_SIZE } from '@/contracts/profile-photo';
import { AuditWriter, MysqlAuditSink } from '@/server/audit/writer';
import { loadActorPolicyContext } from '@/server/authorization/mysql-context';
import { localParts } from '@/lib/calculation/instants';

export async function normalizeProfilePhoto(bytes: Uint8Array): Promise<Buffer | null> {
  if (bytes.length === 0 || bytes.length > PROFILE_PHOTO_MAX_BYTES) return null;
  try {
    const image = sharp(bytes, {
      limitInputPixels: PROFILE_PHOTO_SIZE ** 2,
      failOn: 'warning',
    });
    const { format, width, height } = await image.metadata();
    if (format !== 'jpeg' || width !== PROFILE_PHOTO_SIZE || height !== PROFILE_PHOTO_SIZE) return null;
    return await image.rotate().jpeg({ quality: 88 }).toBuffer();
  } catch {
    return null;
  }
}

export async function saveProfilePhoto(pool: Pool, userId: string, image: Buffer) {
  const photoId = randomUUID();
  const avatarUrl = `/api/profile/photo?id=${photoId}`;
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [updated] = await connection.execute<ResultSetHeader>(
      "UPDATE users SET image_url=?, version=version+1 WHERE id=? AND status='active'",
      [avatarUrl, userId],
    );
    if (!updated.affectedRows) {
      await connection.rollback();
      return null;
    }
    await connection.execute(
      `INSERT INTO user_profile_photos (user_id, photo_id, image) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE photo_id=?, image=?`,
      [userId, photoId, image, photoId, image],
    );
    await new AuditWriter(new MysqlAuditSink(connection)).append({
      actorUserId: userId,
      action: 'profile.photo.update',
      resourceType: 'user',
      resourceId: userId,
      scope: { userId },
      correlationId: randomUUID(),
    });
    await connection.commit();
    return { avatarUrl };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function readProfilePhoto(pool: Pool, viewerId: string, photoId: string) {
  const [owners] = await pool.execute<(RowDataPacket & { user_id: string; employee_id: string | null })[]>(
    `SELECT p.user_id,e.id employee_id FROM user_profile_photos p
     JOIN users u ON u.id=p.user_id AND u.status='active'
     LEFT JOIN employees e ON e.user_id=p.user_id AND e.status='active'
     WHERE p.photo_id=? LIMIT 1`,
    [photoId],
  );
  const owner = owners[0];
  if (!owner) return null;
  if (owner.user_id !== viewerId) {
    const date = localParts(new Date().toISOString(), process.env.BUSINESS_TIMEZONE ?? 'Asia/Dhaka').date;
    const actor = await loadActorPolicyContext(pool, viewerId, date);
    if (!actor) return null;
    const allowed = actor.roles.includes('super_admin') || actor.roles.includes('hr_manager') ||
      (owner.employee_id !== null && actor.employeeIds.has(owner.employee_id));
    if (!allowed) return null;
  }
  const [rows] = await pool.execute<(RowDataPacket & { image: Buffer })[]>(
    `SELECT p.image FROM user_profile_photos p
     JOIN users u ON u.id=p.user_id AND u.status='active'
     WHERE p.photo_id=? AND p.user_id=? LIMIT 1`,
    [photoId, owner.user_id],
  );
  return rows[0]?.image ?? null;
}
