/**
 * Glass rails for long videos and tall photos on wide screens
 * (lib/wide-video-mode).
 *
 * Same shape as a tall video in the desktop feed: the picture on the left at
 * its real shape, and beside it, straight on the card with no box of its own,
 * the title and description, Translate, then the post's own
 * comments (or replay chat) with the full composer. The post header above and
 * the action bar below keep the rest.
 *
 * The caption here replaces the one under the card, so it carries what that
 * one has: the card's translation (auto or tapped), clickable links, tags and
 * mentions, "See more", link cards, and its own Translate button.
 */
import { DontTranslateLink } from '@/components/app/DontTranslateLink';
import { initialOf } from '@/lib/person-name';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import Languages from '@/components/ui/cut-icons/language';
import { TranslatableText, LANGUAGE_NAMES } from '@/components/app/TranslatableText';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getNFTCommentPage } from '@/lib/api/dehub/comments';
import type { VideoItem } from '@/types/feed.types';

import { formatCount } from '@/lib/format-count';

/** The card's own translation state, so the panel shows what the card shows. */
export interface RailTranslate {
  isTranslated: boolean;
  isLoading: boolean;
  error: string | null;
  onTranslate: () => void;
  onShowOriginal: () => void;
  sourceLang?: string | null;
  /** The language as far as it is known, for "Don't translate <language>". */
  textLang?: string | null;
}

function RailTranslateButton({ control }: { control: RailTranslate }) {
  const { t, i18n } = useTranslation();
  const lang = control.sourceLang && !['unknown', 'auto', 'und'].includes(control.sourceLang) ? LANGUAGE_NAMES[control.sourceLang] : undefined;
  const base = 'flex w-fit items-center gap-1.5 text-[12.5px] font-semibold transition-colors';
  if (control.isTranslated) {
    return (
      <div data-rail-translate="translated" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-white/55">
        {lang && <span>{t('wideVideo.translatedFrom', { lang, defaultValue: 'Translated from {{lang}}' })}</span>}
        <button type="button" onClick={(event) => { event.stopPropagation(); control.onShowOriginal(); }} className={`${base} text-white/80 hover:text-white`}>
          <RotateCcw className="h-3.5 w-3.5" />
          {t('common.showOriginal', 'Show original')}
        </button>
        <DontTranslateLink lang={control.textLang ?? control.sourceLang} readerLang={i18n.language} className="text-[12.5px] font-semibold" />
      </div>
    );
  }
  return (
    <button
      type="button"
      data-rail-translate="original"
      disabled={control.isLoading}
      onClick={(event) => { event.stopPropagation(); control.onTranslate(); }}
      className={`${base} ${control.error ? 'text-red-400' : 'text-white/60 hover:text-white'}`}
    >
      {control.isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-4 w-4" />}
      {control.isLoading
        ? t('common.translating', 'Translating...')
        : control.error
          ? control.error
          : lang
            ? t('wideVideo.translateFrom', { lang, defaultValue: 'Translate from {{lang}}' })
            : t('wideVideo.translate', 'Translate')}
    </button>
  );
}

export function WideVideoPanel({ video, onOpenComments, hideCaption, title: shownTitle, body, translate, discussion, discussionId }: {
  video: VideoItem;
  /** The post page: its comments sit below, so the panel previews them and this opens them. */
  onOpenComments?: () => void;
  /** Behind a content warning the caption stays closed, same as under the card. */
  hideCaption?: boolean;
  /** The title as the card shows it: translated once the card has translated it. */
  title?: string;
  /** The description as the card renders it (links, "See more", link cards). */
  body?: ReactNode;
  /** The card's translate state; leaves out the button when there is nothing to translate. */
  translate?: RailTranslate;
  /** The comments or replay chat, as the feed shows them beside a tall video. */
  discussion?: ReactNode;
  discussionId?: string;
}) {
  const { t } = useTranslation();
  const description = (video.description ?? '').trim();
  const title = shownTitle ?? video.title;
  const tokenId = video.id;
  const railRef = useRef<HTMLElement>(null);
  // The discussion joins once the card comes near the screen and stays, so a
  // half-written comment survives scrolling and a long feed stays light.
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = railRef.current;
    if (seen || !el) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const near = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
    }, { rootMargin: '600px 0px' });
    near.observe(el);
    return () => near.disconnect();
  }, [seen]);
  const preview = !discussion && !!onOpenComments;
  const count = Number(video.commentCount ?? 0) || 0;
  const { data } = useQuery({
    queryKey: ['wide-rail-comments', tokenId],
    queryFn: () => getNFTCommentPage(tokenId, 0, 4),
    enabled: preview && count > 0 && Number(tokenId) > 0,
    staleTime: 60_000,
  });
  const rows = (data?.items ?? []).filter((row) => !row.notFound && row.content && row.parentId == null).slice(0, 4);
  const hasCaption = !hideCaption && !!(title?.trim() || body || description);
  const showTranslate = hasCaption && !!translate;

  return (
    <aside
      ref={railRef}
      data-wide-rail
      data-watch-feed
      data-no-navigate
      // With comments up, link cards here shrink to their picture (see
      // media-controls.css) so the comments keep their room.
      data-rail-compact-links={!!discussion || count > 0 || undefined}
      // The panel takes the picture's height and never adds its own: size
      // containment keeps its content out of the row's height. The caption
      // scrolls, and the comments scroll above their pinned box.
      className="flex min-w-[256px] flex-1 basis-0 flex-col gap-3 overflow-hidden text-white [contain:size]"
    >
      {hasCaption && (
        <div className="flex max-h-[50%] shrink-0 flex-col gap-2.5">
          {/* A long caption scrolls inside the panel, so Translate and the
              comment box always stay in view. */}
          <div data-rail-caption className="min-h-0 space-y-1.5 overflow-y-auto [scrollbar-width:none]">
            {title?.trim() && <TranslatableText publicContent text={title} as="h3" hideControls auto={false} className="line-clamp-3 break-words text-[15px] font-semibold leading-snug" />}
            {body ?? (description && description !== video.title && (
              <p className="line-clamp-4 whitespace-pre-line break-words text-[13.5px] leading-relaxed text-white/80">{description}</p>
            ))}
          </div>
          {showTranslate && translate && <div className="shrink-0"><RailTranslateButton control={translate} /></div>}
        </div>
      )}

      {discussion ? (
        <div id={discussionId} data-watch-discussion className="min-h-0 flex-1" onClick={(event) => event.stopPropagation()}>
          {seen && discussion}
        </div>
      ) : preview && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
          <button
            type="button"
            onClick={(event) => { event.stopPropagation(); onOpenComments?.(); }}
            className="flex w-fit items-baseline gap-1.5 text-left text-[14px] font-semibold text-white"
          >
            {t('wideVideo.comments', 'Comments')}
            <span className="font-normal tabular-nums text-white/60">{formatCount(count)}</span>
          </button>
          {rows.map((row) => {
            const name = row.writor?.displayName || row.writor?.username || '';
            return (
              <div key={row.id} className="flex min-w-0 gap-2.5 text-[13.5px] leading-snug">
                <Avatar className="h-7 w-7 shrink-0">
                  {row.writor?.avatarUrl && <AvatarImage src={row.writor.avatarUrl} />}
                  <AvatarFallback className="bg-zinc-700 text-[10px] text-white">{initialOf(name)}</AvatarFallback>
                </Avatar>
                {/* Comments translate on their own, as in the comments section. */}
                <p className="line-clamp-3 min-w-0 break-words"><b className="mr-1 font-bold">{name}</b><TranslatableText publicContent text={row.content ?? ''} hideControls /></p>
              </div>
            );
          })}
          {count === 0 && <p className="text-[13px] text-white/60">{t('wideVideo.noComments', 'No comments yet')}</p>}
        </div>
      )}
    </aside>
  );
}
