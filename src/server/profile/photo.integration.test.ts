import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { createIsolatedDatabase } from '@/server/test/database-builder';
import { secretHash } from '@/server/security/crypto';
import { BackendProfileService } from './application';
import { normalizeProfilePhoto, readProfilePhoto, saveProfilePhoto } from './photo';

const image = (background: string, width = 512) =>
  sharp({ create: { width, height: 512, channels: 3, background } }).jpeg().toBuffer();

it('validates, persists, replaces, and protects a photo for an account without an employee record', async () => {
  const database = await createIsolatedDatabase();
  const url = new URL(process.env.DATABASE_ADMIN_URL ?? 'mysql://root@127.0.0.1:3306/mysql');
  url.pathname = `/${database.name}`;
  const pool = mysql.createPool({ uri: url.href, timezone: 'Z' });
  const owner = randomUUID();
  const other = randomUUID();
  try {
    await pool.execute(
      'INSERT INTO users (id, name, email, email_normalized) VALUES (?, ?, ?, ?), (?, ?, ?, ?)',
      [owner, 'Owner', 'owner@example.test', 'owner@example.test', other, 'Other', 'other@example.test', 'other@example.test'],
    );
    const token = randomUUID();
    await pool.execute(
      'INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, UTC_TIMESTAMP(6) + INTERVAL 1 HOUR)',
      [randomUUID(), owner, secretHash(token)],
    );
    expect(await new BackendProfileService(pool, token).getOwnProfile(owner)).toMatchObject({
      status: 'success', data: { userId: owner, fullName: 'Owner', divisionCount: 0 },
    });
    expect(await normalizeProfilePhoto(Buffer.from('not an image'))).toBeNull();
    expect(await normalizeProfilePhoto(await image('white', 256))).toBeNull();
    const first = await normalizeProfilePhoto(await image('white'));
    const replacement = await normalizeProfilePhoto(await image('blue'));
    if (!first || !replacement) throw new Error('Expected valid square JPEG photos.');

    const firstSaved = await saveProfilePhoto(pool, owner, first);
    const firstId = new URLSearchParams(firstSaved?.avatarUrl.split('?')[1]).get('id')!;
    expect(await readProfilePhoto(pool, owner, firstId)).toEqual(first);
    expect(await readProfilePhoto(pool, other, firstId)).toBeNull();

    const replacementSaved = await saveProfilePhoto(pool, owner, replacement);
    const replacementId = new URLSearchParams(replacementSaved?.avatarUrl.split('?')[1]).get('id')!;
    expect(await readProfilePhoto(pool, owner, firstId)).toBeNull();
    expect(await readProfilePhoto(pool, owner, replacementId)).toEqual(replacement);
    expect((await pool.execute('SELECT image_url FROM users WHERE id=?', [owner]))[0])
      .toEqual([{ image_url: replacementSaved?.avatarUrl }]);
    expect((await pool.execute("SELECT action FROM audit_events WHERE actor_user_id=? AND action='profile.photo.update'", [owner]))[0])
      .toHaveLength(2);

    await pool.execute("UPDATE users SET status='inactive' WHERE id=?", [owner]);
    expect(await saveProfilePhoto(pool, owner, first)).toBeNull();
    expect(await readProfilePhoto(pool, owner, replacementId)).toBeNull();
  } finally {
    await pool.end();
    await database.dispose();
  }
});
