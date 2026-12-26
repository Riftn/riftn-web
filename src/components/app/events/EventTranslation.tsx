import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';
import { useTranslation as useI18n } from 'react-i18next';
import { Loader2, RotateCcw } from 'lucide-react';
import Languages from '@/components/ui/cut-icons/language';
import {
  isOwnLanguage,
  splitTranslatedTitleAndBody,
  useTranslation as useTextTranslation,
} from '@/components/app/TranslatableText';
import { cn } from '@/lib/utils';

/**
 * An event's title and description in the reader's language, the way posts do
 * it: one translate-text call for both (title, blank line, description), auto
 * when the reader has auto-translate on and the event is near the screen, and
 * a Show original / Translate control to flip between the two.
 */
export function useEventTranslation(title: string, description?: string | null, nearRef?: RefObject<Element>) {
  const body = description?.trim() ? description : undefined;
  const text = body ? `${title}\n\n${body}` : title;
  const translation = useTextTranslation(text, true, nearRef, true);
  let shownTitle = title;
  let shownDescription = body;
  if (translation.isTranslated && translation.translatedText) {
    const [translatedTitle, translatedBody] = splitTranslatedTitleAndBody(translation.translatedText, title, body);
    if (body) {
      // Separator lost: keep the original title, the description carries it all.
      shownTitle = translatedTitle ?? title;
      shownDescription = translatedBody ?? body;
    } else {
      shownTitle = translatedTitle ?? translation.translatedText;
    }
  }
  return { ...translation, title: shownTitle, description: shownDescription };
}

type EventTranslationState = ReturnType<typeof useEventTranslation>;

/**
 * "Show original" once translated; a translate button when the event is in
 * another language. `nested` renders it as a span for use inside a card that
 * is itself a button.
 */
export function EventTranslateControl({ translation, className, nested = false }: { translation: EventTranslationState; className?: string; nested?: boolean }) {
  const { t } = useI18n();
  const translated = translation.isTranslated;
  const lang = translation.textLang;
  if (!translated && (translation.isTooShort || !lang || isOwnLanguage(lang, translation.userLang))) return null;

  const act = () => (translated ? translation.handleShowOriginal() : translation.handleTranslate());
  const onClick = (event: MouseEvent) => { event.stopPropagation(); event.preventDefault(); if (!translation.isLoading) act(); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.stopPropagation();
    event.preventDefault();
    if (!translation.isLoading) act();
  };
  const label = translated ? t('common.showOriginal') : t('comments.translate');
  const content: ReactNode = translated ? (
    <><RotateCcw className="h-3 w-3" /><span>{t('common.showOriginal')}</span></>
  ) : translation.isLoading ? (
    <><Loader2 className="h-3 w-3 animate-spin" /><span>{t('common.translating')}</span></>
  ) : (
    <><Languages className="h-4 w-4" /><span>{t('comments.translate')}</span></>
  );
  const classes = cn(
    'inline-flex items-center gap-1 text-xs transition-colors',
    translated ? 'text-white hover:text-zinc-300' : 'text-zinc-500 hover:text-zinc-300',
    className,
  );

  if (nested) {
    return (
      <span role="button" tabIndex={0} aria-label={label} data-event-translate="" onClick={onClick} onKeyDown={onKeyDown} className={classes}>
        {content}
      </span>
    );
  }
  return (
    <button type="button" aria-label={label} data-event-translate="" onClick={onClick} disabled={translation.isLoading && !translated} className={classes}>
      {content}
    </button>
  );
}
