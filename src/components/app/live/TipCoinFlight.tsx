/**
 * A tip over a live: a glass card says who sent it, how much and what they
 * wrote, and coins leave it for the streamer's picture.
 *
 * The picture stays clear: the card sits in the lower left, above the chat,
 * and the coins are small. A bigger tip sends more coins, counts its amount up
 * and wears the theme's colour on its edge. It never takes over the screen.
 *
 * A small gift (100 to 900) gets one quiet line, its icon beside the amount, and
 * no coins: the icon flying up from the heart button is the show.
 *
 * Compositor only. The card and every coin are Web Animations of transform
 * and opacity, so a tip cannot make the video under it stutter. Nothing here
 * takes a tap off the player or the chat, and anyone who asked for less motion
 * gets the card with a fade and no coins.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import dehubCoin from '@/assets/dehub-coin.png';
import { COIN_FLIGHT_ENTER_MS, COIN_FLIGHT_LEAVE_MS, coinFlightPlan, coinPose } from '@/lib/live/coin-flight';
import { TipperFace } from '@/components/app/live/TipperFace';
import type { GiftCelebration } from '@/components/app/live/GiftAnimationOverlay';

const TRAVEL = 'cubic-bezier(0.45,0,0.1,1)';
const ARRIVE = 'cubic-bezier(0.25,0.8,0.25,1)';
/** Frames sampled from coinPose per flight; the browser eases between them. */
const COIN_FRAMES = 20;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

/**
 * The streamer's picture, as a point inside `root`, and the element to nudge
 * when a coin lands on it. The full-screen viewer draws the face over the
 * picture; a card in the feed has it in the header above. With neither on
 * screen the coins leave by the top-left corner, where the face would be.
 */
function streamerPoint(root: HTMLElement): { x: number; y: number; el: HTMLElement | null } {
  const base = root.getBoundingClientRect();
  const scope = root.closest('[data-live-frame], [data-live-card]') ?? root.parentElement ?? root;
  for (const el of Array.from(scope.querySelectorAll<HTMLElement>('[data-live-streamer]'))) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // A whole header row is marked in the feed: the face is at its start.
    const row = r.width > 96;
    return { x: (row ? r.left + 20 : r.left + r.width / 2) - base.left, y: r.top + r.height / 2 - base.top, el: row ? null : el };
  }
  return { x: 28, y: 28, el: null };
}

const Flight = memo(({ item, slot, still, lift, showMessage }: { item: GiftCelebration; slot: number; still: boolean; lift: string; showMessage: boolean }) => {
  const { t } = useTranslation();
  const plan = coinFlightPlan(item.amount);
  const small = !!item.tier.small;
  const card = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const coins = useRef<HTMLDivElement>(null);
  const amount = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = card.current;
    const root = el?.parentElement;
    if (!el || !root || typeof el.animate !== 'function') return;
    const enter = COIN_FLIGHT_ENTER_MS / plan.totalMs;
    const leave = plan.holdMs / plan.totalMs;
    const out = (plan.holdMs + COIN_FLIGHT_LEAVE_MS) / plan.totalMs;
    const running: Animation[] = [el.animate([
      { opacity: 0, transform: still ? 'none' : 'translateY(16px)', easing: ARRIVE },
      { opacity: 1, transform: 'none', offset: enter },
      { opacity: 1, transform: 'none', offset: leave, easing: 'ease-in' },
      { opacity: 0, transform: still ? 'none' : 'translateY(10px)', offset: out },
      { opacity: 0, transform: still ? 'none' : 'translateY(10px)' },
    ], { duration: plan.totalMs, fill: 'both' })];
    let frame = 0;

    if (!still && !small) {
      const base = root.getBoundingClientRect();
      const m = mark.current?.getBoundingClientRect();
      const from = m ? { x: m.left + m.width / 2 - base.left, y: m.top + m.height / 2 - base.top } : { x: 40, y: base.height - 80 };
      const to = streamerPoint(root);
      Array.from(coins.current?.children ?? []).forEach((coin, i) => {
        const frames: Keyframe[] = [];
        for (let k = 0; k <= COIN_FRAMES; k++) {
          const pose = coinPose(i, k / COIN_FRAMES, from, to);
          // Edge-on is a sliver, never nothing, so the coin does not blink.
          const turn = Math.abs(pose.spin) < 0.08 ? 0.08 : pose.spin;
          frames.push({
            opacity: pose.opacity,
            transform: `translate3d(${(pose.x - 10).toFixed(2)}px, ${(pose.y - 10).toFixed(2)}px, 0) scale(${(turn * pose.size / 20).toFixed(4)}, ${(pose.size / 20).toFixed(4)})`,
          });
        }
        const delay = plan.leadMs + i * plan.stepMs;
        running.push((coin as HTMLElement).animate(frames, { duration: plan.flightMs, delay, easing: 'linear', fill: 'both' }));
      });
      // The face swells as the coins arrive and settles after the last one. One
      // move for all of them: a nudge per coin restarts before it has finished
      // and makes the picture twitch.
      if (to.el) {
        const landing = (plan.coins - 1) * plan.stepMs + 320;
        running.push(to.el.animate([
          { transform: 'scale(1)', easing: ARRIVE },
          { transform: 'scale(1.06)', offset: Math.min(0.4, 220 / landing) },
          { transform: 'scale(1.06)', offset: Math.max(0.5, 1 - 260 / landing), easing: TRAVEL },
          { transform: 'scale(1)' },
        ], { duration: landing, delay: plan.leadMs + plan.flightMs - 60 }));
      }
      // A big tip counts its amount up as the card settles.
      if (plan.big && amount.current) {
        const label = amount.current;
        const start = performance.now();
        const tick = (now: number) => {
          const u = Math.max(0, Math.min(1, (now - start - 100) / 700));
          label.textContent = Math.round(item.amount * (1 - Math.pow(1 - u, 3))).toLocaleString();
          if (u < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      }
    }
    return () => {
      running.forEach(a => a.cancel());
      if (frame) cancelAnimationFrame(frame);
    };
    // A tip's flight is fixed when it lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const name = t(item.tier.labelKey, item.tier.name);
  const gift = small ? name : `${item.tier.emoji} ${name}`;
  return (
    <>
      <div
        ref={card}
        data-live-tip-card
        data-keep-dark
        data-big={plan.big ? '' : undefined}
        className={cn(
          'absolute left-3 flex max-w-[min(17rem,calc(100%-1.5rem))] items-start rounded-xl border text-white opacity-0 backdrop-blur-md',
          small ? 'gap-2 py-2 pl-2 pr-3' : 'gap-2.5 p-3',
          plan.big ? 'border-transparent' : 'border-white/15 bg-black/45',
        )}
        style={{
          bottom: `calc(${lift} + ${slot * 92}px)`,
          willChange: 'transform, opacity',
          ...(plan.big ? {
            // The theme's colour on the edge only; the card stays dark glass.
            background: 'linear-gradient(rgba(12,12,16,.74), rgba(12,12,16,.74)) padding-box, linear-gradient(135deg, var(--tint-accent, #fff), rgba(255,255,255,.55)) border-box',
          } : null),
        }}
      >
        <span ref={mark} className={cn('shrink-0', !small && 'mt-0.5')}><TipperFace item={item} className={small ? 'h-7 w-7' : 'h-8 w-8'} /></span>
        <div className="min-w-0 flex-1">
          {small ? (
            <p className="flex h-7 items-center gap-1.5 text-[13px] leading-4">
              <span className="min-w-0 truncate font-semibold">{item.username ? `${item.username} · ` : ''}{gift}</span>
              <img src={`/gift-show/small/${item.tier.key}.webp?v=6`} alt="" className="h-7 w-7 shrink-0" />
              <span className="shrink-0 font-extrabold tabular-nums">{item.amount.toLocaleString()}</span>
            </p>
          ) : (
            <>
              <p className="truncate text-xs font-semibold leading-4 text-white/75">
                {item.username ? `${item.username} · ` : ''}{gift}
              </p>
              <p className={cn('font-extrabold tabular-nums leading-[22px]', plan.big ? 'text-[19px]' : 'text-[17px]')}>
                <span ref={amount}>{item.amount.toLocaleString()}</span>
              </p>
            </>
          )}
          {showMessage && item.message && <p className="mt-0.5 line-clamp-2 text-[13px] font-medium leading-[17px] text-white/90">{item.message}</p>}
        </div>
      </div>
      {!still && !small && (
        <div ref={coins} aria-hidden>
          {Array.from({ length: plan.coins }, (_, i) => (
            <img key={i} src={dehubCoin} alt="" className="absolute left-0 top-0 h-5 w-5 opacity-0" style={{ willChange: 'transform, opacity' }} />
          ))}
        </div>
      )}
    </>
  );
});
Flight.displayName = 'Flight';

export function TipCoinFlight({ items, lift = '3.5rem', className, showMessage = true }: {
  showMessage?: boolean;
  items: GiftCelebration[];
  /** How far up from the foot of the player the card sits (a CSS length), clear of whatever is there. */
  lift?: string;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  // Newest above an older one still on screen. A card keeps the place it
  // landed in, so one leaving never makes the other jump.
  const shown = items.slice(-2);
  const slots = useRef(new Map<string, number>());
  for (const id of Array.from(slots.current.keys())) if (!shown.some(item => item.id === id)) slots.current.delete(id);
  for (const item of shown) {
    if (slots.current.has(item.id)) continue;
    const taken = new Set(slots.current.values());
    slots.current.set(item.id, taken.has(0) ? (taken.has(1) ? 2 : 1) : 0);
  }
  return (
    <div aria-hidden data-live-tip-flight className={cn('pointer-events-none absolute inset-0 z-30', className)}>
      {shown.map(item => <Flight key={item.id} item={item} slot={slots.current.get(item.id) ?? 0} still={reduced} lift={lift} showMessage={showMessage} />)}
    </div>
  );
}

export default TipCoinFlight;
