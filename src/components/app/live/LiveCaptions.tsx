import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import Captions from '@/components/ui/cut-icons/captions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MediaControlIcon } from '@/components/app/video/MediaControlIcon';
import { CAPTION_LANGUAGES, setCaptionLanguage, setShowCaptions, useCaptionLanguage, useShowCaptions } from '@/lib/stage-captions';
import { useLiveCaptionLine, useLiveCaptionsOffered } from '@/lib/live/live-captions';

/** What is being said, over the picture, in the viewer's language. Tapping the words picks another. */
export function LiveCaptionsLayer({ streamId, behind, fullscreen, className }: {
  streamId: string;
  behind: () => number;
  /** A menu cannot draw over a fullscreen player. */
  fullscreen?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const show = useShowCaptions('live');
  const language = useCaptionLanguage();
  const line = useLiveCaptionLine(streamId, show, language, behind);
  if (!show || !line) return null;
  const words = (
    <span
      dir="auto"
      className="line-clamp-3 rounded-lg bg-black/75 px-3 py-1.5 text-center text-[17px] font-semibold leading-snug text-white"
    >
      {line.text}
    </span>
  );
  return (
    <div
      data-no-navigate
      data-keep-dark
      aria-live="polite"
      onClick={(e) => e.stopPropagation()}
      className={cn('pointer-events-none absolute inset-x-0 flex justify-center px-5', className)}
    >
      {fullscreen ? words : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={t('stages.language')} className="pointer-events-auto max-w-[36rem]">{words}</button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="z-[70] max-h-[50vh] w-52 overflow-y-auto">
            {[{ code: null, name: t('stages.asSpoken') }, ...CAPTION_LANGUAGES].map((option) => (
              <DropdownMenuItem key={option.code ?? 'source'} onSelect={() => setCaptionLanguage(option.code)}>
                <Check className={cn('mr-2 h-4 w-4 shrink-0', option.code === language ? 'opacity-100' : 'opacity-0')} />
                {option.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

/** On and off. Drawn only for a live that can be subtitled. `className` draws it as one of the phone viewer's pills. */
export function LiveCaptionsButton({ streamId, className }: { streamId: string | undefined; className?: string }) {
  const { t } = useTranslation();
  const show = useShowCaptions('live');
  const offered = useLiveCaptionsOffered(streamId);
  if (!offered) return null;
  return (
    <button
      type="button"
      data-live-captions
      aria-pressed={show}
      aria-label={t('stages.subtitles')}
      title={t('stages.subtitles')}
      onClick={(e) => { e.stopPropagation(); setShowCaptions(!show, 'live'); }}
      {...(className ? {} : { 'data-video-bare': true })}
      // The pill is 28px tall; the finger gets more.
      className={className ? cn(className, 'relative pointer-events-auto before:absolute before:-inset-y-2 before:inset-x-0') : 'flex h-8 w-8 shrink-0 items-center justify-center text-white'}
    >
      {className
        ? <Captions className={cn('h-4 w-4', show ? 'text-white' : 'text-white/60')} />
        : <MediaControlIcon captions plain active={show} />}
    </button>
  );
}
