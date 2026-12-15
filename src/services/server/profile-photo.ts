import type { ProfilePhotoService } from '@/contracts/profile-photo';
import type { Result } from '@/contracts/results';

export const serverProfilePhotoService: ProfilePhotoService = {
  async saveOwnPhoto(photo) {
    try {
      const response = await fetch('/api/profile/photo', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'image/jpeg' },
        body: photo,
      });
      return await response.json() as Result<{ avatarUrl: string }>;
    } catch {
      return { status: 'error', code: 'DEPENDENCY_FAILED', message: 'Could not save your photo. Try again.', retryable: true };
    }
  },
};
