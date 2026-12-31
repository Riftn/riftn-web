import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import X from '@/components/ui/cut-icons/close';
import { STORY_KINDS, STORY_MINUTES, STORY_TELLERS, writeStory, type StoryAsk } from '@/lib/api/dehub/short-story';
import { useComposerPage } from '../page/slots';

export const NEW_STORY: StoryAsk = { idea: '', kind: 'adventure', minutes: 3, teller: 'narrator' };

/**
 * Article > Short story: the idea, the kind, the length and who tells it. The
 * story comes back as the article's own title and text, to edit before posting.
 */
export function ShortStoryForm({ ask, onAsk, onStory, onClose }: {
  ask: StoryAsk;
  onAsk: (ask: StoryAsk) => void;
  onStory: (title: string, text: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const page = useComposerPage();
  const [writing, setWriting] = useState<[part: number, parts: number] | null>(null);

  const write = async () => {
    if (writing || ask.idea.trim().length < 3) return;
    setWriting([1, 1]);
    try {
      const story = await writeStory(ask, (part, parts) => setWriting([part, parts]));
      onStory(story.title, story.text);
      if (!story.whole) toast.error(t('shortStory.unfinished', { defaultValue: 'The story stopped early. Finish it yourself or write it again.' }));
    } catch (err) {
      toast.error((err as Error)?.message || t('shortStory.failed', { defaultValue: 'Could not write that story. Try other words.' }));
      setWriting(null);
    }
  };

  const kinds: Record<StoryAsk['kind'], string> = {
    adventure: t('books.genre_adventure', { defaultValue: 'Adventure' }),
    mystery: t('books.genre_mystery', { defaultValue: 'Mystery' }),
    scifi: t('creator.cinema.genre.3', { defaultValue: 'Science fiction' }),
    funny: t('liveStudio.bot.personalities.funny', { defaultValue: 'Funny' }),
    romance: t('books.genre_romance', { defaultValue: 'Romance' }),
    bedtime: t('shortStory.bedtime', { defaultValue: 'Bedtime' }),
  };
  const tellers: Record<StoryAsk['teller'], string> = {
    character: t('shortStory.character', { defaultValue: 'Someone in the story' }),
    narrator: t('shortStory.narrator', { defaultValue: 'A narrator' }),
  };

  const row = <V extends string | number>(label: string, values: readonly V[], value: V, name: (v: V) => string, pick: (v: V) => void) => (
    <div role="radiogroup" aria-label={label}>
      <p className="story-ask-label">{label}</p>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => (
          <button key={v} type="button" role="radio" aria-checked={v === value} aria-pressed={v === value} disabled={!!writing}
            onClick={() => pick(v)} className={page ? 'cp-btn cp-small' : 'article-chip min-h-9'}>
            {name(v)}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div data-short-story className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <label htmlFor="story-idea" className="article-ink text-[22px] font-bold leading-7">{t('shortStory.about', { defaultValue: 'What is your story about?' })}</label>
        <button type="button" onClick={onClose} disabled={!!writing} aria-label={t('common.close', { defaultValue: 'Close' })} className="article-tool -mr-1 shrink-0 disabled:opacity-40"><X /></button>
      </div>
      <textarea
        id="story-idea"
        autoFocus
        value={ask.idea}
        rows={3}
        maxLength={500}
        readOnly={!!writing}
        onChange={(e) => onAsk({ ...ask, idea: e.target.value })}
        className="story-ask-idea"
      />
      {row(t('shortStory.kind', { defaultValue: 'Kind' }), STORY_KINDS, ask.kind, (v) => kinds[v], (kind) => onAsk({ ...ask, kind }))}
      {row(t('shortStory.length', { defaultValue: 'Length' }), STORY_MINUTES, ask.minutes, (v) => t('articles.minRead', { count: v, defaultValue: '{{count}} min read' }), (minutes) => onAsk({ ...ask, minutes }))}
      {row(t('shortStory.toldBy', { defaultValue: 'Told by' }), STORY_TELLERS, ask.teller, (v) => tellers[v], (teller) => onAsk({ ...ask, teller }))}
      <button type="button" onClick={() => void write()} disabled={!!writing || ask.idea.trim().length < 3}
        className={page ? 'cp-btn' : 'article-cta min-h-11 w-full'} data-solid="">
        {writing && <Loader2 className="h-4 w-4 animate-spin" />}
        {!writing
          ? t('shortStory.write', { defaultValue: 'Write my story' })
          : writing[1] > 1
            ? t('shortStory.writingPart', { part: writing[0], total: writing[1], defaultValue: 'Writing {{part}} of {{total}}' })
            : t('shortStory.writing', { defaultValue: 'Writing' })}
      </button>
    </div>
  );
}
