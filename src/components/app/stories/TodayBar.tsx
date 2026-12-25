import { lazy, useCallback, Suspense, useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type PointerEvent } from 'react';
import { stepTodayBackground, todayBackgrounds, useCreateBackground, useTodayBackground } from '@/lib/today-bar';
import { useConnectionQuality } from '@/hooks/use-connection-quality';
import type { TodayPickerRequest } from './TodayBarPicker';

const TodayBarPicker = lazy(() => import('./TodayBarPicker'));

function motionUrl(id: string, icon: boolean, element: HTMLElement) {
  if (icon) return `/today-bar/v3/${id}-icon.webp`;
  const pixels = Math.ceil(Math.max(element.clientWidth, element.clientHeight * 364 / 48) * window.devicePixelRatio);
  if (pixels <= 1092) return `/today-bar/v3/${id}-3x.webp`;
  if (pixels <= 1456) return `/today-bar/v3/${id}-4x.webp`;
  return `/today-bar/v2/${id}.webp?rev=3`;
}

// Only an opted-in surface mounts this observer. The still underneath stays in place.
function TodayMotion({ id, icon = false }: { id: string; icon?: boolean }) {
  const { liteMode } = useConnectionQuality();
  const memory = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (liteMode || (memory && memory <= 4)) return null;
  return <VisibleMotion id={id} icon={icon} />;
}

function VisibleMotion({ id, icon }: { id: string; icon: boolean }) {
  const frame = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState('');
  useEffect(() => {
    const element = frame.current;
    if (!element || typeof IntersectionObserver === 'undefined' || !window.matchMedia) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    let playing = false;
    let timer: number | undefined;
    const settle = () => {
      window.clearTimeout(timer);
      if (playing) {
        playing = false;
        setSrc('');
      }
      if (!visible || document.hidden || reduced.matches) return;
      timer = window.setTimeout(() => {
        playing = true;
        setSrc(motionUrl(id, icon, element));
      }, 500);
    };
    const onScroll = (event: Event) => {
      if (event.target === document || (event.target instanceof Element && event.target.contains(element))) settle();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      if (visible) document.addEventListener('scroll', onScroll, { passive: true, capture: true });
      else document.removeEventListener('scroll', onScroll, true);
      settle();
    }, { threshold: 0.5 });
    observer.observe(element);
    document.addEventListener('visibilitychange', settle);
    window.addEventListener('resize', settle);
    reduced.addEventListener('change', settle);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('visibilitychange', settle);
      window.removeEventListener('resize', settle);
      reduced.removeEventListener('change', settle);
    };
  }, [id, icon]);

  return (
    <span data-today-motion ref={frame} aria-hidden>
      {src && <img alt="" draggable={false} src={src} fetchPriority="low" onError={() => setSrc('')} />}
    </span>
  );
}

const holdMs = 480;
const slop = 10;

function useTodayGestures(index: number, icon: boolean) {
  const [request, setRequest] = useState<TodayPickerRequest | null>();
  // A mouse gets the same small menu as the activity bar, a finger gets the sheet.
  const [mouse, setMouse] = useState(false);
  const pointer = useRef('mouse');
  const open = !!request;
  const show = (x: number, y: number) => {
    setMouse(pointer.current === 'mouse');
    setRequest({ point: { x, y } });
  };
  const gesture = useRef<{ id: number; x: number; y: number; timer: number; held: boolean } | null>(null);
  const suppressTap = useRef(false);

  const cancel = useCallback(() => {
    if (!gesture.current) return;
    window.clearTimeout(gesture.current.timer);
    window.removeEventListener('blur', cancel);
    gesture.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);

  function begin(event: PointerEvent<HTMLElement>) {
    cancel();
    pointer.current = event.pointerType || 'mouse';
    suppressTap.current = !event.isPrimary;
    if (!event.isPrimary || event.button !== 0) return;
    window.addEventListener('blur', cancel);
    // Keep the originating button as the tap target, including a drag off its edge.
    const target = (event.target as Element).closest('button') ?? event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const timer = window.setTimeout(() => {
      if (!gesture.current) return;
      gesture.current.held = true;
      suppressTap.current = true;
      show(gesture.current.x, gesture.current.y);
    }, holdMs);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false, timer };
  }

  function track(event: PointerEvent<HTMLElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId || active.held) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < slop) return;
    window.clearTimeout(active.timer);
    suppressTap.current = true;
    if (icon || Math.abs(dy) >= Math.abs(dx)) cancel();
  }

  function finish(event: PointerEvent<HTMLElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    cancel();
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= slop) suppressTap.current = true;
    if (!icon && !active.held && Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepTodayBackground(dx < 0 ? 1 : -1);
    }
  }

  const events: HTMLAttributes<HTMLElement> = {
    onPointerDown: begin,
    onPointerMove: track,
    onPointerUp: finish,
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
    onClickCapture(event) {
      if (!suppressTap.current || event.detail === 0) return;
      event.stopPropagation();
      event.preventDefault();
      suppressTap.current = false;
    },
    onContextMenu(event) {
      // The round + sits in the activity bar: a right click there opens the bar's own menu.
      if (icon && pointer.current === 'mouse') { cancel(); return; }
      event.preventDefault();
      event.stopPropagation();
      if (icon || (suppressTap.current && !gesture.current?.held)) return;
      cancel();
      suppressTap.current = true;
      show(event.clientX, event.clientY);
    },
    onKeyDown(event) {
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault();
        event.stopPropagation();
        const rect = event.currentTarget.getBoundingClientRect();
        pointer.current = 'mouse';
        show(rect.left, rect.bottom);
      } else if (!icon && index >= 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        stepTodayBackground(event.key === 'ArrowRight' ? 1 : -1);
      }
    },
  };
  const picker = request !== undefined && (
    <Suspense fallback={null}><TodayBarPicker request={request} mouse={mouse} icon={icon} index={index} onClose={() => setRequest(null)} /></Suspense>
  );
  return { events, picker, open };
}

export function TodayBar({ children, paused }: { children: ReactNode; paused: boolean }) {
  const index = useTodayBackground();
  const { events, picker, open } = useTodayGestures(index, false);
  const style = todayBackgrounds[index];
  return (
    <>
      <div
        data-ask-bar
        data-today-art={!!style || undefined}
        data-no-swipe
        {...events}
        style={style ? { backgroundImage: 'url(/today-bar/v2/' + style.id + '-still.webp?rev=3)' } : undefined}
      >
        {style && !open && !paused && <TodayMotion key={style.id} id={style.id} />}
        {children}
      </div>
      {picker}
    </>
  );
}

export function TodayCreateButton({ children, menuOpen, label, onCreate }: {
  children: ReactNode;
  menuOpen: boolean;
  label: string;
  onCreate: (button: HTMLButtonElement) => void;
}) {
  const index = useCreateBackground();
  const { events, picker, open } = useTodayGestures(index, true);
  const style = todayBackgrounds[index];
  return (
    <>
      <button
        type="button"
        data-story-tile
        data-kind="create"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={label}
        {...events}
        onClick={event => onCreate(event.currentTarget)}
      >
        <span data-create-key aria-hidden="true" data-today-art={!!style || undefined}
          style={style ? { backgroundImage: `url(/today-bar/v3/${style.id}-tile.webp)` } : undefined}>
          {style && !open && !menuOpen && <TodayMotion key={style.id} id={style.id} icon />}
          {children}
        </span>
        <span data-create-label>{label}</span>
      </button>
      {picker}
    </>
  );
}
