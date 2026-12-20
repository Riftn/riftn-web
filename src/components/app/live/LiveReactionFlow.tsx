import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from 'framer-motion';
import { useReactionFlow } from '@/hooks/use-reaction-flow';
import { COMBO_GAP_MS, LIVE_REACTION_EMOJI, REACTION_LANE_WIDTH, fountainDuration, fountainPose, fountainSize, type FountainLane, type ReactionParticle } from '@/lib/live/reaction-flow';
import { useAuth } from '@/contexts/AuthContext';
import { LiveHeartGlyph } from '@/components/app/live/LiveHeartGlyph';

/**
 * What the viewer who tapped is about to see, played locally.
 *
 * `nonce` is what makes a repeat of the same reaction a new particle; the type
 * alone cannot, because tapping 👍 twice is the common case.
 */
export interface SelfReaction {
  type: unknown;
  weight?: number;
  nonce: number;
}

export function LiveReactionFlow({ streamId, enabled, bottom = 24, self, feed = false }: {
  streamId?: string | null;
  enabled: boolean;
  bottom?: number;
  /** Feed reactions stay inside their own video, even while the card moves. */
  feed?: boolean;
  /**
   * The signed-in viewer's own reaction, played the instant they tap it.
   *
   * A tip puts its celebration up on submission and lets the broadcast serve
   * the rest of the room. Reactions used to take the echo as their only
   * source, so a viewer whose socket had dropped, who was not in the room, or
   * whose stream id never resolved tapped the thumb and saw nothing at all —
   * no floating thumb, no error, nothing. The echo is still what the room
   * sees; this is only the sender's own copy.
   */
  self?: SelfReaction | null;
}) {
  const { reactions, addReaction, launchReaction, clearReactions } = useReactionFlow();
  const reducedMotion = useReducedMotion();
  const { isAuthenticated, walletAddress } = useAuth();
  useEffect(() => {
    clearReactions();
    if (!streamId || !enabled) return;
    let cancelled = false;
    let subscription: { leave: () => void } | undefined;
    import('@/lib/api/dehub/stream-presence').then(({ watchStreamReactions }) => {
      if (!cancelled) subscription = watchStreamReactions(streamId, event => {
        // Already played locally on tap — this is the same reaction coming
        // back round, not a second one.
        if (event.isOwnReaction) return;
        addReaction(event.reactionType, event.weight, event.taps);
      });
    }).catch(() => undefined);
    return () => { cancelled = true; subscription?.leave(); clearReactions(); };
  }, [streamId, enabled, addReaction, clearReactions, isAuthenticated, walletAddress]);

  const lastSelfNonce = useRef<number | null>(null);
  const [combo, setCombo] = useState<{ n: number; at: number; on: boolean } | null>(null);
  const comboTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (comboTimer.current !== null) clearTimeout(comboTimer.current); }, []);
  useEffect(() => {
    if (!self || self.nonce === lastSelfNonce.current) return;
    lastSelfNonce.current = self.nonce;
    // Up at once, one per tap: tapping again sends another, like applause.
    launchReaction(self.type, self.weight ?? 1);
    // Taps in quick succession count up beside the button.
    const now = Date.now();
    setCombo(current => ({ n: current && now - current.at < COMBO_GAP_MS ? current.n + 1 : 1, at: now, on: true }));
    if (comboTimer.current !== null) clearTimeout(comboTimer.current);
    comboTimer.current = setTimeout(() => {
      comboTimer.current = null;
      setCombo(current => (current ? { ...current, on: false } : current));
    }, COMBO_GAP_MS);
  }, [self, launchReaction]);

  const lane = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<{ el: HTMLElement; fixed: boolean } | null>(null);
  const active = !feed && reactions.length > 0;

  useLayoutEffect(() => {
    if (!active || !lane.current) { setHost(null); return; }
    // Dedicated players can fly to a counter outside the video.
    let el: HTMLElement | null = lane.current.parentElement;
    while (el && el !== document.body && getComputedStyle(el).position !== 'fixed') el = el.parentElement;
    setHost(el && el !== document.body ? { el, fixed: false } : { el: document.body, fixed: true });
  }, [active]);

  // Layout effect, so the first frame is already in place and never flashes
  // in the corner of the page.
  useLayoutEffect(() => {
    if (!host) return;
    // Reposition a detached player layer only when its anchor can move.
    let frame = 0;
    let last = '';
    const sync = () => {
      frame = 0;
      const from = lane.current?.getBoundingClientRect();
      const to = layer.current;
      if (!from || !to) return;
      const base = host.fixed ? { left: 0, top: 0 } : host.el.getBoundingClientRect();
      const next = `${from.left - base.left}|${from.top - base.top}|${from.width}|${from.height}`;
      if (next === last) return;
      last = next;
      to.style.transform = `translate3d(${from.left - base.left}px, ${from.top - base.top}px, 0)`;
      to.style.width = `${from.width}px`;
      to.style.height = `${from.height}px`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
    sync();
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    if (lane.current) observer?.observe(lane.current);
    if (!host.fixed) observer?.observe(host.el);
    // Also cover layout shifts that don't fire scroll or resize.
    const slow = window.setInterval(schedule, 400);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
      window.clearInterval(slow);
    };
  }, [host]);

  const particles = <>
    {reactions.map(item => <ReactionParticleView key={item.id} item={item} lane={lane} still={!!reducedMotion} />)}
    {combo && combo.n >= 2 && <ComboCount n={combo.n} on={combo.on} lane={lane} still={!!reducedMotion} />}
  </>;

  if (feed) {
    // Clip at the picture, leaving room for the curve on either side of the lane.
    return <div aria-hidden="true" data-live-reaction-layer className="pointer-events-none absolute inset-0 z-[9] overflow-hidden">
      <div ref={lane} data-live-reaction-flow data-feed-lane className="absolute right-1"
        style={{ bottom: `min(${bottom}px, 30%)`, width: REACTION_LANE_WIDTH, height: 'min(52%, 400px)' }}>
        {particles}
      </div>
    </div>;
  }

  return <>
    <div ref={lane} aria-hidden="true" data-live-reaction-flow className="pointer-events-none absolute right-1"
      style={{ bottom, width: REACTION_LANE_WIDTH, height: 'min(52%, 400px)' }} />
    {host && createPortal(
      <div ref={layer} aria-hidden="true" data-live-reaction-layer
        className={`pointer-events-none left-0 top-0 ${host.fixed ? 'fixed z-40' : 'absolute z-[60]'}`}>
        {particles}
      </div>,
      host.el,
    )}
  </>;
}

/**
 * Where the fountain starts: the middle of the like button nearest the lane,
 * in the lane's own coordinates. A live with no like button on screen (the
 * broadcaster's own view) starts from the foot of the lane instead.
 */
function launchPoint(lane: HTMLElement | null): FountainLane {
  // A feed's action bar can sit below the picture or beside another live.
  // Local CSS pixels stay aligned even when a carousel scales the card.
  if (lane?.hasAttribute('data-feed-lane')) {
    const w = lane.clientWidth || REACTION_LANE_WIDTH;
    const h = lane.clientHeight;
    return { w, h, fromX: w - 42, fromY: h };
  }
  const box = lane?.getBoundingClientRect();
  const w = box?.width || REACTION_LANE_WIDTH;
  const h = box?.height || 300;
  const fallback = { w, h, fromX: w - 34, fromY: h };
  if (!box || typeof document === 'undefined') return fallback;
  let best: { x: number; y: number; d: number } | null = null;
  document.querySelectorAll<HTMLElement>('[data-live-like]').forEach(button => {
    const r = button.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const d = Math.hypot(x - box.right, y - box.bottom);
    if (!best || d < best.d) best = { x, y, d };
  });
  // Another card's button further down the feed is not this live's.
  const near = best as { x: number; y: number; d: number } | null;
  const from = !near || near.d > 520 || near.y < box.top ? fallback : { w, h, fromX: near.x - box.left, fromY: near.y - box.top };
  return { ...from, ...likeCounter(box) };
}

/**
 * The like counter the reactions are pulled into: the one in this live's top
 * row, above the lane. None on screen (a feed card, the desktop player) and
 * the reactions climb and fade as before.
 */
function likeCounter(box: DOMRect): { toX?: number; toY?: number } {
  let best: { x: number; y: number; d: number } | null = null;
  document.querySelectorAll<HTMLElement>('[data-live-likes]').forEach(chip => {
    const r = chip.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = r.left + 10;
    const y = r.top + r.height / 2;
    const d = Math.hypot(x - box.left, y - box.top);
    if (y < box.top && (!best || d < best.d)) best = { x, y, d };
  });
  const chip = best as { x: number; y: number; d: number } | null;
  // Another live's counter, a screen away, is not this one's.
  if (!chip || chip.d > 1100) return {};
  return { toX: chip.x - box.left, toY: chip.y - box.top };
}

/** Frames sampled from fountainPose per climb; the browser eases between them. */
const POSE_FRAMES = 36;

/**
 * One emoji on its climb, driven by fountainPose (the same curve the app
 * draws) but handed to the browser as a Web Animation of transform and
 * opacity only. The browser runs that on the compositor, off the main thread,
 * so a busy page (chat arriving, the player decoding) cannot make it stutter.
 */
function ReactionParticleView({ item, lane, still }: { item: ReactionParticle; lane: React.RefObject<HTMLDivElement>; still: boolean }) {
  const seed = Number(item.id);
  const own = !!item.own;
  const ref = useRef<HTMLSpanElement>(null);
  const size = fountainSize(seed, own, item.big);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const from = launchPoint(lane.current);
    const left = from.fromX - size / 2;
    const top = from.fromY - size / 2;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= POSE_FRAMES; i++) {
      const pose = fountainPose(seed, own, i / POSE_FRAMES, from);
      frames.push(still
        ? { opacity: pose.opacity, transform: `translate3d(${left.toFixed(2)}px, ${(top - 24).toFixed(2)}px, 0)` }
        : {
            opacity: pose.opacity,
            transform: `translate3d(${(left + pose.x).toFixed(2)}px, ${(top + pose.y).toFixed(2)}px, 0) rotate(${pose.rotate.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`,
          });
    }
    const animation = el.animate(frames, { duration: fountainDuration(seed, own), easing: 'linear', fill: 'both' });
    return () => animation.cancel();
    // A particle's path is fixed at birth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>
    <span ref={ref} data-live-reaction={item.type} data-own={own ? '' : undefined}
      className="absolute left-0 top-0 leading-none"
      style={{ fontSize: size, width: size, height: size, opacity: 0, willChange: 'transform, opacity',
        // text-shadow, not a drop-shadow filter: a filter on a moving glyph is
        // an offscreen repaint every frame in Safari, over a playing video.
        textShadow: '0 2px 6px rgba(0,0,0,.45)' }}
    >{item.type === 'HEART' || item.type === 'LIKE' ? <LiveHeartGlyph size={size} /> : LIVE_REACTION_EMOJI[item.type]}</span>
    {item.value ? <ValueTag item={item} size={size} lane={lane} still={still} /> : null}
  </>;
}

/**
 * "+14" riding a badge holder's own reaction: what their tap adds to the
 * likes. Same path as the reaction, just above it and upright, and gone as it
 * reaches the counter. Plain bold white with the counter's text shadow.
 */
function ValueTag({ item, size, lane, still }: { item: ReactionParticle; size: number; lane: React.RefObject<HTMLDivElement>; still: boolean }) {
  const seed = Number(item.id);
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const from = launchPoint(lane.current);
    const duration = fountainDuration(seed, true);
    const left = from.fromX;
    const top = from.fromY - size * 0.95;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= POSE_FRAMES; i++) {
      const pose = fountainPose(seed, true, i / POSE_FRAMES, from);
      frames.push({
        opacity: pose.opacity,
        transform: still
          ? `translate3d(${left.toFixed(2)}px, ${(top - 24).toFixed(2)}px, 0) translate(-50%, -50%)`
          : `translate3d(${(left + pose.x).toFixed(2)}px, ${(top + pose.y).toFixed(2)}px, 0) translate(-50%, -50%) scale(${(0.72 + 0.28 * Math.min(1, pose.scale)).toFixed(4)})`,
      });
    }
    const animation = el.animate(frames, { duration, easing: 'linear', fill: 'both' });
    // Joins the reaction where it is now, if the tag mounted after it.
    animation.currentTime = Math.max(0, Math.min(duration, duration - (item.expiresAt - Date.now())));
    return () => animation.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <span ref={ref} data-live-reaction-value data-keep-dark
    className="absolute left-0 top-0 whitespace-nowrap text-[15px] font-extrabold leading-none tabular-nums text-white"
    style={{ opacity: 0, willChange: 'transform, opacity', textShadow: '0 1px 2px rgb(0 0 0 / 0.8), 0 0 8px rgb(0 0 0 / 0.4)' }}
  >+{item.value}</span>;
}

/**
 * "x5" just above the like button while the viewer keeps tapping. It slides in
 * on the second tap, swells a touch on each one after, and slides away once
 * the taps stop. Always over the video, so it keeps the dark glass.
 */
function ComboCount({ n, on, lane, still }: { n: number; on: boolean; lane: React.RefObject<HTMLDivElement>; still: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [shown, setShown] = useState(false);
  useLayoutEffect(() => {
    const from = launchPoint(lane.current);
    setAt({ x: from.fromX, y: from.fromY - 46 });
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
    // Placed once, when the run starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (still || typeof ref.current?.animate !== 'function') return;
    const animation = ref.current.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'cubic-bezier(0.25,0.8,0.25,1)' });
    return () => animation.cancel();
  }, [n, still]);
  if (!at) return null;
  const visible = shown && on;
  return <div data-live-combo className="absolute left-0 top-0"
    style={{
      transform: `translate3d(${at.x}px, ${at.y + (visible || still ? 0 : 8)}px, 0) translate(-50%, -50%)`,
      opacity: visible ? 1 : 0,
      transition: `transform ${on ? 180 : 280}ms cubic-bezier(0.25,0.8,0.25,1), opacity ${on ? 180 : 280}ms ease`,
    }}>
    <span ref={ref} className="flex h-[26px] items-center rounded-lg border border-white/15 bg-black/45 px-[9px] text-[13px] font-extrabold tabular-nums text-white backdrop-blur-md">
      <span className="mr-px opacity-70">x</span>{n}
    </span>
  </div>;
}
