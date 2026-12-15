'use client';

import * as React from 'react';
import { Alert } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { Button } from '@/components/ui/button';
import { PROFILE_PHOTO_SIZE } from '@/contracts/profile-photo';
import { serverProfilePhotoService } from '@/services/server/profile-photo';

const SOURCE_LIMIT = 10 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const CENTER = { x: 50, y: 50 };

export function profilePhotoCrop(width: number, height: number, zoom: number, position: typeof CENTER) {
  const size = Math.min(width, height) / zoom;
  return { size, x: (width - size) * position.x / 100, y: (height - size) * position.y / 100 };
}

export function ProfilePhotoEditor({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (avatarUrl: string) => void;
}) {
  const objectUrl = React.useRef<string | null>(null);
  const drag = React.useRef<{ pointer: number; x: number; y: number; position: typeof CENTER } | null>(null);
  const [image, setImage] = React.useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = React.useState(1);
  const [position, setPosition] = React.useState(CENTER);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const crop = image && profilePhotoCrop(image.naturalWidth, image.naturalHeight, zoom, position);

  React.useEffect(() => () => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  async function choose(file: File) {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setImage(null);
    setFailure(null);
    if (!IMAGE_TYPES.includes(file.type) || file.size > SOURCE_LIMIT) {
      setFailure('Choose a JPG, PNG, or WebP image up to 10 MB.');
      return;
    }
    const url = URL.createObjectURL(file);
    objectUrl.current = url;
    const selected = new Image();
    selected.src = url;
    try {
      await selected.decode();
      if (objectUrl.current !== url) return;
      setZoom(1);
      setPosition(CENTER);
      setImage(selected);
    } catch {
      if (objectUrl.current !== url) return;
      URL.revokeObjectURL(url);
      objectUrl.current = null;
      setFailure('This image could not be opened. Choose a different file.');
    }
  }

  async function save() {
    if (!image || !crop || saving) return;
    setSaving(true);
    setFailure(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = PROFILE_PHOTO_SIZE;
      canvas.height = PROFILE_PHOTO_SIZE;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, crop.x, crop.y, crop.size, crop.size, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!jpeg) throw new Error('Image encoding failed');
      const result = await serverProfilePhotoService.saveOwnPhoto(jpeg);
      if (result.status === 'success') onSaved(result.data.avatarUrl);
      else setFailure(result.message);
    } catch {
      setFailure('Could not prepare the photo. Try again or choose another image.');
    } finally {
      setSaving(false);
    }
  }

  function movePreview(event: React.PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!image || !crop || !start || start.pointer !== event.pointerId) return;
    const pixelsToSource = crop.size / event.currentTarget.getBoundingClientRect().width;
    const clamped = (value: number) => Math.max(0, Math.min(100, value));
    const horizontal = image.naturalWidth - crop.size;
    const vertical = image.naturalHeight - crop.size;
    setPosition({
      x: horizontal > 0 ? clamped(start.position.x - (event.clientX - start.x) * pixelsToSource * 100 / horizontal) : start.position.x,
      y: vertical > 0 ? clamped(start.position.y - (event.clientY - start.y) * pixelsToSource * 100 / vertical) : start.position.y,
    });
  }

  return (
    <Dialog
      open
      onClose={() => { if (!saving) onClose(); }}
      title="Profile photo"
      description="Choose a photo, then centre yourself in the circle."
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!image || saving} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save photo'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-body-sm font-medium text-ink">
          Choose a photo
          <input
            type="file"
            accept={IMAGE_TYPES.join(',')}
            disabled={saving}
            className="min-w-0 rounded-md border border-border p-2 file:mr-2 file:rounded-sm file:border-0 file:bg-surface-sunken file:px-2 file:py-1"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void choose(file);
            }}
          />
          <span className="text-caption font-normal text-ink-subtle">JPG, PNG, or WebP · Up to 10 MB</span>
        </label>
        {failure && <Alert tone="danger" title="Photo could not be saved or opened" live>{failure}</Alert>}
        {image && crop && (
          <>
            <div
              className="relative mx-auto aspect-square w-full max-w-56 touch-none cursor-grab overflow-hidden rounded-full bg-white ring-1 ring-border active:cursor-grabbing"
              onPointerDown={(event) => {
                if (saving || !event.isPrimary || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, position };
              }}
              onPointerMove={movePreview}
              onLostPointerCapture={() => { drag.current = null; }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- the preview uses a temporary local object URL */}
              <img
                src={image.src}
                alt="Circular crop preview"
                draggable={false}
                className="pointer-events-none absolute max-w-none select-none"
                style={{
                  width: `${image.naturalWidth / crop.size * 100}%`,
                  height: `${image.naturalHeight / crop.size * 100}%`,
                  left: `${-crop.x / crop.size * 100}%`,
                  top: `${-crop.y / crop.size * 100}%`,
                }}
              />
            </div>
            <p className="text-body-sm text-ink-muted">Drag the photo or use the position sliders to adjust it.</p>
            <label className="flex flex-col gap-1 text-body-sm text-ink">
              Zoom
              <input type="range" min={1} max={3} step={0.05} value={zoom} disabled={saving}
                onChange={(event) => setZoom(event.currentTarget.valueAsNumber)} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-body-sm text-ink">
                Horizontal position
                <input type="range" value={position.x} disabled={saving || image.naturalWidth <= crop.size}
                  onChange={(event) => setPosition({ ...position, x: event.currentTarget.valueAsNumber })} />
              </label>
              <label className="flex flex-col gap-1 text-body-sm text-ink">
                Vertical position
                <input type="range" value={position.y} disabled={saving || image.naturalHeight <= crop.size}
                  onChange={(event) => setPosition({ ...position, y: event.currentTarget.valueAsNumber })} />
              </label>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
