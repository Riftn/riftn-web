import { lazy, useCallback, Suspense, useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { stepTodayBackground, todayBackgrounds, useTodayBackground } from '@/lib/today-bar';

const TodayBarPicker = lazy(() => import('./TodayBarPicker'));
// Show the poster immediately. Skip intermediate downloads during a run of swipes.
function TodayMotion({ id }: { id: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 180);
    return () => window.clearTimeout(timer);
  }, []);
  return ready ? (
    <img data-today-motion alt="" aria-hidden draggable={false}
      src={'/today-bar/v2/' + id + '.webp?rev=3'} fetchPriority="low" onError={e => { e.currentTarget.hidden = true; }} />
  ) : null;
}

const holdMs = 480;
const slop = 10;

export function TodayBar({ children, paused }: { children: ReactNode; paused: boolean }) {
  const index = useTodayBackground();
  const hasArtwork = index >= 0;
  const bar = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [animate, setAnimate] = useState(false);
  const gesture = useRef<{ id: number; x: number; y: number; timer: number; held: boolean } | null>(null);
  const suppressTap = useRef(false);

  useEffect(() => {
    const element = bar.current;
    if (!hasArtwork || !element || typeof IntersectionObserver === 'undefined' || !window.matchMedia) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const update = () => setAnimate(visible && !document.hidden && !reduced.matches);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', update);
    reduced.addEventListener('change', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
      reduced.removeEventListener('change', update);
    };
  }, [hasArtwork]);

  const cancel = useCallback(() => {
    if (gesture.current) window.clearTimeout(gesture.current.timer);
    gesture.current = null;
  }, []);
  useEffect(() => {
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [cancel]);

  function begin(event: PointerEvent<HTMLDivElement>) {
    cancel();
    suppressTap.current = !event.isPrimary;
    if (!event.isPrimary || event.button !== 0) return;
    // Keep the originating button as the tap target, including a drag off its edge.
    const target = (event.target as Element).closest('button') ?? event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const timer = window.setTimeout(() => {
      if (!gesture.current) return;
      gesture.current.held = true;
      suppressTap.current = true;
      setOpen(true);
    }, holdMs);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false, timer };
  }

  function track(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId || active.held) return;
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < slop) return;
    window.clearTimeout(active.timer);
    suppressTap.current = true;
    if (Math.abs(dy) >= Math.abs(dx)) cancel();
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    cancel();
    const dx = event.clientX - active.x;
    const dy = event.clientY - active.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= slop) suppressTap.current = true;
    if (!active.held && Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepTodayBackground(dx < 0 ? 1 : -1);
    }
  }

  const style = todayBackgrounds[index];
  return (
    <>
      <div
        ref={bar}
        data-ask-bar
        data-today-art={hasArtwork || undefined}
        data-no-swipe
        onPointerDown={begin}
        onPointerMove={track}
        onPointerUp={finish}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onClickCapture={event => {
          if (!suppressTap.current || event.detail === 0) return;
          event.stopPropagation();
          event.preventDefault();
          suppressTap.current = false;
        }}
        onContextMenu={event => {
          event.preventDefault();
          event.stopPropagation();
          if (suppressTap.current && !gesture.current?.held) return;
          cancel();
          suppressTap.current = true;
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault();
            setOpen(true);
          } else if (hasArtwork && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            event.preventDefault();
            stepTodayBackground(event.key === 'ArrowRight' ? 1 : -1);
          }
        }}
        style={style ? { backgroundImage: 'url(/today-bar/v2/' + style.id + '-still.webp?rev=3)' } : undefined}
      >
        {style && animate && !open && !paused && <TodayMotion key={style.id} id={style.id} />}
        {children}
      </div>
      {open && <Suspense fallback={null}><TodayBarPicker index={index} onClose={() => setOpen(false)} /></Suspense>}
    </>
  );
}
