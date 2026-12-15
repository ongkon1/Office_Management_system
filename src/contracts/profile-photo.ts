import type { Result } from './results';

export const PROFILE_PHOTO_SIZE = 512;
export const PROFILE_PHOTO_MAX_BYTES = 1024 * 1024;

export interface ProfilePhotoService {
  saveOwnPhoto(photo: Blob): Promise<Result<{ avatarUrl: string }>>;
}
