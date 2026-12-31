import { useEffect, useMemo, useRef, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Add from '@/components/ui/cut-icons/add';
import Upload from '@/components/ui/cut-icons/upload';
import X from '@/components/ui/cut-icons/close';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import type { CoverTest, MediaFile } from '../types';
import { coverSuggestionTimes, grabVideoFrameBlobs } from '../lib/video-frames';

const HOURS = [6, 24, 72] as const;
const LETTERS = ['A', 'B', 'C'];
/** The server's limit for one cover. */
const MAX_COVER_BYTES = 8_000_000;
const TITLE_MAX = 140;
/** A soft fill of the surface's own ink, so it shows on light and dark alike. */
const SOFT = { background: 'color-mix(in srgb, currentColor 10%, transparent)' };

interface Props {
  item: MediaFile;
  onChange: (test: CoverTest | undefined) => void;
  /** Width / height of the finished picture. */
  aspect: number;
}

/** Six moments of the kept part, for a cover other than the three suggested ones. */
const momentsOf = (item: MediaFile) => {
  const [a, b, c] = coverSuggestionTimes(item.duration ?? 0, item.trimStart, item.trimEnd);
  return [a / 2 + (item.trimStart ?? 0) / 2, a, (a + b) / 2, b, (b + c) / 2, c];
};

/**
 * "Test covers and titles" on a video: up to two more covers and one more
 * title. Different people are shown different ones once it is posted, and the
 * better one takes over. Kept on the video itself, so it goes with it.
 */
export function CoverTitleTest({ item, onChange, aspect }: Props) {
  const { t } = useTranslation();
  const test = item.coverTest;
  const [picking, setPicking] = useState<number | null>(null);
  const [frames, setFrames] = useState<Array<{ blob: Blob; url: string }>>([]);
  const upload = useRef<HTMLInputElement>(null);
  const label = t('postTest.switch', { defaultValue: 'Test covers and titles' });
  const shape = JSON.stringify([item.preview, item.trimStart, item.trimEnd, item.videoEdits ?? null]);
  const on = !!test;
  const latest = useRef({ test, onChange });
  latest.current = { test, onChange };

  useEffect(() => {
    if (!on || !item.duration) return;
    let alive = true;
    let made: string[] = [];
    void grabVideoFrameBlobs(item.preview, momentsOf(item), item.videoEdits, { maxSide: 1280 }).then((blobs) => {
      if (!alive) return;
      const next = blobs.flatMap((blob) => (blob ? [{ blob, url: URL.createObjectURL(blob) }] : []));
      made = next.map((f) => f.url);
      setFrames(next);
      // Two covers to start with, so the test is ready with one tap.
      const now = latest.current;
      if (now.test && !now.test.touched) now.onChange({ ...now.test, touched: true, covers: [next[1], next[4]].map((f) => f?.blob) });
    });
    return () => { alive = false; made.forEach((url) => URL.revokeObjectURL(url)); };
    // The parts of the item that change its frames are in `shape`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, shape]);

  const setCover = (slot: number, blob?: Blob) => {
    if (!test) return;
    onChange({ ...test, touched: true, covers: [0, 1].map((i) => (i === slot ? blob : test.covers[i])) });
    setPicking(null);
  };
  const tile = { aspectRatio: String(Math.min(16 / 9, Math.max(9 / 16, aspect))) };

  return (
    <div data-cover-test className="flex w-full flex-col gap-3">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm">
          <FlaskConical className="h-4 w-4 shrink-0" />
          {label}
        </span>
        <Switch
          aria-label={label}
          checked={on}
          onCheckedChange={(next) => { setPicking(null); onChange(next ? { covers: [], title: '', hours: 24 } : undefined); }}
          className="data-[state=checked]:bg-white"
        />
      </label>
      {test && (
        <>
          <div className="grid grid-cols-[repeat(3,minmax(0,180px))] gap-2">
            <CoverTile letter="A" src={item.thumbnail} style={tile} />
            {[0, 1].map((slot) => (
              <CoverTile
                key={slot}
                letter={LETTERS[slot + 1]}
                src={test.covers[slot]}
                loading={!test.touched}
                style={tile}
                picking={picking === slot}
                onOpen={() => setPicking(picking === slot ? null : slot)}
                onRemove={() => setCover(slot)}
              />
            ))}
          </div>
          {picking !== null && (
            <div className="grid grid-cols-[repeat(4,minmax(0,133px))] gap-2">
              {!frames.length && Array.from({ length: 6 }, (_, i) => <span key={i} className="animate-pulse rounded-lg" style={{ ...tile, ...SOFT }} />)}
              {frames.map((f) => (
                <button key={f.url} type="button" onClick={() => setCover(picking, f.blob)} style={tile}
                  className="overflow-hidden rounded-lg transition-transform active:scale-[0.97]"
                  aria-label={t('post.media.useFrameAsCover', { defaultValue: 'Use this frame as the cover' })}>
                  <img src={f.url} alt="" className="h-full w-full object-cover" draggable={false} />
                </button>
              ))}
              <button type="button" onClick={() => upload.current?.click()} style={{ ...tile, ...SOFT }} className="flex flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium">
                <Upload className="h-5 w-5" />
                {t('createPage.upload', { defaultValue: 'Upload' })}
              </button>
            </div>
          )}
          <input
            ref={upload}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file || picking === null) return;
              const { downscaleImage } = await import('../lib/cover-test');
              setCover(picking, file.size > MAX_COVER_BYTES ? await downscaleImage(file) : file);
            }}
          />
          <div className="flex items-center gap-2">
            <Letter>B</Letter>
            <input
              value={test.title}
              maxLength={TITLE_MAX}
              onChange={(e) => onChange({ ...test, title: e.target.value })}
              placeholder={t('postTest.otherTitle', { defaultValue: 'Another title' })}
              aria-label={t('postTest.otherTitle', { defaultValue: 'Another title' })}
              className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 text-base outline-none placeholder:text-white/60 md:text-sm"
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm">{t('postTest.takesOver', { defaultValue: 'Winner takes over after' })}</span>
            <div className="flex gap-2">
              {HOURS.map((hours) => (
                <button key={hours} type="button" data-kit-chip data-active={test.hours === hours ? 'true' : 'false'} aria-pressed={test.hours === hours} className="!h-11" onClick={() => onChange({ ...test, hours })}>
                  {hours === 72 ? t('postTest.days', { defaultValue: '3 days' }) : hours === 6 ? t('postTest.hours6', { defaultValue: '6 hours' }) : t('postTest.hours24', { defaultValue: '24 hours' })}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Letter({ children, onPhoto }: { children: string; onPhoto?: boolean }) {
  return (
    <span
      className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold', onPhoto && 'absolute bottom-1.5 left-1.5')}
      style={onPhoto ? { background: 'rgb(0 0 0 / 0.75)', color: '#fff' } : SOFT}
    >
      {children}
    </span>
  );
}

function CoverTile({ letter, src, loading, picking, onOpen, onRemove, style }: {
  letter: string; src?: string | Blob; loading?: boolean; picking?: boolean; onOpen?: () => void; onRemove?: () => void; style: React.CSSProperties;
}) {
  const { t } = useTranslation();
  const made = useMemo(() => (src instanceof Blob ? URL.createObjectURL(src) : null), [src]);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made); }, [made]);
  const url = made ?? (typeof src === 'string' ? src : undefined);
  const name = t('postTest.cover', { defaultValue: 'Cover {{letter}}', letter });
  const inside = url
    ? <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
    : !loading && <Add className="mx-auto h-5 w-5" />;
  const look = cn('block h-full w-full overflow-hidden rounded-lg', loading && !url && 'animate-pulse');
  return (
    <div className="relative" style={style}>
      {picking && <span aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-lg border-[3px] border-current" />}
      {onOpen
        ? <button type="button" aria-expanded={!!picking} aria-label={url ? name : t('postTest.addCover', { defaultValue: 'Add a cover' })} onClick={onOpen} className={look} style={SOFT}>{inside}</button>
        : <div className={look} style={SOFT} role="img" aria-label={name}>{inside}</div>}
      {url && <Letter onPhoto>{letter}</Letter>}
      {url && onRemove && (
        <button type="button" data-on-media onClick={onRemove} aria-label={t('postTest.removeCover', { defaultValue: 'Remove this cover' })} className="absolute right-0 top-0 z-20 flex h-9 w-9 items-center justify-center [filter:drop-shadow(0_0_2px_rgb(0_0_0/0.9))]" style={{ color: '#fff' }}>
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
