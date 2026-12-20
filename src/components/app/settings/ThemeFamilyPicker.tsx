import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { LIGHT_PAIRS, isLightChoice } from '@/lib/theme-light';
import { ThemePreviewCard } from './ThemePreviewCard';

const legacyStyles = [
  'system', 'minimal', 'war', 'osaka', 'island', 'jungle', 'glass', 'winter',
  'cosmic', 'hazy', 'swarms', 'lavalamp', 'hacker', 'horror',
];

type Props = {
  choices: readonly string[];
  choice: string;
  onChange: (choice: string) => void;
};

export function ThemeFamilyPicker({ choices, choice, onChange }: Props) {
  const { t } = useTranslation();
  const desktop = useIsDesktopViewport();
  const base = Object.keys(LIGHT_PAIRS).find(key => LIGHT_PAIRS[key] === choice) ?? choice;
  const family = base === 'immersive' || base === 'scroller' || base === 'colourful' ? base : 'system';
  const families = (desktop ? ['immersive', 'system', 'scroller', 'colourful'] : ['scroller', 'system', 'immersive', 'colourful'])
    .filter(value => choices.includes(value));
  const styles = legacyStyles.filter(value => choices.includes(value));
  const [lastStyle, remember] = useState('system');
  const cards = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const light = isLightChoice(choice);
  const twin = LIGHT_PAIRS[base];
  const toned = (value: string) => light ? LIGHT_PAIRS[value] ?? value : value;
  const label = (value: string) => value === 'system' ? 'Legacy' : value === 'scroller' ? 'Scroller' : t('settings.' + value, value);
  useEffect(() => {
    if (family === 'system' && choices.includes(base)) remember(base);
    const main = cards.current;
    const active = main?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (main && active) {
      const area = main.getBoundingClientRect();
      const bounds = active.getBoundingClientRect();
      if (bounds.left < area.left || bounds.right > area.right) {
        main.scrollLeft += bounds.left + bounds.width / 2 - area.left - area.width / 2;
      }
    }
    const row = rail.current;
    const item = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !item) return;
    const box = row.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    if (rect.left < box.left || rect.right > box.right) {
      row.scrollLeft += rect.left + rect.width / 2 - box.left - box.width / 2;
    }
  }, [base, family, choices, desktop]);

  useEffect(() => {
    const row = cards.current;
    if (!desktop || !row) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || event.deltaX || !event.deltaY) return;
      const before = row.scrollLeft;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? row.clientWidth : 1;
      row.scrollLeft += event.deltaY * unit;
      if (row.scrollLeft !== before) event.preventDefault();
    };
    row.addEventListener('wheel', onWheel, { passive: false });
    return () => row.removeEventListener('wheel', onWheel);
  }, [desktop]);

  return (
    <div className="min-w-0 space-y-3">
      <div ref={cards} className={desktop
        ? 'flex flex-nowrap gap-3 overflow-x-auto pb-2 [scrollbar-width:thin] [&>button]:w-[min(17.5rem,86%)]'
        : 'flex gap-3 overflow-x-auto pb-2 scrollbar-hide'}>
        {families.map(key => {
          const style = key === 'system' && choices.includes(lastStyle) ? lastStyle : key;
          const value = family === key && choices.includes(choice) ? choice : toned(style);
          return (
            <ThemePreviewCard key={key} desktop={desktop} value={value} available label={label(key)}
              active={family === key} onSelect={() => onChange(value)} />
          );
        })}
      </div>
      {family === 'system' && (
        <div ref={rail} role="group" aria-label={label('system')}
          className="flex gap-1.5 overflow-x-auto pb-2">
          {styles.map(value => (
            <button type="button" key={value} aria-pressed={base === value}
              className={`shrink-0 rounded-full border px-3 py-2 text-sm font-medium ${base === value
                ? 'border-white bg-white text-black' : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'}`}
              onClick={() => onChange(toned(value))}>
              {value === 'system' ? t('settings.shareIconClassic', 'Classic') : label(value)}
            </button>
          ))}
        </div>
      )}
      {twin && choices.includes(twin) && (
        <div className="inline-flex rounded-full bg-white/5 p-1">
          {[base, twin].map(value => (
            <button type="button" key={value} aria-pressed={choice === value}
              className={`rounded-full px-4 py-2 text-sm ${choice === value ? 'bg-white text-black' : 'text-zinc-400'}`}
              onClick={() => onChange(value)}>
              {value === base ? t('common.darkMode', 'Dark mode') : t('common.lightMode', 'Light mode')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
