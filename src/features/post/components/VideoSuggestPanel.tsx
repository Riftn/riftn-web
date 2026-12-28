import { useTranslation } from 'react-i18next';
import Check from '@/components/ui/cut-icons/check';
import Refresh from '@/components/ui/cut-icons/refresh';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { cn } from '@/lib/utils';
import type { VideoSuggestions } from '../hooks/useVideoSuggestions';
import { hasHashtag } from '../hooks/useVideoSuggestions';

export interface VideoSuggestProps {
  loading: boolean;
  result: VideoSuggestions | null;
  onSuggest: () => void;
  /** The post's title and description now, to show what is already in. */
  title: string;
  text: string;
  onUseTitle: (title: string) => void;
  onUseDescription: (description: string) => void;
  onToggleHashtag: (tag: string) => void;
  onAddAllHashtags: (tags: string[]) => void;
}

const row = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-white transition-colors [@media(hover:hover)]:hover:bg-white/10';

/** AI menu > Suggest title & tags: tap a suggestion to put it in the post. */
export function VideoSuggestPanel({ loading, result, onSuggest, title, text, onUseTitle, onUseDescription, onToggleHashtag, onAddAllHashtags }: VideoSuggestProps) {
  const { t } = useTranslation();

  if (loading || !result) {
    return (
      <div data-video-suggest className="flex flex-col gap-3 px-3 py-3" aria-busy="true">
        <p className="px-1 text-sm text-white/70">{t('post.suggest.working', { defaultValue: 'Watching your video…' })}</p>
        {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-white/10" />)}
        <div className="h-16 animate-pulse rounded-lg bg-white/10" />
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-[30px] w-20 animate-pulse rounded-lg bg-white/10" />)}
        </div>
      </div>
    );
  }

  const description = result.description.trim();
  const descriptionIn = !!description && text.includes(description);
  const allTagsIn = result.hashtags.every((h) => hasHashtag(text, h));

  return (
    <div data-video-suggest className="flex flex-col gap-4 px-3 py-3">
      {result.titles.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="px-3 text-xs font-medium text-white/70">{t('post.suggest.titles', { defaultValue: 'Titles' })}</h3>
          {result.titles.map((s) => {
            const used = title.trim() === s;
            return (
              <button key={s} type="button" aria-pressed={used} onClick={() => onUseTitle(s)} className={row}>
                <span className="min-w-0 flex-1 break-words">{s}</span>
                {used
                  ? <Check className="h-4 w-4 shrink-0 text-white" />
                  : <span className="shrink-0 text-xs font-semibold text-white/70">{t('post.suggest.use', { defaultValue: 'Use' })}</span>}
              </button>
            );
          })}
        </section>
      )}

      {description && (
        <section className="flex flex-col gap-1">
          <h3 className="px-3 text-xs font-medium text-white/70">{t('post.suggest.description', { defaultValue: 'Description' })}</h3>
          <button type="button" aria-pressed={descriptionIn} disabled={descriptionIn} onClick={() => onUseDescription(description)} className={cn(row, 'items-start disabled:opacity-100')}>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-snug text-white/90">{description}</span>
            {descriptionIn
              ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-white" />
              : <span className="mt-0.5 shrink-0 text-xs font-semibold text-white/70">{t('post.suggest.use', { defaultValue: 'Use' })}</span>}
          </button>
        </section>
      )}

      {result.hashtags.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="px-3 text-xs font-medium text-white/70">{t('post.suggest.hashtags', { defaultValue: 'Hashtags' })}</h3>
          <div className="flex flex-wrap gap-2 px-3">
            {result.hashtags.map((h) => {
              const on = hasHashtag(text, h);
              return (
                <button key={h} type="button" data-kit-chip data-size="sm" data-active={on ? 'true' : 'false'} aria-pressed={on} onClick={() => onToggleHashtag(h)}>
                  #{h}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="flex gap-2 px-3 pt-1">
        {result.hashtags.length > 0 && (
          <KitButton variant="primary" className="flex-1" disabled={allTagsIn} onClick={() => onAddAllHashtags(result.hashtags)}>
            {t('post.suggest.addAllTags', { defaultValue: 'Add all hashtags' })}
          </KitButton>
        )}
        <KitButton variant="quiet" className={result.hashtags.length ? undefined : 'flex-1'} onClick={onSuggest}>
          <Refresh className="h-4 w-4" />
          {t('post.suggest.again', { defaultValue: 'Try again' })}
        </KitButton>
      </div>
    </div>
  );
}
