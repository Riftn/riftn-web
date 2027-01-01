import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useVideoTranscript } from '@/hooks/use-video-transcript';
import { formatTimestamp } from '@/lib/transcript-format';
import { storyboardOffset, type Storyboard } from '@/lib/storyboard';
import { watchChapters } from '@/lib/watch-chapters';
import { seekPostVideo } from '@/lib/video-comment-time';
import type { VideoItem } from '@/types/feed.types';
import { useVideoSecond } from './VideoMoments';

function tile(sheet: Storyboard, seconds: number) {
  const { x, y } = storyboardOffset(sheet, seconds);
  const rows = Math.ceil(sheet.spriteCount / sheet.columns);
  const left = x / sheet.spriteWidth / Math.max(1, sheet.columns - 1);
  const top = y / sheet.spriteHeight / Math.max(1, rows - 1);
  return {
    backgroundImage: `url("${sheet.url}")`,
    backgroundSize: `${sheet.columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${left * 100}% ${top * 100}%`,
  };
}

export default function WatchChapters({ video, player, auto = true }: { video: VideoItem; player: HTMLVideoElement; auto?: boolean }) {
  const { t } = useTranslation();
  const { transcript } = useVideoTranscript(Number(video.id));
  const duration = player.duration;
  const chapters = useMemo(() => watchChapters(
    video.description ?? '', auto && transcript?.status === 'ready' ? transcript.chapters : [], duration,
  ), [video.description, transcript, duration, auto]);
  const second = useVideoSecond(player);
  if (!chapters.length) return null;
  return (
    <section data-watch-chapters className="mt-5">
      <h2 className="mb-2 text-sm font-semibold">{t('copy.7adf0298ab5e', { defaultValue: ' Chapters' }).trim()}</h2>
      <div className="-mx-1 flex items-start gap-3 overflow-x-auto scrollbar-hide snap-x scroll-px-1 p-1">
        {chapters.map(({ start, title }, i) => (
          <button
            key={start}
            type="button"
            aria-current={second >= start && second < (chapters[i + 1]?.start ?? duration) ? 'true' : undefined}
            onClick={() => seekPostVideo(player, start)}
            className="group w-[calc((100%-1.5rem)/3)] max-w-64 min-w-36 shrink-0 snap-start text-start"
          >
            <span
              className={`flex items-end rounded-xl bg-white/5 p-2 group-hover:ring-1 group-aria-[current=true]:ring-2 ring-current ring-offset-2 ring-offset-transparent ${video.storyboard ? 'aspect-video' : ''}`}
              style={video.storyboard ? tile(video.storyboard, start) : undefined}
            >
              <bdi data-on-media className="rounded bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums">{formatTimestamp(start)}</bdi>
            </span>
            <span className="mt-1.5 line-clamp-2 break-words text-sm font-medium">{title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
