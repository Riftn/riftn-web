import { useEffect, useState } from 'react';
import './photo-bars.css';

export function PhotoBars({ playing, progress, rail = false }: { playing: boolean; progress: number; rail?: boolean }) {
  const fraction = Math.max(0, Math.min(1, progress));
  return (
    <span aria-hidden="true" className="photo-bars" data-active={playing} data-rail={rail}>
      {rail ? <i style={{ transform: `scaleX(${fraction})` }} /> : (
        <svg width="44" height="44" viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="21" fill="none" stroke="#ffb28e" strokeWidth="2"
            pathLength="1" strokeDasharray={`${fraction} 1`} transform="rotate(-90 22 22)" />
        </svg>
      )}
      {[8, 16, 22, 12, 17].map((height, index) => (
        <b key={height} style={{ height, animationDelay: `-${index * 173}ms` }} />
      ))}
      <em />
    </span>
  );
}

export function RailBars({ player, enabled }: { player: () => HTMLMediaElement | null; enabled: boolean }) {
  const [state, setState] = useState({ playing: false, progress: 0 });
  useEffect(() => {
    const media = player();
    if (!media) return;
    const update = () => setState({
      playing: !media.paused && media.readyState >= 3 && !media.ended,
      progress: media.duration > 0 ? media.currentTime / media.duration : 0,
    });
    const events = ['playing', 'pause', 'waiting', 'timeupdate', 'emptied', 'ended'];
    update();
    events.forEach(event => media.addEventListener(event, update));
    return () => events.forEach(event => media.removeEventListener(event, update));
  }, [player]);
  return <PhotoBars rail playing={enabled && state.playing} progress={state.progress} />;
}
