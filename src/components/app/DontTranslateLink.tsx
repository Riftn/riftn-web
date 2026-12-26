import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { LANGUAGE_NAMES } from '@/hooks/use-user-language';
import { addReadLanguage, baseLanguage, getReadLanguages, MAX_READ_LANGUAGES, removeReadLanguage } from '@/lib/read-languages';
import { cn } from '@/lib/utils';

/** A language's name for the reader, or null when we have none to show. */
export function readableLanguageName(lang: string | null | undefined): string | null {
  if (!lang || ['auto', 'und', 'unknown'].includes(lang)) return null;
  return LANGUAGE_NAMES[baseLanguage(lang)] || LANGUAGE_NAMES[lang] || null;
}

/**
 * "Don't translate Greek", beside "Show original" on a translated post,
 * comment or chat line. Puts the language on "Languages I read", so every line
 * in it stays as written from now on (and the ones on screen go back now).
 */
export function DontTranslateLink({ lang, readerLang, className }: { lang: string | null | undefined; readerLang?: string; className?: string }) {
  const { t } = useTranslation();
  const name = readableLanguageName(lang);
  if (!lang || !name) return null;
  if (readerLang && baseLanguage(readerLang) === baseLanguage(lang)) return null;
  const onClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (getReadLanguages().length >= MAX_READ_LANGUAGES) {
      toast.error(t('readLanguages.full', 'You can pick up to 5 languages. Remove one in Settings > Language.'));
      return;
    }
    if (!addReadLanguage(lang)) return;
    toast.success(t('readLanguages.added', '{{name}} stays as written now. Change it in Settings > Language.', { name }), {
      action: { label: t('readLanguages.undo', 'Undo'), onClick: () => removeReadLanguage(lang) },
    });
  };
  return (
    <button
      type="button"
      data-no-navigate
      onClick={onClick}
      className={cn('text-xs text-white/60 hover:text-white transition-colors', className)}
    >
      {t('readLanguages.dontTranslate', "Don't translate {{name}}", { name })}
    </button>
  );
}
