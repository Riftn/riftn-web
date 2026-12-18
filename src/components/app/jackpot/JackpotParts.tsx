/**
 * Pieces of the Christmas Jackpot page: snowfall, countdown, the tree of
 * players, the draw reel and the confetti burst. The draw animation only
 * ever shows the winner the server already drew; it never picks anything.
 */
import type React from 'react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Minus, Plus } from 'lucide-react';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName, personUsername } from '@/lib/person-name';
import type { JackpotPerson } from '@/lib/jackpot';

const GOLD = '#f3c969';
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Light snowfall over the hero. Stops when the tab is hidden or motion is reduced. */
export function Snowfall({ heavy = false }: { heavy?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const count = heavy ? 120 : 55;
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: 0.6 + Math.random() * 1.8, s: 0.25 + Math.random() * 0.7, d: Math.random() * Math.PI * 2,
    }));
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const f of flakes) {
        f.y += f.s * (heavy ? 1.8 : 1);
        f.d += 0.01;
        f.x += Math.sin(f.d) * 0.3;
        if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; }
        ctx.globalAlpha = 0.35 + f.r / 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = document.hidden ? 0 : requestAnimationFrame(tick);
    };
    const wake = () => { if (!document.hidden && !raf) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', wake);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [heavy]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}

/** Time left to the draw by the server's clock (offset = server minus this device). */
export function useCountdown(drawAt: string | undefined, offset = 0) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    setNow(Date.now() + offset);
    const id = window.setInterval(() => setNow(Date.now() + offset), 250);
    return () => window.clearInterval(id);
  }, [offset]);
  const left = Math.max(0, (drawAt ? new Date(drawAt).getTime() : 0) - now);
  const s = Math.floor(left / 1000);
  return { left, days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

export function Countdown({ parts, labels }: {
  parts: { days: number; hours: number; minutes: number; seconds: number };
  labels: [string, string, string, string];
}) {
  const cells = [parts.days, parts.hours, parts.minutes, parts.seconds];
  return (
    <div className="grid grid-cols-4 gap-2" data-jackpot-countdown role="timer" aria-live="off">
      {cells.map((value, i) => (
        <div key={i} className="rounded-[10px] px-1 py-2.5 text-center" style={{ background: 'rgba(255,255,255,0.07)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.12)' }}>
          <span className="block text-[28px] font-bold leading-none tabular-nums text-white sm:text-[34px]">{String(value).padStart(2, '0')}</span>
          <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wide text-white/70">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export function PersonAvatar({ person, size, ring }: { person: JackpotPerson; size: number; ring?: string }) {
  const src = buildAvatarUrl(person.address, person.avatar ?? undefined, Math.round(size * 2));
  const name = personName(person);
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-white"
      style={{ width: size, height: size, boxShadow: ring ? `0 0 0 2px ${ring}` : undefined, fontSize: Math.max(8, size * 0.42) }}
    >
      {src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="font-semibold">{name.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}

/** Ornament spots inside a triangle, top to bottom, wider rows holding more. Deterministic. */
function ornamentSpots(n: number) {
  if (n <= 0) return [];
  let rows = 3;
  const capacity = (r: number) => Array.from({ length: r }, (_, k) => Math.max(1, Math.round((k + 1) * 1.6))).reduce((a, b) => a + b, 0);
  while (capacity(rows) < n) rows++;
  const spots: { x: number; y: number; size: number }[] = [];
  const top = 17;
  const bottom = 82;
  for (let k = 0; k < rows && spots.length < n; k++) {
    const perRow = Math.max(1, Math.round((k + 1) * 1.6));
    const y = top + ((k + 0.6) / rows) * (bottom - top);
    const half = 4 + ((k + 0.6) / rows) * 36;
    const size = Math.min(((bottom - top) / rows) * 0.82, (half * 2) / perRow * 0.82);
    for (let i = 0; i < perRow && spots.length < n; i++) {
      const t = perRow === 1 ? 0.5 : i / (perRow - 1);
      const wobble = ((k * 7 + i * 13) % 5 - 2) * 0.25;
      spots.push({ x: 50 - half + t * half * 2 + wobble, y, size });
    }
  }
  return spots;
}

const ORNAMENT_RINGS = ['#e5484d', '#3fb77a', GOLD, '#f5f5f5'];

/**
 * The tree. Every player hangs as an ornament with their picture; zoom with
 * the buttons, pinch, or ctrl + scroll, and pan by scrolling.
 */
export function JackpotTree({ people, me, highlight, labels, emptyText, glow }: {
  people: JackpotPerson[];
  me?: string | null;
  highlight?: string | null;
  labels: { zoomIn: string; zoomOut: string };
  emptyText: string;
  glow?: boolean;
}) {
  const [zoom, setZoom] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const spots = useMemo(() => ornamentSpots(people.length), [people.length]);
  const focus = highlight || null;

  useEffect(() => {
    if (!focus || !box.current) return;
    const wrap = box.current;
    const el = wrap.querySelector<HTMLElement>(`[data-ornament="${focus}"]`);
    if (!el) return;
    // Scroll only the tree, never the page around it.
    wrap.scrollTo({
      left: el.offsetLeft - wrap.clientWidth / 2,
      top: el.offsetTop - wrap.clientHeight / 2,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }, [focus, zoom]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(z => Math.min(5, Math.max(1, z * (e.deltaY < 0 ? 1.12 : 0.89))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const pinch = useRef<{ d: number; z: number } | null>(null);
  const dist = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

  return (
    <div className="relative" data-keep-dark data-media-scrim>
      <div
        ref={box}
        className="relative overflow-auto rounded-[12px]"
        style={{ aspectRatio: '5 / 6', background: 'radial-gradient(120% 80% at 50% 10%, #16261e 0%, #0b1210 55%, #070a09 100%)', touchAction: zoom > 1 ? 'pan-x pan-y' : 'pan-y' }}
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { d: dist(e.touches), z: zoom }; }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current) setZoom(Math.min(5, Math.max(1, pinch.current.z * (dist(e.touches) / pinch.current.d))));
        }}
        onTouchEnd={() => { pinch.current = null; }}
        data-jackpot-tree
      >
        <div className="relative" style={{ width: `${zoom * 100}%`, aspectRatio: '5 / 6' }}>
          <svg viewBox="0 0 100 120" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <linearGradient id="jk-tree" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#1f6b44" />
                <stop offset="1" stopColor="#0f3d27" />
              </linearGradient>
              <radialGradient id="jk-star" cx="50%" cy="50%" r="50%">
                <stop offset="0" stopColor="#fff6d6" />
                <stop offset="1" stopColor={GOLD} stopOpacity="0" />
              </radialGradient>
            </defs>
            {[0, 1, 2, 3].map((i) => {
              const y0 = 14 + i * 17;
              const y1 = 44 + i * 19;
              const half = 16 + i * 8;
              return <path key={i} d={`M50 ${y0} L${50 + half} ${y1} Q50 ${y1 + 4} ${50 - half} ${y1} Z`} fill="url(#jk-tree)" opacity={0.92 + i * 0.02} />;
            })}
            <rect x="46" y="101" width="8" height="10" rx="1.5" fill="#4a2c18" />
            <circle cx="50" cy="12" r={glow ? 9 : 6} fill="url(#jk-star)" opacity={glow ? 1 : 0.7} />
            <path d="M50 7.5 L51.4 10.6 L54.6 10.9 L52.2 13 L52.9 16.2 L50 14.5 L47.1 16.2 L47.8 13 L45.4 10.9 L48.6 10.6 Z" fill={GOLD} />
          </svg>
          {people.length === 0 ? (
            <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-[14px] font-semibold text-white/80">{emptyText}</p>
          ) : null}
          {people.map((p, i) => {
            const spot = spots[i];
            if (!spot) return null;
            const mine = !!me && p.address === me;
            const lit = focus === p.address;
            const style: CSSProperties = { left: `${spot.x}%`, top: `${spot.y}%`, width: `${spot.size}%`, transform: 'translate(-50%, -50%)' };
            return (
              <span
                key={p.address}
                data-ornament={p.address}
                title={personUsername(p) ? `@${personUsername(p)}` : personName(p)}
                className="absolute aspect-square"
                style={style}
              >
                <span
                  className="block h-full w-full overflow-hidden rounded-full"
                  style={{
                    boxShadow: `0 0 0 ${mine || lit ? 2.5 : 1.5}px ${mine || lit ? GOLD : ORNAMENT_RINGS[i % ORNAMENT_RINGS.length]}${lit ? `, 0 0 14px 4px ${GOLD}` : ''}`,
                    background: 'rgba(255,255,255,0.12)',
                  }}
                >
                  <OrnamentFace person={p} />
                </span>
              </span>
            );
          })}
        </div>
      </div>
      <div className="absolute bottom-2 right-2 flex gap-1.5">
        <button type="button" aria-label={labels.zoomOut} onClick={() => setZoom(z => Math.max(1, z / 1.4))} className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-black/55 text-white backdrop-blur" data-on-media>
          <Minus className="h-4 w-4" />
        </button>
        <button type="button" aria-label={labels.zoomIn} onClick={() => setZoom(z => Math.min(5, z * 1.4))} className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-black/55 text-white backdrop-blur" data-on-media>
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function OrnamentFace({ person }: { person: JackpotPerson }) {
  const src = buildAvatarUrl(person.address, person.avatar ?? undefined, 96);
  if (src) return <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />;
  return <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-white">{personName(person).slice(0, 1).toUpperCase()}</span>;
}

/** Gold confetti burst for the reveal. Skipped when motion is reduced. */
export function Confetti({ run }: { run: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!run || !canvas || reducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = (canvas.width = canvas.clientWidth);
    const h = (canvas.height = canvas.clientHeight);
    const colours = [GOLD, '#fff1c1', '#e5484d', '#3fb77a', '#ffffff'];
    const bits = Array.from({ length: 140 }, () => ({
      x: w / 2, y: h * 0.45, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 11 - 3,
      r: 2 + Math.random() * 3, c: colours[Math.floor(Math.random() * colours.length)], a: Math.random() * Math.PI,
    }));
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const age = t - start;
      ctx.clearRect(0, 0, w, h);
      for (const b of bits) {
        b.vy += 0.22; b.vx *= 0.99; b.x += b.vx; b.y += b.vy; b.a += 0.1;
        ctx.globalAlpha = Math.max(0, 1 - age / 3200);
        ctx.fillStyle = b.c;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillRect(-b.r, -b.r / 2, b.r * 2, b.r); ctx.restore();
      }
      if (age < 3200) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}

const CARD = 76;
const GAP = 10;

/**
 * The draw reel: player cards slide past and slow down onto the winner the
 * server drew. `spin` false shows a slow idle roll while the beacon is awaited.
 */
export function DrawReel({ people, winner, spin, onDone }: {
  people: JackpotPerson[];
  winner?: JackpotPerson | null;
  spin: boolean;
  onDone?: () => void;
}) {
  const strip = useMemo(() => {
    const pool = people.length ? people : winner ? [winner] : [];
    if (!pool.length) return [];
    const items: JackpotPerson[] = [];
    while (items.length < 46) items.push(pool[items.length % pool.length]);
    if (winner) items.push(winner);
    for (let i = 0; i < 4; i++) items.push(pool[(i * 7) % pool.length]);
    return items;
  }, [people, winner]);
  const wrap = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!spin || !winner || !wrap.current) return;
    const width = wrap.current.clientWidth;
    const target = 46 * (CARD + GAP) - (width / 2 - CARD / 2);
    if (reducedMotion()) { setX(target); onDone?.(); return; }
    setX(0);
    setMoving(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => { setMoving(true); setX(target); }));
    const done = window.setTimeout(() => onDone?.(), 7400);
    return () => { cancelAnimationFrame(id); window.clearTimeout(done); };
  }, [spin, winner, onDone]);

  return (
    <div ref={wrap} className="relative overflow-hidden py-3" data-jackpot-reel>
      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[3px] -translate-x-1/2 rounded-full" style={{ background: GOLD, boxShadow: `0 0 12px ${GOLD}` }} />
      <div
        className={spin ? '' : 'jk-idle-roll'}
        style={{
          display: 'flex', gap: GAP, transform: `translateX(${-x}px)`,
          transition: moving ? 'transform 7s cubic-bezier(0.12, 0.6, 0.08, 1)' : 'none',
        }}
      >
        {strip.map((p, i) => (
          <div key={i} className="flex shrink-0 flex-col items-center gap-1.5 rounded-[10px] py-2" style={{ width: CARD, background: 'rgba(255,255,255,0.06)' }}>
            <PersonAvatar person={p} size={44} ring={ORNAMENT_RINGS[i % ORNAMENT_RINGS.length]} />
            <span className="w-full truncate px-1 text-center text-[11px] font-semibold text-white/85">{personName(p)}</span>
          </div>
        ))}
      </div>
      <style>{`@keyframes jk-roll{from{transform:translateX(0)}to{transform:translateX(-${20 * (CARD + GAP)}px)}}.jk-idle-roll{animation:jk-roll 9s linear infinite}@media (prefers-reduced-motion: reduce){.jk-idle-roll{animation:none}}`}</style>
    </div>
  );
}
