import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import Mute from '@/components/ui/cut-icons/mute';
import Volume from '@/components/ui/cut-icons/volume';
import type { MediaFile } from '../types';

/** The speaker in the corner of an attached video: one tap posts it with no sound. */
export function VideoSoundButton({ media, onToggle }: { media: Pick<MediaFile, 'soundOriginal' | 'soundPending'>; onToggle: () => void }) {
  const { t } = useTranslation();
  const off = !!(media.soundOriginal || media.soundPending);
  return (
    <div data-keep-dark data-on-media className="pointer-events-none absolute right-0 top-0 z-10 flex items-center">
      {off ? (
        <span role="status" style={{ background: 'rgba(0,0,0,0.6)' }} className="-mr-1.5 whitespace-nowrap rounded-[8px] px-2 py-1 text-[11px] font-semibold text-white motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-right-1 motion-safe:duration-200">
          {t('post.media.soundOff', { defaultValue: 'Sound off' })}
        </span>
      ) : null}
      <button
        type="button"
        data-media-icon
        data-video-sound={off ? 'off' : 'on'}
        aria-pressed={off}
        aria-busy={media.soundPending || undefined}
        disabled={media.soundPending}
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        aria-label={off ? t('post.media.soundBack', { defaultValue: 'Bring the sound back' }) : t('post.media.soundRemove', { defaultValue: 'Post without sound' })}
        title={off ? t('post.media.soundBack', { defaultValue: 'Bring the sound back' }) : t('post.media.soundRemove', { defaultValue: 'Post without sound' })}
        className="pointer-events-auto flex h-11 w-11 items-center justify-center text-white transition-transform active:scale-[0.97] [filter:drop-shadow(0_1px_2px_rgba(0,0,0,.8))]"
      >
        {media.soundPending ? <Loader2 className="h-5 w-5 animate-spin" /> : off ? <Mute className="h-[22px] w-[22px]" /> : <Volume className="h-[22px] w-[22px]" />}
      </button>
    </div>
  );
}
