import { useEffect, useState } from 'react';
import { seasonal } from './season';

/** Whoever pays by the megabyte, or would rather have things stand still, gets the picture. */
const plain = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/**
 * The square in the evening, behind the door: a picture, and eight seconds of film that
 * end where they begin. The film starts on that same picture, so it comes in unnoticed.
 * Winter has its own, in the snow.
 */
export function Entrance({ film, up }: { film: boolean; up: boolean }) {
  const [ready, setReady] = useState(false), [on, setOn] = useState(false);
  // The page comes first. Once somebody is through the door the film stops, after it has faded.
  useEffect(() => { const timer = setTimeout(setReady, up ? 1000 : 250, !up && !plain()); return () => clearTimeout(timer); }, [up]);
  return <div className="square-show" data-up={up || undefined} aria-hidden="true">
    {film && ready && <video muted loop autoPlay playsInline disablePictureInPicture data-on={on || undefined} onPlaying={() => setOn(true)}>
      <source src={`/square/door-tall${seasonal('-snow')}.mp4`} type="video/mp4" media="(orientation: portrait)" />
      <source src={`/square/door-wide${seasonal('-snow')}.mp4`} type="video/mp4" />
    </video>}
  </div>;
}
