import { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatTimestamp } from '@/lib/transcript-format';

export interface PostPlayback {
  id: string;
  wide: boolean;
  openOptions: () => void;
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

export function CommentClock({ player, insert }: { player: HTMLVideoElement; insert: (time: string) => void }) {
  const { t } = useTranslation();
  const time = formatTimestamp(useVideoSecond(player));
  return (
    <button
      type="button"
      data-comment-clock
      className="shrink-0 rounded-md px-1.5 py-1 text-xs font-semibold tabular-nums text-white bg-white/10 hover:bg-white/20"
      aria-label={`${t('copy.9fd728c66c9a', { defaultValue: 'Add' })} ${time}`}
      title={`${t('copy.9fd728c66c9a', { defaultValue: 'Add' })} ${time}`}
      onMouseDown={event => event.preventDefault()}
      onClick={() => insert(formatTimestamp(player.currentTime))}
    >
      <bdi>{time}</bdi>
    </button>
  );
}
