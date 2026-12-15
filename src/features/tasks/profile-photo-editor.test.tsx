import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProfilePhotoEditor } from './profile-photo-editor';
import { serverProfilePhotoService } from '@/services/server/profile-photo';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('exports the adjusted square crop and reports the saved avatar URL', async () => {
  const originalUrl = URL;
  class PreviewUrl extends originalUrl {
    static createObjectURL = vi.fn(() => 'blob:photo-preview');
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal('URL', PreviewUrl);
  vi.stubGlobal('Image', class {
    src = '';
    naturalWidth = 800;
    naturalHeight = 600;
    decode = async () => {};
  });
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage, fillRect: vi.fn(), fillStyle: '',
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback, type) {
    expect([this.width, this.height, type]).toEqual([512, 512, 'image/jpeg']);
    callback(new Blob(['crop'], { type }));
  });
  const upload = vi.spyOn(serverProfilePhotoService, 'saveOwnPhoto').mockResolvedValue({
    status: 'success',
    data: { avatarUrl: '/api/profile/photo?id=updated' },
  });
  const saved = vi.fn();
  render(<ProfilePhotoEditor onClose={vi.fn()} onSaved={saved} />);
  await screen.findByRole('dialog');
  fireEvent.change(screen.getByLabelText('Choose a photo', { exact: false }), {
    target: { files: [new File(['original'], 'photo.jpg', { type: 'image/jpeg' })] },
  });
  await screen.findByAltText('Circular crop preview');
  fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Horizontal position'), { target: { value: '100' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save photo' }));
  await vi.waitFor(() => expect(saved).toHaveBeenCalledWith('/api/profile/photo?id=updated'));
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 500, 150, 300, 300, 0, 0, 512, 512);
  expect(upload).toHaveBeenCalledOnce();
});
