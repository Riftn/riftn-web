/**
 * AudioNowPlaying
 * ===============
 * The corner player opened up: the song, its controls and the songs that play
 * after it. Opens from a tap on the corner player on any page, over that page:
 * a drawer on phones, a dialog on wider screens. The corner player's engine
 * keeps the song, so opening and closing this never interrupts it.
 *
 * @module components/app/audio/AudioNowPlaying
 */

import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { AudioLines, Loader2, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import Pause from '@/components/ui/cut-icons/pause';
import Play from '@/components/ui/cut-icons/play';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { Skeleton } from '@/components/ui/skeleton';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { StaticWaveform } from '@/components/app/audio/StaticWaveform';
import { useIsMobile } from '@/hooks/use-mobile';
import { useUpNext } from '@/hooks/use-up-next';
import { cn } from '@/lib/utils';
import {
  playAudioQueueAt,
  seekAudioPost,
  skipAudioQueue,
  toggleAudioPost,
  toggleAudioQueueShuffle,
  useAudioPostPlayback,
  type AudioPostTrack,
} from '@/lib/audio-post-playback';

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
};

function Art({ url, className }: { url?: string | null; className: string }) {
  const cover = url && !url.split('?')[0].endsWith('/placeholder.svg') ? url : null;
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden bg-white/10', className)}>
      {cover ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : <AudioLines className="h-2/5 w-2/5 text-white/60" />}
    </span>
  );
}

const UpNextRow = memo(function UpNextRow({ track, pos }: { track: AudioPostTrack; pos: number }) {
  return (
    <button
      type="button"
      data-up-next-song
      onClick={() => playAudioQueueAt(pos)}
      className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left [@media(hover:hover)]:hover:bg-white/10"
    >
      <Art url={track.artworkUrl} className="h-11 w-11 rounded-lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-white">{track.title}</span>
        <span className="block truncate text-xs text-white/60">{track.artist}</span>
      </span>
    </button>
  );
});

/** Apart from the player above it, which redraws with every tick of the song. */
const UpNextList = memo(function UpNextList({ tracks, queuePos, isLoading, isError, onRetry }: {
  tracks: AudioPostTrack[];
  queuePos: number;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const next = tracks.slice(queuePos + 1);
  if (!next.length && !isLoading && !isError) return null;
  return (
    <section aria-label={t('stories.upNext', { defaultValue: 'Up next' })} className="flex min-h-0 flex-1 flex-col">
      <h3 className="px-5 pb-1 text-sm font-semibold text-white">{t('stories.upNext', { defaultValue: 'Up next' })}</h3>
      <div data-drawer-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[calc(12px+env(safe-area-inset-bottom))] [touch-action:pan-y]">
        {next.map((track, index) => <UpNextRow key={track.tokenId} track={track} pos={queuePos + 1 + index} />)}
        {!next.length && isLoading && Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 px-2 py-2">
            <Skeleton className="h-11 w-11 rounded-lg" />
            <div className="flex-1 space-y-2"><Skeleton className="h-3 w-3/5" /><Skeleton className="h-3 w-2/5" /></div>
          </div>
        ))}
        {!next.length && !isLoading && isError && (
          <div className="grid place-items-center py-6">
            <KitButton variant="quiet" onClick={onRetry}>{t('copy.d8b8392e2c54', { defaultValue: 'Try again' })}</KitButton>
          </div>
        )}
      </div>
    </section>
  );
});

function PlayerBody({ open }: { open: boolean }) {
  const { t } = useTranslation();
  const { tokenId, track, isPlaying, isLoading, progress, currentTime, duration, tracks, queuePos, shuffle } = useAudioPostPlayback();
  const upNext = useUpNext(open);
  if (!tokenId || !track) return null;
  const inPlaylist = tracks.length > 1;
  const key = 'grid h-11 w-11 place-items-center rounded-xl text-white [@media(hover:hover)]:hover:bg-white/10 disabled:opacity-40';

  return (
    <div data-audio-now-playing className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="px-5">
        <div className="flex items-center gap-4 pr-8">
          <Art url={track.artworkUrl} className="h-20 w-20 rounded-2xl" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-base font-semibold leading-snug text-white">{track.title}</p>
            <p className="mt-0.5 truncate text-sm text-white/60">{track.artist}</p>
          </div>
        </div>
        <div data-vaul-no-drag className="mt-4 h-10">
          <StaticWaveform seed={tokenId} className="h-full w-full" animated={isPlaying} volumeLevel={1} color="rgba(255,255,255,0.95)" progress={progress} onSeek={seekAudioPost} />
        </div>
        <div className="mt-1 flex justify-between text-xs tabular-nums text-white/60">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
        <div className="mt-2 flex items-center justify-center gap-3">
          <span className="w-11" aria-hidden />
          <button type="button" onClick={() => skipAudioQueue(-1)} disabled={!inPlaylist} aria-label={t('common.previous', { defaultValue: 'Previous' })} className={key}>
            <SkipBack className="h-5 w-5" fill="currentColor" />
          </button>
          <button type="button" onClick={toggleAudioPost} aria-label={isPlaying ? t('audioPost.pause') : t('audioPost.play')} className={cn(key, 'h-14 w-14 rounded-2xl bg-white/15 [@media(hover:hover)]:hover:bg-white/20')}>
            {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : isPlaying ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
          </button>
          <button type="button" onClick={() => skipAudioQueue(1)} disabled={queuePos + 1 >= tracks.length} aria-label={t('common.next', { defaultValue: 'Next' })} className={key}>
            <SkipForward className="h-5 w-5" fill="currentColor" />
          </button>
          <button type="button" onClick={toggleAudioQueueShuffle} disabled={!inPlaylist} aria-pressed={shuffle} aria-label={t('audioPost.shuffle', { defaultValue: 'Shuffle' })} className={cn(key, shuffle && 'bg-white/15')}>
            <Shuffle className="h-4 w-4" />
          </button>
        </div>
      </div>
      <UpNextList tracks={tracks} queuePos={queuePos} isLoading={upNext.isLoading} isError={upNext.isError} onRetry={upNext.retry} />
    </div>
  );
}

export function AudioNowPlaying({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const title = t('stages.nowPlaying', { defaultValue: 'Now playing' });
  const about = t('audioPost.cornerPlayer');

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} animatedExit>
        <DrawerContent glass hideHandle={false} className="h-[80dvh]">
          <DrawerTitle className="px-5 pb-4 pt-1 text-sm font-semibold text-white">{title}</DrawerTitle>
          <DrawerDescription className="sr-only">{about}</DrawerDescription>
          <PlayerBody open={open} />
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(640px,85vh)] flex-col gap-4 overflow-hidden p-0 pt-5 sm:max-w-md">
        <DialogTitle className="px-5 text-sm font-semibold text-white">{title}</DialogTitle>
        <DialogDescription className="sr-only">{about}</DialogDescription>
        <PlayerBody open={open} />
      </DialogContent>
    </Dialog>
  );
}
