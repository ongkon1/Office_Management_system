import type { NextRequest } from 'next/server';
import { PROFILE_PHOTO_MAX_BYTES } from '@/contracts/profile-photo';
import { success } from '@/contracts/results';
import { MysqlAuthenticationStore } from '@/server/authentication/mysql-store';
import { AuthenticationService } from '@/server/authentication/service';
import { createDatabaseClient } from '@/server/database/client';
import { normalizeProfilePhoto, readProfilePhoto, saveProfilePhoto } from '@/server/profile/photo';
import { resultResponse } from '@/server/time/http';

export const runtime = 'nodejs';

let database: ReturnType<typeof createDatabaseClient> | undefined;
const photoHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const missing = () => new Response(null, { status: 404, headers: photoHeaders });

async function authenticate(request: NextRequest) {
  const token = request.cookies.get(process.env.NODE_ENV === 'production' ? '__Host-office_session' : 'office_session')?.value;
  if (!token) return null;
  database ??= createDatabaseClient();
  const { pool } = database;
  const result = await new AuthenticationService(new MysqlAuthenticationStore(pool)).validateSession(token);
  return result.status === 'success' ? { pool, userId: result.data.userId } : null;
}

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id');
  if (!id || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return missing();
  try {
    const viewer = await authenticate(request);
    if (!viewer) return missing();
    const photo = await readProfilePhoto(viewer.pool, viewer.userId, id);
    if (!photo) return missing();
    return new Response(Uint8Array.from(photo), {
      headers: { ...photoHeaders, 'Content-Type': 'image/jpeg' },
    });
  } catch {
    return new Response(null, { status: 503, headers: photoHeaders });
  }
}

async function readUpload(request: Request) {
  if (request.headers.get('content-type') !== 'image/jpeg' || !request.body ||
      Number(request.headers.get('content-length')) > PROFILE_PHOTO_MAX_BYTES) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > PROFILE_PHOTO_MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: NextRequest) {
  const origin = new URL(process.env.APP_BASE_URL ?? 'http://localhost:3000').origin;
  if (request.headers.get('origin') !== origin) {
    return resultResponse({ status: 'permission_denied', code: 'FORBIDDEN', message: 'The request origin is not allowed.' });
  }
  try {
    const viewer = await authenticate(request);
    if (!viewer) return resultResponse({ status: 'unauthenticated', code: 'UNAUTHENTICATED', message: 'Sign in to continue.', reason: 'no_session' });
    const upload = await readUpload(request);
    const photo = upload && await normalizeProfilePhoto(upload);
    if (!photo) {
      return resultResponse({
        status: 'validation_failure', code: 'VALIDATION_FAILED',
        message: 'Choose a valid photo and crop it again.', fieldErrors: [],
      });
    }
    const saved = await saveProfilePhoto(viewer.pool, viewer.userId, photo);
    return saved ? resultResponse(success(saved)) : resultResponse({
      status: 'not_found', code: 'NOT_FOUND', resource: 'profile', message: 'Profile was not found.',
    });
  } catch {
    return resultResponse({ status: 'error', code: 'DEPENDENCY_FAILED', message: 'Could not save your photo. Try again.', retryable: true });
  }
}
