import { createContext, useContext, useEffect, useState } from 'react';

export interface PostPlayback {
  id: string;
  wide: boolean;
  player: HTMLVideoElement | null;
}

export const VideoMoments = createContext<PostPlayback | null>(null);

export function useCommentPlayer(tokenId: string) {
  const current = useContext(VideoMoments);
  return current?.id === tokenId ? current.player : null;
}

// Only the time chip and the chapter strip follow playback. The list, draft
// and post keep their own render cadence.
export function useVideoSecond(player: HTMLVideoElement) {
  const [time, setTime] = useState(() => Math.floor(player.currentTime));
  useEffect(() => {
    const update = () => setTime(Math.floor(player.currentTime));
    update();
    player.addEventListener('timeupdate', update);
    return () => player.removeEventListener('timeupdate', update);
  }, [player]);
  return time;
}
