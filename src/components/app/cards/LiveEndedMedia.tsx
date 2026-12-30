/**
 * LiveEndedMedia
 * --------------
 * Media fill for a live post that is no longer live (a past broadcast).
 *
 * - If a cover/thumbnail image exists, it's shown as the frame with a small
 *   "Live ended" badge so viewers can tell it was a past live — not an empty,
 *   still-loading, or currently-live card.
 * - If there's no cover (or it fails to load), the live's own drawn banner
 *   stands in (`live`), with the same badge.
 * - With neither, it falls back to a "staticy TV
 *   screen" of animated snow with a centered "Live ended" chip.
 *
 * Fully self-contained: the static texture is an inline feTurbulence SVG data
 * URI, so nothing here can 404 (no network → no broken-image icons). This is
 * what replaces the old empty/black placeholder that live posts used to show.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation as _useCopy } from 'react-i18next';
import type { CoverVariant } from '@/components/app/covers/GeneratedCover';
import { EntityCover } from '@/components/app/covers/EntityCover';
import Radio from "@/components/ui/cut-icons/live";

import { cn } from '@/lib/utils';
import type { ReplayPhase } from '@/lib/live-replay';
import { useReplayLabel } from './replay-label';
import { cdnImage, deviceWidth, isMdUp } from '@/lib/media-url';

// Tileable grayscale noise, ~200 bytes. stitchTiles keeps the tile seamless.
// (Mirrors the texture used by VideoGlitchLoader so the two read as one system.)
const NOISE_TEXTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E";

interface LiveEndedMediaProps {
  /** Cover/thumbnail image for the past broadcast, if any. */
  thumbnail?: string | null;
  /** Badge/chip label. Defaults to "Live ended". */
  label?: string;
  className?: string;
  rounded?: string;
  /**
   * Drop the top-left badge.
   *
   * Full-bleed playback draws its own chrome in that corner — the creator
   * capsule, with the avatar, the name and the counts. The badge landed
   * underneath it, so the top of the screen read as two slabs stacked on one
   * another with the avatar half buried. Nothing is lost by dropping it: a
   * replay is a still frame with a scrub bar under it, and the chrome
   * already carries the state.
   */
  hideBadge?: boolean;
  /** Show the whole cover over whatever is behind, instead of filling the box. */
  whole?: boolean;
  /**
   * Where the replay stands. Overrides the label: "Preparing replay…" while
   * the capture processes, and a plain answer once it is known that none is
   * coming. `ready` never reaches here — the card plays it instead.
   */
  replay?: ReplayPhase;
  /** The live this is, so one without a picture gets its own drawn banner instead of the TV snow. */
  live?: LiveCoverSource;
  /** "art" on a tall page that writes the title itself. */
  coverVariant?: CoverVariant;
}

export interface LiveCoverSource { id?: string | null; title?: string | null; host?: string | null }


/** Animated TV-snow screen shown when there's no usable cover image. */
function TvStatic({ label, busy }: { label: string; busy?: boolean }) {
  // The snow is an infinite steps() animation — several of these can sit in a
  // LiveFeed grid, repainting forever even when scrolled away or on a hidden
  // cached page. Pause the animation whenever the element isn't on screen.
  const rootRef = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div data-media-scrim ref={rootRef} className="absolute inset-0 bg-black overflow-hidden" aria-hidden="true">
      {/* Snow — noise tile re-randomizes position each step */}
      <div
        // Oversized so the moving tile never shows an edge (it moves by transform).
        className="absolute -inset-12 opacity-90"
        style={{
          backgroundImage: `url("${NOISE_TEXTURE}")`,
          backgroundSize: '140px 140px',
          animation: onScreen ? 'tv-static-snow 0.45s steps(1) infinite' : 'none',
        }}
      />
      {/* Scanlines */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(255,255,255,0.06) 0 1px, transparent 1px 3px)',
          mixBlendMode: 'overlay',
          opacity: 0.5,
        }}
      />
      {/* Vignette so the centered chip stays legible over the snow */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/10 to-black/50" />
      {/* Centered "Live ended" chip */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
        <Radio className="w-8 h-8 text-white/80 drop-shadow" />
        <span role={busy ? 'status' : undefined} className="text-white/80 text-xs font-medium tracking-wide drop-shadow">
          {label}
        </span>
      </div>
    </div>
  );
}

export function LiveEndedMedia({
  thumbnail,
  label: labelProp,
  className,
  rounded = 'rounded-lg',
  hideBadge = false,
  whole = false,
  replay,
  live,
  coverVariant,
}: LiveEndedMediaProps) {
  const { t: _copy } = _useCopy();
  const replayLabel = useReplayLabel(replay);
  const label = replayLabel ?? labelProp ?? _copy("copy.b8b7b20faac9", { defaultValue: "Live ended" });
  const busy = replay === 'pending';
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => setImgFailed(false), [thumbnail]);

  const showImage = !!thumbnail && !imgFailed;
  const showCover = showImage || !!live;

  return (
    <div data-media-scrim={showCover || undefined} data-replay-phase={replay} className={cn('absolute inset-0 overflow-hidden', !(whole && showImage) && 'bg-black', rounded, className)}>
      {showCover ? (
        <>
          {showImage ? <img
            /* Straight off the API as a raw CDN path. LiveCard transforms the
               still-live branch but handed this one the untransformed original,
               and most live cards in a feed are past broadcasts — so the ended
               state was where nearly all the live-thumbnail bytes actually went. */
            src={cdnImage(thumbnail as string, { width: deviceWidth(isMdUp() ? 680 : 360) })}
            alt=""
            className={cn('w-full h-full', whole ? 'object-contain' : 'object-cover')}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={() => setImgFailed(true)}
          /> : (
            <EntityCover
              kind="live"
              source={{ id: live?.id, title: live?.title, facts: [['host', live?.host ? `@${live.host.replace(/^@/, '')}` : null]] }}
              variant={coverVariant}
            />
          )}
          {/* Subtle scrim so the badge always reads over bright covers */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
          {/* "Live ended" badge — top-left, so a past live is never mistaken
              for a still-live or still-loading card */}
          {hideBadge && replayLabel ? (
            // The host's name and the buttons stand at the top of this screen.
            <div data-keep-dark className="absolute inset-0 grid place-items-center">
              <span role={busy ? 'status' : undefined} className="rounded-lg bg-black/50 px-3 py-1.5 text-sm font-semibold text-white">{label}</span>
            </div>
          ) : hideBadge ? null : (
            <div data-keep-dark className="absolute top-2 left-2 flex items-center gap-1.5 bg-black/50 backdrop-blur-md border border-white/15 rounded-lg px-2 py-1">
              <Radio className="w-3 h-3 text-white/70" />
              <span role={busy ? 'status' : undefined} className="text-white/80 text-xs font-semibold">
                {label}
              </span>
            </div>
          )}
        </>
      ) : (
        <TvStatic label={label} busy={busy} />
      )}
    </div>
  );
}
