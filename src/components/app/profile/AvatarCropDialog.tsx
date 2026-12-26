import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Slider } from '@/components/ui/slider';
import { cdnImageSource } from '@/lib/media-url';
import { PROFILE_IMAGE_MAX_BYTES } from '@/lib/profile-image-edit';

import { avatarCrop } from './avatar-crop';

export function AvatarCropDialog({ url, onCancel, onSave }: {
  url: string;
  onCancel: () => void;
  onSave: (file: File) => void;
}) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number }>();
  const [image, setImage] = useState<{ bitmap: ImageBitmap; type: string }>();
  const [frame, setFrame] = useState({ x: 0, y: 0, zoom: 1 });
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const active = useRef(false);

  useLayoutEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    active.current = true;
    let bitmap: ImageBitmap | undefined;
    async function load() {
      const response = await fetch(cdnImageSource(url), { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      // Avoid flattening an animated avatar, even behind a transformed URL.
      const header = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
      const tags = new TextDecoder().decode(header);
      const type = header[0] === 255 && header[1] === 216 && header[2] === 255 ? 'image/jpeg'
        : header[0] === 137 && tags.slice(1, 4) === 'PNG' && !tags.includes('acTL') ? 'image/png'
        : tags.startsWith('RIFF') && tags.includes('WEBP') && !tags.includes('ANIM') ? 'image/webp'
        : null;
      if (!type) throw new Error();
      bitmap = await createImageBitmap(blob);
      if (signal.aborted) return bitmap.close();
      setFrame({ x: bitmap.width / 2, y: bitmap.height / 2, zoom: 1 });
      setImage({ bitmap, type });
    }
    void load().catch(() => { if (!signal.aborted) setFailed(true); });
    return () => { active.current = false; controller.abort(); bitmap?.close(); };
  }, [url]);

  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el || !image) return;
    const { left, top, side } = avatarCrop(image.bitmap, frame);
    const context = el.getContext('2d');
    if (!context) return setFailed(true);
    context.clearRect(0, 0, el.width, el.height);
    context.drawImage(image.bitmap, left, top, side, side, 0, 0, el.width, el.height);
  }, [frame, image]);

  function move(dx: number, dy: number) {
    if (!image || saving) return;
    setFrame(prev => {
      const { left, top, side } = avatarCrop(image.bitmap, prev);
      const next = avatarCrop(image.bitmap, { ...prev, x: left + side * (0.5 - dx), y: top + side * (0.5 - dy) });
      return { ...prev, x: next.left + side / 2, y: next.top + side / 2 };
    });
  }

  function save() {
    if (!image || !canvas.current || saving) return;
    setSaving(true);
    canvas.current.toBlob(blob => {
      if (!active.current) return;
      if (!blob || blob.type !== image.type || blob.size > PROFILE_IMAGE_MAX_BYTES.avatar) {
        setFailed(true);
        return;
      }
      onSave(new File([blob], 'avatar.' + blob.type.split('/')[1], { type: blob.type }));
    }, image.type, 0.92);
  }

  const label = t('profileImage.reposition', 'Reposition');
  const size = image ? Math.min(1080, image.bitmap.width, image.bitmap.height) : 1;
  return (
    <Dialog open onOpenChange={open => { if (!open) onCancel(); }}>
      <DialogContent className="max-w-sm">
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>{failed ? t('profileImage.cropFailed', 'This picture could not be edited.')
          : t('profileImage.moveHint', 'Drag the picture or use the arrow keys to move it. Use the slider to zoom.')}</DialogDescription>
        {!failed && <>
          <canvas ref={canvas} width={size} height={size} tabIndex={0} aria-label={label}
            className="mx-auto aspect-square h-auto w-full max-w-[48dvh] cursor-grab touch-none rounded-avatar active:cursor-grabbing"
            onPointerDown={e => {
              if (e.button !== 0 || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            }}
            onLostPointerCapture={() => { drag.current = undefined; }}
            onPointerMove={e => {
              const start = drag.current;
              if (!start || start.id !== e.pointerId) return;
              const width = e.currentTarget.getBoundingClientRect().width;
              move((e.clientX - start.x) / width, (e.clientY - start.y) / width);
              start.x = e.clientX;
              start.y = e.clientY;
            }}
            onKeyDown={e => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
              e.preventDefault();
              move(e.key === 'ArrowLeft' ? -0.04 : e.key === 'ArrowRight' ? 0.04 : 0,
                e.key === 'ArrowUp' ? -0.04 : e.key === 'ArrowDown' ? 0.04 : 0);
            }} />
          <Slider aria-label={t('profileImage.zoom', 'Zoom')} min={1} max={5} step={0.05} value={[frame.zoom]}
            disabled={!image || saving} onValueChange={([zoom]) => setFrame(prev => ({ ...prev, zoom }))} />
        </>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={onCancel}>{t('common.cancel', 'Cancel')}</Button>
          <Button type="button" disabled={!image || saving || failed} onClick={save}>{t('common.save', 'Save')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
