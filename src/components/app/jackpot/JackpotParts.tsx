/**
 * Pieces of the Christmas Jackpot page: snowfall, countdown, the tree of
 * players, the draw reel and the confetti burst. The draw animation only
 * ever shows the winner the server already drew; it never picks anything.
 */
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { focusPoint, frame, overview, zoomAt, type Viewport, type useJackpotTree } from '@/lib/useJackpotTree';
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

const ORNAMENT_RINGS = ['#e5484d', '#3fb77a', GOLD, '#f5f5f5'];

// The countdown ticks four times a second. Only repaint a bauble if its finish changes.
export const GlassBauble = memo(function GlassBauble({ gold, index }: { gold: boolean; index: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [light, enamel, shade] = gold
    ? ["#fff3af", "#ffba32", "#93430d"]
    : [
        ["#ff9399", "#e82343", "#750821"],
        ["#a6ffef", "#02bda8", "#005452"],
        ["#c7e9ff", "#448efd", "#153590"],
      ][index % 3];
  return (
    <svg viewBox="0 -32 100 132" aria-hidden="true" className="pointer-events-none absolute left-0 top-[-32%] h-[132%] w-full">
      <defs>
        <linearGradient id={`brass${id}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0" stopColor="#98521b" />
          <stop offset="0.35" stopColor="#fff8b6" />
          <stop offset="0.65" stopColor="#d08824" />
          <stop offset="1" stopColor="#ffe99c" />
        </linearGradient>
        <radialGradient id={`glass${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0.48" stopColor={shade} stopOpacity="0" />
          <stop offset="0.76" stopColor={shade} stopOpacity="0.16" />
          <stop offset="0.87" stopColor={enamel} stopOpacity="0.86" />
          <stop offset="0.94" stopColor={light} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
      </defs>
      <path d="M50 -32 V-25" stroke="#ffd476" strokeWidth="2" />
      <circle cx="50" cy="-18" r="8" fill="none" stroke={`url(#brass${id})`} strokeWidth="3.5" />
      <path d="M38 -12 Q50 -15 62 -12 L66 4 Q61 10 56 5 Q50 11 44 5 Q39 10 34 4 Z" fill={`url(#brass${id})`} stroke="#a26721" strokeWidth="1.5" />
      <path d="M41 -9 L40 2 M48 -9 V2 M55 -9 V2 M61 -9 L62 2" stroke="#8e4a14" strokeOpacity="0.6" strokeWidth="2" />
      <circle cx="50" cy="50" r="50" fill={`url(#glass${id})`} />
      <path d="M10 46 Q16 10 52 9 Q29 18 24 33 Z" fill="#ffffff" fillOpacity="0.45" />
      <path d="M18 29 Q24 18 36 15" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="15" cy="38" r="3" fill="#ffffff" />
      <path d="M51 92 Q79 90 89 62 Q83 84 70 88 Z" fill={light} fillOpacity="0.95" />
      <path d="M73 80 Q81 75 84 68" fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
});

const WinterScene = memo(function WinterScene() {
  const [unavailable, setUnavailable] = useState(false);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none">
      <svg viewBox="0 0 400 500" className="absolute inset-0 size-full" style={{ background: 'radial-gradient(ellipse at 50% 70%, #7499d5, #122e69 70%, #07183a)' }}>
        <path d="M0 267 60 167 96 211 228 115 320 210 361 169 400 207V500H0Z" fill="#6689c5" />
        <path d="M0 289 60 191 96 254 234 138 320 234 361 195 400 245V500H0Z" fill="#28477c" />
        <path d="M0 394 Q70 366 200 401 T400 390V500H0Z" fill="#e1edff" />
        <path d="M178 356H222V426H178Z" fill="#643222" />
        {[0, 1, 2, 3, 4].map(i => {
          const w = 48 + i * 34;
          return (
            <g key={i} transform={`translate(200 ${55 + 53 * i})`}>
              <path d={`M0 0 Q${w / 2} 94 ${w} 118 Q0 159 ${-w} 118 Q${-w / 2} 94 0 0`} fill="#0b453e" stroke="#092e31" strokeWidth="5" />
              <path d={`M${-w} 118 Q0 160 ${w} 118`} fill="none" stroke="#c1dfed" strokeWidth="6" strokeLinecap="round" />
              <path d={`M${-w * 0.75} 96 Q0 142 ${w * 0.75} 96`} fill="none" stroke="#ffdc77" strokeWidth="4" strokeDasharray="1 13" strokeLinecap="round" />
            </g>
          );
        })}
        <path d="M200 14 207 32 228 33 212 46 217 66 200 54 183 66 188 46 172 33 193 32Z" fill="#ffd065" stroke="#fff1ba" strokeWidth="2" />
        {[98, 152, 213, 267].map((x, i) => <g key={x} transform={`translate(${x} ${410 + (i % 2) * 12})`}>
          <rect width="45" height="38" rx="4" fill={i % 2 ? '#9a1635' : '#cd3b30'} />
          <path d="M22 0V38 M0 12H45" stroke="#ffd574" strokeWidth="5" />
        </g>)}
      </svg>
      {!unavailable && <img alt="" draggable={false} referrerPolicy="no-referrer"
        src="https://raw.githubusercontent.com/Riftn/riftn-web/0bd99139621613d53f57008dc5f952c6153a80bb/public/jackpot-winter.png"
        onError={() => setUnavailable(true)} className="absolute inset-0 size-full" />}
    </div>
  );
});

export function JackpotTree({ tree, me, winner, labels, emptyText }: {
  tree: ReturnType<typeof useJackpotTree>;
  me?: string | null;
  winner?: string;
  labels: { zoomIn: string; zoomOut: string; title: string };
  emptyText: string;
}) {
  const { visible, selected, select, diameter, points, maxZoom, focus, selectedIndex } = tree;
  const [view, setView] = useState(overview);
  const { zoom } = view;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; view: Viewport } | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    const point = points[selectedIndex];
    if (!point) return;
    setView(v => focusPoint(point, Math.min(maxZoom, Math.max(v.zoom, focus ? 16 / diameter : 1))));
  }, [focus, selectedIndex, points, diameter, maxZoom]);

  const adjust = (factor: number) => setView(v => zoomAt(v, factor, maxZoom));
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.deltaY || (e.deltaY > 0 && el.dataset.zoom === '1' && !e.ctrlKey)) return;
      e.preventDefault();
      const bounds = el.getBoundingClientRect();
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? bounds.height : 1);
      const factor = Math.exp(Math.max(-0.45, Math.min(0.45, -pixels * 0.003)));
      setView(v => zoomAt(v, factor, maxZoom, (e.clientX - bounds.left) / bounds.width, (e.clientY - bounds.top) / bounds.height));
    };
    // Two-finger movement also pans. A single swipe at overview scrolls the page.
    const measure = (t: TouchList) => {
      const b = el.getBoundingClientRect();
      const a = t[0], c = t[1] ?? a;
      return {
        x: ((a.clientX + c.clientX) / 2 - b.left) / b.width,
        y: ((a.clientY + c.clientY) / 2 - b.top) / b.height,
        distance: Math.max(1, Math.hypot(a.clientX - c.clientX, a.clientY - c.clientY)),
      };
    };
    let last: ReturnType<typeof measure> | undefined;
    const start = (e: TouchEvent) => {
      last = e.touches.length ? measure(e.touches) : undefined;
      if (e.touches.length > 1) moved.current = true;
    };
    const move = (e: TouchEvent) => {
      const from = last;
      if (!from || !e.touches.length || (e.touches.length === 1 && el.dataset.zoom === '1')) return;
      if (e.cancelable) e.preventDefault();
      moved.current = true;
      const to = measure(e.touches);
      last = to;
      setView(v => zoomAt(v, to.distance / from.distance, maxZoom, from.x, from.y, to.x - from.x, to.y - from.y));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', start);
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', start);
    el.addEventListener('touchcancel', start);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', start);
      el.removeEventListener('touchcancel', start);
    };
  }, [maxZoom]);

  const control = "flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-40";
  const detailed = diameter * zoom >= 4;
  const enlarged = diameter * zoom > 23;
  const ornaments = useMemo(() => visible.map((p, i) => {
    const [x, y] = points[i];
    const mine = p.address.toLowerCase() === me;
    const lit = selected === p;
    const won = p.address.toLowerCase() === winner?.toLowerCase();
    const name = personName(p);
    const color = mine || won ? '#ffd65e' : ['#fa3653', '#0edac6', '#589bff'][i % 3];
    return (
      <button
        key={p.address}
        type="button"
        data-ornament={p.address}
        data-on-media
        title={personUsername(p) ? `@${personUsername(p)}` : name}
        aria-label={name}
        aria-pressed={lit}
        onClick={() => select(p)}
        onFocus={e => {
          if (e.currentTarget.matches(':focus-visible')) setView(v => focusPoint(points[i], v.zoom));
        }}
        className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform hover:z-10 hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
        style={{ left: `${x}%`, top: `${y}%`, width: `${diameter}%`, zIndex: lit ? 2 : undefined }}
      >
        <span className="relative block size-full overflow-hidden rounded-full" style={{
          background: detailed ? '#11233b' : `radial-gradient(circle at 30% 25%, white, ${color} 32%, #11233b 110%)`,
          boxShadow: lit ? '0 0 0 0.06em white, 0 0 0.6em #ffbd46' : detailed ? '0 0.12em 0.25em #000b' : undefined,
        }}>
          {detailed && <OrnamentFace person={p} enlarged={enlarged} />}
        </span>
        {detailed && <GlassBauble gold={mine || won} index={i} />}
        {won && <span aria-hidden className="absolute -bottom-1 right-0 text-amber-300 drop-shadow-lg">★</span>}
      </button>
    );
  }), [visible, points, diameter, me, winner, selected, select, detailed, enlarged]);

  return (
    <div className="mx-auto max-w-[500px] overflow-hidden rounded-2xl bg-[#09172e] text-white" data-keep-dark data-media-scrim>
      <div
        ref={box}
        className="relative overflow-clip select-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
        style={{ aspectRatio: '4 / 5', touchAction: zoom > 1 ? 'none' : 'pan-y', cursor: zoom > 1 ? 'grab' : undefined }}
        data-jackpot-tree
        data-zoom={zoom}
        role="group"
        aria-label={labels.title}
        tabIndex={0}
        onKeyDown={e => {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          const step = 0.12;
          switch (e.key) {
            case '+': case '=': adjust(1.4); break;
            case '-': case '_': adjust(1 / 1.4); break;
            case '0': case 'Home': setView(overview); break;
            case 'ArrowLeft': setView(v => frame(v.zoom, v.x + step, v.y)); break;
            case 'ArrowRight': setView(v => frame(v.zoom, v.x - step, v.y)); break;
            case 'ArrowUp': setView(v => frame(v.zoom, v.x, v.y + step)); break;
            case 'ArrowDown': setView(v => frame(v.zoom, v.x, v.y - step)); break;
            default: return;
          }
          e.preventDefault();
        }}
        onPointerDown={e => {
          if (!e.isPrimary) return;
          moved.current = false;
          if (e.pointerType !== 'touch' && zoom > 1 && e.button === 0) drag.current = { x: e.clientX, y: e.clientY, view };
        }}
        onPointerMove={e => {
          const start = drag.current;
          if (!start || e.pointerType === 'touch' || !(e.buttons & 1)) return;
          const dx = e.clientX - start.x, dy = e.clientY - start.y;
          if (!moved.current && Math.hypot(dx, dy) < 4) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          moved.current = true;
          setView(frame(start.view.zoom, start.view.x + dx / e.currentTarget.clientWidth, start.view.y + dy / e.currentTarget.clientHeight));
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onClickCapture={e => { if (moved.current && e.detail) e.stopPropagation(); }}
      >
        <div className="absolute inset-0 origin-top-left" style={{ fontSize: Math.min(16, 1.5 * diameter), transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${zoom})` }}>
          <WinterScene />
          <span aria-hidden className="pointer-events-none absolute left-1/2 top-[8%] aspect-square w-1/4 -translate-x-1/2 -translate-y-1/2 motion-safe:animate-pulse" style={{ background: 'radial-gradient(#fff9be99, transparent 70%)' }} />
          {!visible.length && <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-xl bg-black/70 p-3 text-center text-sm font-semibold">{emptyText}</p>}
          {ornaments}
        </div>
      </div>
      <div className="flex items-center gap-1 p-2" dir="ltr">
        <div className="min-w-0 flex-1 truncate text-center text-sm font-semibold" aria-live="polite" dir="auto">
          {selected ? personName(selected) : labels.title}
        </div>
        <button type="button" className={control} disabled={zoom <= 1} aria-label={labels.zoomOut} onClick={() => adjust(1 / 1.4)}><Minus size={16} /></button>
        <button type="button" className="min-w-14 h-11 rounded-full text-sm tabular-nums hover:bg-white/10" aria-label={`${labels.title} · 100%`} onClick={() => setView(overview)}>{Math.round(zoom * 100)}%</button>
        <button type="button" className={control} disabled={zoom >= maxZoom} aria-label={labels.zoomIn} onClick={() => adjust(1.4)}><Plus size={16} /></button>
      </div>
    </div>
  );
}

const OrnamentFace = memo(function OrnamentFace({ person, enlarged }: { person: JackpotPerson; enlarged: boolean }) {
  const src = buildAvatarUrl(person.address, person.avatar ?? undefined, enlarged ? 480 : 160);
  const [failed, setFailed] = useState<string | null>(null);
  if (src && src !== failed) return <img src={src} alt="" draggable={false} loading="lazy" onError={() => setFailed(src)} className="h-full w-full object-cover" />;
  return <span className="flex h-full w-full items-center justify-center font-bold text-white">{personName(person).replace(/^@/, '').slice(0, 1).toUpperCase()}</span>;
});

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
