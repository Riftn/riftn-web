import { useEffect, useRef, useState } from 'react';
import { scene } from './season';

/**
 * The square in the evening, behind the door: a picture, and eight seconds of film that
 * end where they begin. The film starts on that same picture, so it comes in unnoticed.
 * The camera stands still, so it is calm enough for whoever asked for less motion.
 * Going in, the picture comes towards you until the square itself is there.
 */
export function Entrance({ film, going, up }: { film: boolean; going: boolean; up: boolean }) {
  const [ready, setReady] = useState(false), [on, setOn] = useState(false), show = useRef<HTMLDivElement>(null);
  // The page comes first. Once somebody is through the door the film stops, after it has faded.
  useEffect(() => { const timer = setTimeout(setReady, up ? 1000 : 250, !up); return () => clearTimeout(timer); }, [up]);
  useEffect(() => { if (!film || !ready) setOn(false); }, [film, ready]);
  // It leans a little with the mouse.
  useEffect(() => {
    if (going || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
    const lean = ({ clientX, clientY }: PointerEvent) => { show.current?.style.setProperty('--lean', `${(0.5 - clientX / innerWidth) * 18}px,${(0.5 - clientY / innerHeight) * 10}px`); };
    addEventListener('pointermove', lean, { passive: true }); return () => removeEventListener('pointermove', lean);
  }, [going]);
  return <div className="square-show" ref={show} data-going={going || undefined} data-up={up || undefined} aria-hidden="true">
    {film && ready && <video muted loop autoPlay playsInline disablePictureInPicture data-on={on || undefined} onPlaying={() => setOn(true)}>
      <source src={`/square/door-tall${scene}.mp4`} type="video/mp4" media="(orientation: portrait)" />
      <source src={`/square/door-wide${scene}.mp4`} type="video/mp4" />
    </video>}
  </div>;
}
