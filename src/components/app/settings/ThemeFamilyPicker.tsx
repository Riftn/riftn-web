import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { cn } from '@/lib/utils';
import { LIGHT_PAIRS, isLightChoice } from '@/lib/theme-light';
import { useWheelSideways } from '@/hooks/use-wheel-sideways';
import { CardRow, showPickedCard } from './CardRow';
import { ThemePreviewCard } from './ThemePreviewCard';

const legacyStyles = [
  'system', 'minimal', 'war', 'osaka', 'island', 'jungle', 'glass', 'winter',
  'cosmic', 'hazy', 'swarms', 'lavalamp', 'hacker', 'horror', 'colourful',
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
  const family = base === 'immersive' || base === 'scroller' ? base : 'system';
  const families = (desktop ? ['immersive', 'system', 'scroller'] : ['scroller', 'system', 'immersive'])
    .filter(value => choices.includes(value));
  const styles = legacyStyles.filter(value => choices.includes(value));
  const [lastStyle, remember] = useState('system');
  const root = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const light = isLightChoice(choice);
  const twin = LIGHT_PAIRS[base];
  const toned = (value: string) => light ? LIGHT_PAIRS[value] ?? value : value;
  const label = (value: string) => value === 'system' ? 'Legacy' : t('settings.' + value, value);
  useEffect(() => {
    if (family === 'system' && choices.includes(base)) remember(base);
    showPickedCard(cards.current);
    showPickedCard(rail.current);
  }, [base, family, choices, desktop]);

  useWheelSideways(root, desktop);

  return (
    <div ref={root} className="min-w-0 space-y-3">
      <CardRow rowRef={cards} arrows={desktop} data-theme-families=""
        className={cn('gap-3', desktop && '[&>button]:w-[min(17.5rem,86%)]')}>
        {families.map(key => {
          const style = key === 'system' && choices.includes(lastStyle) ? lastStyle : key;
          const value = family === key && choices.includes(choice) ? choice : toned(style);
          return (
            <ThemePreviewCard key={key} desktop={desktop} value={value} available label={label(key)}
              active={family === key} onSelect={() => onChange(value)} />
          );
        })}
      </CardRow>
      {family === 'system' && (
        <CardRow rowRef={rail} arrows={desktop} role="group" aria-label={label('system')}
          className={desktop ? 'gap-3 [&>button]:w-36' : 'gap-2.5'}>
          {styles.map(value => (
            <ThemePreviewCard key={value} small desktop={desktop} value={toned(value)} available active={base === value}
              label={value === 'system' ? t('settings.shareIconClassic', 'Classic') : label(value)}
              onSelect={() => onChange(toned(value))} />
          ))}
        </CardRow>
      )}
      {twin && choices.includes(twin) && (
        <div className="inline-flex rounded-xl bg-white/5 p-1">
          {[base, twin].map(value => (
            <button type="button" key={value} aria-pressed={choice === value}
              className={`rounded-lg px-4 py-2 text-sm ${choice === value ? 'bg-white text-black' : 'text-zinc-400'}`}
              onClick={() => onChange(value)}>
              {value === base ? t('common.darkMode', 'Dark mode') : t('common.lightMode', 'Light mode')}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
