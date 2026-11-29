/**
 * Chat background photo
 * =====================
 * Each person can put their own photo behind any DM or group chat. Only they
 * see it, and every chat keeps its own (saved in chat settings on the server,
 * so it follows them to the app). "Reset to theme" takes it away.
 *
 * The photo covers the chat at zoom 1; `x`/`y` move it in percent of the chat's
 * size and never far enough to show an edge. The app draws it the same way
 * (riftn-mobile components/Messaging/ChatBackground.tsx).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2, Minus, Plus } from 'lucide-react';
import ImageIcon from '@/components/ui/cut-icons/images';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { uploadChatImage } from '@/lib/api/dehub';
import type { ChatBackground, ChatPrefPatch } from '@/lib/api/dehub/chat-prefs';
import { cn } from '@/lib/utils';

export const MAX_BACKGROUND_SCALE = 4;

/** How far the photo may move each way at this zoom, in percent of the chat. */
export function backgroundRoom(scale: number): number {
  return ((Math.max(1, scale) - 1) / (2 * Math.max(1, scale))) * 100;
}

export function clampBackground(bg: ChatBackground): ChatBackground {
  const scale = Math.min(MAX_BACKGROUND_SCALE, Math.max(1, bg.scale || 1));
  const room = backgroundRoom(scale);
  const clamp = (v: number) => Math.min(room, Math.max(-room, Number.isFinite(v) ? v : 0)) || 0;
  return { url: bg.url, scale, x: clamp(bg.x), y: clamp(bg.y) };
}

/** A soft shade so bubbles stay easy to read. Inline, so no theme repaints it. */
const SHADE = { position: 'absolute', inset: 0, backgroundColor: 'rgba(0, 0, 0, 0.25)' } as const;

function photoStyle(bg: Pick<ChatBackground, 'scale' | 'x' | 'y'>) {
  return { transform: `scale(${bg.scale}) translate(${bg.x}%, ${bg.y}%)`, transformOrigin: 'center' } as const;
}

/**
 * The photo behind a chat's messages. Sits under the message list (the parent
 * needs `relative isolate`); a soft shade keeps the bubbles easy to read.
 */
export function ChatBackgroundLayer({ background }: { background: ChatBackground | null | undefined }) {
  if (!background?.url) return null;
  return (
    <div data-chat-background data-keep-dark aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <img
        src={background.url}
        alt=""
        decoding="async"
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-cover"
        style={photoStyle(background)}
      />
      <div style={SHADE} />
    </div>
  );
}

interface EditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: ChatBackground | null | undefined;
  onSave: (patch: Pick<ChatPrefPatch, 'background'>) => Promise<void> | void;
}

/**
 * Chat options > Background: pick a photo, pinch or drag it into place, Save.
 * "Reset to theme" goes back to no photo.
 */
export function ChatBackgroundEditor({ open, onOpenChange, current, onSave }: EditorProps) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState<ChatBackground | null>(current ?? null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFile(null);
    setDraft(current ?? null);
  }, [open, current]);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shownUrl = preview ?? draft?.url ?? null;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) {
      toast.error(t('chatBackground.wrongType', 'Pick a JPG, PNG, WebP or GIF photo'));
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      toast.error(t('chatBackground.tooBig', 'That photo is over 10 MB'));
      return;
    }
    setFile(f);
    setDraft({ url: draft?.url ?? '', scale: 1, x: 0, y: 0 });
  };

  // Drag with one finger or the mouse, pinch with two, wheel to zoom.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number } | null>(null);
  const move = (next: Partial<ChatBackground>) =>
    setDraft((d) => (d ? clampBackground({ ...d, ...next }) : d));

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!shownUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && draft) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: draft.scale };
    }
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    const frame = frameRef.current;
    if (!prev || !frame || !draft) return;
    const p = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size >= 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      move({ scale: gesture.current.scale * (dist / gesture.current.dist) });
      return;
    }
    const rect = frame.getBoundingClientRect();
    // translate() runs inside scale(), so a finger move of d px is d / scale.
    move({
      x: draft.x + ((p.x - prev.x) / rect.width) * 100 / draft.scale,
      y: draft.y + ((p.y - prev.y) / rect.height) * 100 / draft.scale,
    });
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
  };
  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!draft) return;
    move({ scale: draft.scale * (e.deltaY < 0 ? 1.08 : 1 / 1.08) });
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      let url = draft.url;
      if (file) url = (await uploadChatImage(file)).url;
      if (!url) throw new Error('no url');
      await onSave({ background: clampBackground({ ...draft, url }) });
      onOpenChange(false);
    } catch {
      toast.error(t('chatBackground.saveFailed', "Couldn't save the background, try again"));
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    try {
      await onSave({ background: null });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  const changed = !!file || (draft && current
    ? draft.scale !== current.scale || draft.x !== current.x || draft.y !== current.y
    : false);

  return (
    <Drawer open={open} onOpenChange={(v) => { if (!saving) onOpenChange(v); }}>
      <DrawerContent column glass data-chat-background-editor className="px-4 pb-6">
        <DrawerHeader className="px-0 pb-2">
          <DrawerTitle className="text-left text-lg text-white">{t('chatBackground.title', 'Chat background')}</DrawerTitle>
          <p className="text-left text-sm text-white/70">{t('chatBackground.onlyYou', 'Only you see it. Each chat keeps its own.')}</p>
        </DrawerHeader>

        <div className="mx-auto w-full max-w-[17rem]">
          <div
            ref={frameRef}
            data-chat-background-frame
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
            className={cn(
              'relative aspect-[9/16] w-full overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]',
              shownUrl ? 'cursor-grab touch-none active:cursor-grabbing' : '',
            )}
          >
            {shownUrl && draft ? (
              <>
                <img src={shownUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none object-cover" style={photoStyle(draft)} />
                <div data-keep-dark style={SHADE} />
                {/* A pair of bubbles, so the reader can judge how the chat reads on it. */}
                <div data-keep-dark className="pointer-events-none absolute inset-x-3 bottom-4 flex flex-col gap-2 text-[13px]">
                  <span className="max-w-[75%] self-start rounded-2xl rounded-bl-md bg-zinc-800 px-3 py-2 text-white">{t('chatBackground.sampleThem', 'Looks good!')}</span>
                  <span className="max-w-[75%] self-end rounded-2xl rounded-br-md bg-white px-3 py-2 text-black">{t('chatBackground.sampleYou', 'Thanks 🙌')}</span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-white/70 [@media(hover:hover)]:hover:text-white"
              >
                <ImageIcon className="h-8 w-8" />
                {t('chatBackground.pick', 'Choose a photo')}
              </button>
            )}
          </div>

          {shownUrl && draft && (
            <div className="mt-3 flex items-center gap-3">
              <button type="button" aria-label={t('chatBackground.zoomOut', 'Zoom out')} onClick={() => move({ scale: draft.scale / 1.2 })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 [@media(hover:hover)]:hover:bg-white/10">
                <Minus className="h-4 w-4" />
              </button>
              <input
                type="range"
                min={1}
                max={MAX_BACKGROUND_SCALE}
                step={0.01}
                value={draft.scale}
                onChange={(e) => move({ scale: Number(e.target.value) })}
                aria-label={t('chatBackground.zoom', 'Zoom')}
                className="h-1 min-w-0 flex-1 accent-white"
              />
              <button type="button" aria-label={t('chatBackground.zoomIn', 'Zoom in')} onClick={() => move({ scale: draft.scale * 1.2 })} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white/80 [@media(hover:hover)]:hover:bg-white/10">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}
          {shownUrl && <p className="mt-1 text-center text-xs text-white/60">{t('chatBackground.hint', 'Pinch or drag to fit')}</p>}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }}
        />

        <div className="mt-4 grid grid-cols-2 gap-2 text-white">
          <KitButton variant="quiet" onClick={() => fileRef.current?.click()} disabled={saving}>
            {shownUrl ? t('chatBackground.change', 'Change photo') : t('chatBackground.pick', 'Choose a photo')}
          </KitButton>
          <KitButton variant="primary" onClick={() => { void save(); }} disabled={saving || !shownUrl || !changed}>
            {saving ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : t('chatBackground.save', 'Save')}
          </KitButton>
        </div>
        {current?.url && (
          <button
            type="button"
            onClick={() => { void reset(); }}
            disabled={saving}
            className="mx-auto mt-3 block h-11 px-3 text-sm text-white/70 [@media(hover:hover)]:hover:text-white"
          >
            {t('chatBackground.reset', 'Reset to theme')}
          </button>
        )}
      </DrawerContent>
    </Drawer>
  );
}
