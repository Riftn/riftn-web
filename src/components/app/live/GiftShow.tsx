/**
 * The animation a tip gift plays over a live: a heart that bursts, a box of
 * chocolates, a marching shield wall, a trophy with fireworks.
 *
 * Every gift has its own. On a phone the small ones fill the bottom half and
 * fade out towards the top; the four biggest take the whole screen. They are drawn on one
 * canvas by /gift-show/engine.js, the same file the app plays, so a gift looks
 * the same everywhere. The file is fetched the first time a gift lands, never
 * with the page.
 *
 * On a wide desktop player the small gifts play centre stage: big in the
 * middle of a dimmed picture, with who sent it in a glass banner on top,
 * instead of in the bottom corner they were laid out for on a phone.
 *
 * One plays at a time, in the order they arrive. The small gifts (100 to 900)
 * are apart from that: each is one icon that flies up from the heart button the
 * moment it lands, on a canvas of its own. Nothing here takes a tap.
 * A gift plays in full for everyone, also on a device set to show less motion:
 * with nothing on screen a paid gift reads as broken.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { loadGiftEngine } from '@/lib/live/gift-engine';
import { TipperFace } from './TipperFace';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';

/** The most gifts waiting their turn. Older ones give way in a flood. */
const MAX_WAITING = 3;

/** Where the banner starts on a narrow card in the feed: clear of the Live badge in its corner. */
const NARROW_CARD_TOP = 36;

/** A desktop-sized screen and a landscape player: room to play the gift centre stage. */
function wideStage(canvas: HTMLElement): boolean {
  if (typeof window === 'undefined' || !window.matchMedia?.('(min-width: 1024px)').matches) return false;
  const r = canvas.getBoundingClientRect();
  return r.width > r.height * 1.2;
}

/** The middle of the streamer's picture inside `canvas`, when it is on screen. */
function streamerPoint(canvas: HTMLElement): { x: number; y: number } | undefined {
  const base = canvas.getBoundingClientRect();
  const scope = canvas.closest('[data-live-frame], [data-live-card]') ?? canvas.parentElement;
  for (const el of Array.from(scope?.querySelectorAll<HTMLElement>('[data-live-streamer]') ?? [])) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const row = r.width > 96;
    return { x: (row ? r.left + 20 : r.left + r.width / 2) - base.left, y: r.top + r.height / 2 - base.top };
  }
  return undefined;
}

/**
 * The middle of the heart button that belongs to `canvas`, in its own px. A
 * feed's button sits in the row under the picture: the flight then starts at
 * the picture's foot, right above it.
 */
function heartPoint(canvas: HTMLElement): { x: number; y: number } | undefined {
  const base = canvas.getBoundingClientRect();
  if (!base.width || !base.height) return undefined;
  let best: { x: number; y: number; d: number } | undefined;
  document.querySelectorAll<HTMLElement>('[data-live-like]').forEach((button) => {
    const r = button.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = r.left + r.width / 2 - base.left;
    const y = r.top + r.height / 2 - base.top;
    const d = Math.hypot(x - base.width, y - base.height);
    // Beside the picture or far from its foot is another live's button.
    if (x < 0 || x > base.width || y < base.height / 2 || y > base.height + 120) return;
    if (!best || d < best.d) best = { x, y, d };
  });
  return best && { x: best.x, y: best.y };
}

/** How far down the banner starts: below a site bar that floats over the top of the player. */
function bannerTop(canvas: HTMLElement): number {
  const rest = 16;
  const frame = canvas.closest('[data-live-frame], [data-live-card]');
  if (!frame) return rest;
  const base = canvas.getBoundingClientRect();
  let el = document.elementFromPoint?.(base.left + base.width / 2, base.top + rest + 24) ?? null;
  if (!el || frame.contains(el)) return rest;
  while (el && !['fixed', 'sticky'].includes(getComputedStyle(el).position)) el = el.parentElement;
  if (!el || el.contains(frame)) return rest;
  const below = el.getBoundingClientRect().bottom - base.top + 12;
  return below < base.height * 0.3 ? Math.max(rest, below) : rest;
}

/** The drawing file, with one more try if it did not arrive: a dropped connection must not cost a gift. */
const fetchEngine = () => loadGiftEngine().then(mod => mod ?? new Promise<void>(r => setTimeout(r, 1200)).then(loadGiftEngine));

/** Asked for with the first gift that may be heard, never with the page. */
const giftSound = () => import('@/lib/live/gift-sound').catch(() => null);

export function GiftShow({ items, lift = 0, boxed = false, named = false, bannerScale = 1, sound, className }: {
  items: GiftCelebration[];
  /** px covered at the foot of the player, which the small gifts clear. */
  lift?: number;
  /** Drawn in a box over a bigger picture (a stream overlay) instead of over a whole player. */
  boxed?: boolean;
  /** Always say who sent it in the banner: for a picture too small for the tip card (a live's card in the feed). */
  named?: boolean;
  /** How much bigger the banner is drawn: for a picture far larger than a player (a creator's whole broadcast frame). */
  bannerScale?: number;
  /** How loud the player is right now, 0 to 1. Without it gifts play in silence. */
  sound?: () => number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const smallCanvas = useRef<HTMLCanvasElement>(null);
  const flights = useRef(new Set<{ stop(): void }>());
  const seen = useRef(new Set<string>());
  const waiting = useRef<GiftCelebration[]>([]);
  const banner = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<GiftCelebration | null>(null);
  const { t } = useTranslation();
  const playing = useRef<{ stop(): void } | null>(null);
  const alive = useRef(true);
  const liftRef = useRef(lift);
  liftRef.current = lift;
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const audible = !!sound;
  // The tap that opens sound for the page has to be heard before the first gift lands.
  useEffect(() => { if (audible) void giftSound().then(mod => mod?.armGiftSound()); }, [audible]);

  /** Fetches the gift's sound now; `play` starts it with the first frame, if the player can be heard then. The small gifts have none. */
  const voice = (key: string, silent = false) => {
    let stop = () => {};
    let over = false;
    const level = () => soundRef.current?.() ?? 0;
    const file = !silent && level() > 0 ? giftSound() : null;
    void file?.then(mod => mod?.prepareGiftSound(key));
    return {
      play() { void file?.then(mod => { if (mod && alive.current && !over) stop = mod.playGiftSound(key, level()); }); },
      stop() { over = true; stop(); },
    };
  };

  useEffect(() => {
    alive.current = true;
    const air = flights.current;
    return () => {
      air.forEach(flight => flight.stop());
      air.clear();
      alive.current = false;
      waiting.current = [];
      playing.current?.stop();
      playing.current = null;
    };
  }, []);

  const fly = (key: string) => {
    void fetchEngine().then(mod => {
      const el = smallCanvas.current;
      if (!alive.current || !el || !mod) return;
      const flight = mod.flySmall(el, key, { from: heartPoint(el) });
      flights.current.add(flight);
      void flight.done.then(() => flights.current.delete(flight));
    });
  };

  useEffect(() => {
    const fresh = items.filter(item => !seen.current.has(item.id));
    if (!fresh.length) return;
    for (const item of fresh) seen.current.add(item.id);
    if (seen.current.size > 200) seen.current = new Set(items.map(item => item.id));
    for (const item of fresh) {
      // A stream overlay's box has no heart button: a small gift takes its turn there.
      if (item.tier.small && !boxed) fly(item.tier.key);
      else waiting.current.push(item);
    }
    if (waiting.current.length > MAX_WAITING) waiting.current.splice(0, waiting.current.length - MAX_WAITING);

    const next = () => {
      if (!alive.current || playing.current) return;
      const job = waiting.current.shift();
      const el = canvas.current;
      if (!job || !el) return;
      // Held from here, so a second gift landing while the file loads waits its turn.
      const slot = { stop() {} };
      playing.current = slot;
      const heard = voice(job.tier.key, job.tier.small);
      void fetchEngine().then(mod => {
        if (!alive.current || playing.current !== slot) return;
        const key = job.tier.key;
        if (!mod || !mod.GIFT_SECONDS[key]) { playing.current = null; return next(); }
        const stage = boxed || named || wideStage(el);
        const run = mod.playGift(el, key, { name: job.username, target: boxed ? undefined : streamerPoint(el), lift: liftRef.current, boxed, onStart: heard.play });
        slot.stop = () => { heard.stop(); run.stop(); };
        if (stage) setShown(job);
        // The banner leaves with the last half second of the gift.
        const leave = stage ? setTimeout(() => {
          const b = banner.current;
          if (!b) return;
          b.getAnimations().forEach(a => a.cancel());
          b.animate([{ opacity: 1, transform: 'translate(-50%, 0)' }, { opacity: 0, transform: 'translate(-50%, -8px)' }],
            { duration: 200, easing: 'cubic-bezier(0.45,0,0.1,1)', fill: 'forwards' });
        }, Math.max(0, (run.seconds || mod.GIFT_SECONDS[key]) * 1000 - 450)) : undefined;
        void run.done.then(() => {
          clearTimeout(leave);
          if (playing.current === slot) playing.current = null;
          next();
        });
      });
    };
    next();
  }, [items, boxed, named]);

  // Each centre-stage gift slides its banner in once.
  useEffect(() => {
    const b = banner.current;
    if (!shown || !b) return;
    // On a narrow card the banner reaches the Live badge in the corner, so it starts under it.
    if (!boxed && canvas.current) b.style.top = `${named && canvas.current.clientWidth < 480 ? NARROW_CARD_TOP : bannerTop(canvas.current)}px`;
    b.getAnimations().forEach(a => a.cancel());
    b.animate([{ opacity: 0, transform: 'translate(-50%, -8px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }],
      { duration: 280, delay: 120, easing: 'cubic-bezier(0.25,0.8,0.25,1)', fill: 'both' });
  }, [shown, boxed, named]);

  return (
    <>
      <canvas ref={smallCanvas} aria-hidden data-live-small-gifts className={cn('pointer-events-none absolute inset-0 z-30 h-full w-full', className)} />
      <canvas ref={canvas} aria-hidden data-live-gift-show className={cn('pointer-events-none absolute inset-0 z-30 h-full w-full', className)} />
      <div
        ref={banner}
        aria-hidden
        data-live-gift-banner
        data-on-media
        className="pointer-events-none absolute left-1/2 top-4 z-30 flex h-12 max-w-[calc(100%-1.5rem)] items-center gap-2.5 rounded-xl border border-white/15 bg-black/45 pl-2.5 pr-3.5 text-[15px] text-white opacity-0 backdrop-blur-md"
        style={{ transform: 'translate(-50%, -8px)', willChange: 'transform, opacity', zoom: bannerScale > 1 ? bannerScale : undefined }}
      >
        {shown && (
          <>
            <TipperFace key={shown.id} item={shown} className="h-7 w-7" />
            <span className="min-w-0 truncate">
              {shown.username && <span className="font-semibold">{shown.username} · </span>}
              <span className="text-white/80">{t(shown.tier.labelKey, shown.tier.name)}</span>
              {(boxed || named) && shown.message && <span className="block truncate text-[13px] leading-4 text-white/90">{shown.message}</span>}
            </span>
            <span className="shrink-0 font-extrabold tabular-nums">{shown.amount.toLocaleString()}</span>
          </>
        )}
      </div>
    </>
  );
}

export default GiftShow;
