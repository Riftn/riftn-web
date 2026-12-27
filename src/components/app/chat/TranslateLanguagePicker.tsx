/**
 * "Translate to…": pick any language for one chat line.
 *
 * The same picker sits inside the right-click menu on a computer (the menu
 * turns into it, like the emoji panel) and in a sheet on a phone. Search on
 * top, your likely languages as big tiles, then every language, each named
 * in your language with its own name under it.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Search, X } from 'lucide-react';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { searchTargets, suggestedTargets, targetLanguages, type TargetLanguage } from '@/lib/translate-targets';
import { baseLanguage } from '@/lib/read-languages';
import '@/styles/chat-hold.css';

interface PickerProps {
  /** The language you read Riftn in: named first and marked "Your language". */
  readerLang: string;
  /** The language the line is showing in now, ticked. */
  current?: string | null;
  /** More suggestions (the composer's Translate language). */
  extra?: Array<string | null | undefined>;
  onPick: (code: string) => void;
  /** In the computer menu: a shorter list that scrolls inside the card. */
  inMenu?: boolean;
  autoFocus?: boolean;
}

function Badge({ lang }: { lang: TargetLanguage }) {
  return (
    <span data-translate-badge aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-[11px] font-bold tracking-wide">
      {lang.mark}
    </span>
  );
}

export function TranslateLanguagePicker({ readerLang, current, extra, onPick, inMenu = false, autoFocus = false }: PickerProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const all = useMemo(() => targetLanguages(readerLang), [readerLang]);
  const byCode = useMemo(() => new Map(all.map((l) => [l.code, l])), [all]);
  const suggested = useMemo(
    () => suggestedTargets(readerLang, extra).map((c) => byCode.get(c)).filter((l): l is TargetLanguage => !!l),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readerLang, byCode, (extra ?? []).join(',')],
  );
  const results = useMemo(() => searchTargets(all, query), [all, query]);
  const mine = baseLanguage(readerLang);
  const isCurrent = (code: string) => !!current && current === code;

  useEffect(() => {
    // Phones: no keyboard on open, it would cover the list. Computers: type straight away.
    if (autoFocus) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocus]);

  return (
    <div data-translate-picker className="flex min-h-0 flex-col">
      <label data-translate-search className={`mx-1 flex shrink-0 items-center gap-2 rounded-[10px] px-3 ${inMenu ? 'h-9' : 'h-11'}`}>
        <Search className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) { e.preventDefault(); onPick(results[0].code); }
          }}
          placeholder={t('dmTranslateTo.search', { defaultValue: 'Search languages' })}
          aria-label={t('dmTranslateTo.search', { defaultValue: 'Search languages' })}
          className={`min-w-0 flex-1 bg-transparent outline-none ${inMenu ? 'text-[14px]' : 'text-[16px]'}`}
          data-translate-input
          enterKeyHint="go"
          autoComplete="off"
          spellCheck={false}
        />
        {query && (
          <button type="button" onClick={() => { setQuery(''); inputRef.current?.focus(); }} aria-label={t('common.clear', { defaultValue: 'Clear' })} className="grid h-6 w-6 place-items-center rounded-full opacity-60 hover:opacity-100">
            <X data-item-x className="h-3.5 w-3.5" />
          </button>
        )}
      </label>

      <div className={`mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1 ${inMenu ? 'max-h-[340px]' : ''}`} data-translate-scroll>
        {!query.trim() && (
          <>
            <p data-translate-label className="px-2 pb-1.5 pt-1 text-[12px] font-semibold">{t('dmTranslateTo.suggested', { defaultValue: 'Suggested' })}</p>
            <div className="grid grid-cols-2 gap-1.5" role="list">
              {suggested.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  role="listitem"
                  onClick={() => onPick(lang.code)}
                  data-translate-tile={isCurrent(lang.code) ? 'on' : ''}
                  className="flex min-w-0 items-center gap-2.5 rounded-[10px] p-2 text-left transition-transform active:scale-[0.97]"
                >
                  <Badge lang={lang} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold leading-tight">{lang.name}</span>
                    <span data-translate-muted className="block truncate text-[12px] leading-tight">
                      {baseLanguage(lang.code) === mine && lang.code === readerLang
                        ? t('dmTranslateTo.yours', { defaultValue: 'Your language' })
                        : lang.nativeName}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p data-translate-label className="px-2 pb-1 pt-3 text-[12px] font-semibold">{t('dmTranslateTo.all', { defaultValue: 'All languages' })}</p>
          </>
        )}
        <div role="listbox" aria-label={t('dmTranslateTo.all', { defaultValue: 'All languages' })}>
          {results.map((lang) => (
            <button
              key={lang.code}
              type="button"
              role="option"
              aria-selected={isCurrent(lang.code)}
              onClick={() => onPick(lang.code)}
              data-translate-row
              className="flex w-full min-w-0 items-center gap-3 rounded-[10px] px-2 py-1.5 text-left"
            >
              <Badge lang={lang} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium leading-tight">{lang.name}</span>
                {lang.nativeName !== lang.name && (
                  <span data-translate-muted dir="auto" className="block truncate text-[12px] leading-tight">{lang.nativeName}</span>
                )}
              </span>
              {isCurrent(lang.code) && <Check className="h-4 w-4 shrink-0" aria-hidden />}
            </button>
          ))}
          {results.length === 0 && (
            <p data-translate-muted className="px-2 py-6 text-center text-[13px]">{t('dmTranslateTo.none', { defaultValue: 'No language found' })}</p>
          )}
        </div>
      </div>
    </div>
  );
}

interface SheetProps extends Omit<PickerProps, 'inMenu' | 'autoFocus'> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Phones: the picker in a sheet from the bottom. */
export function TranslateLanguageSheet({ open, onOpenChange, onPick, ...rest }: SheetProps) {
  const { t } = useTranslation();
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        column
        data-translate-sheet
        className="z-[200] flex h-[78dvh] flex-col gap-0 overflow-hidden rounded-t-[16px] p-0"
      >
        <DrawerHeader className="shrink-0 px-4 pb-3 pt-3">
          <DrawerTitle className="text-left text-[17px] font-semibold">{t('dmTranslateTo.title', { defaultValue: 'Translate to' })}</DrawerTitle>
        </DrawerHeader>
        {open && (
          <div className="flex min-h-0 flex-1 flex-col px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <TranslateLanguagePicker {...rest} onPick={(code) => { onPick(code); onOpenChange(false); }} />
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
