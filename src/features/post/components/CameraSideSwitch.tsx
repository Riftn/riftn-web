import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { CameraSide } from '../types';

/** Front or back camera, picked before going live. Phones only: a laptop has no back. */
export function CameraSideSwitch({ value, onChange, disabled, className }: {
  value: CameraSide;
  onChange: (side: CameraSide) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const sides = [
    { side: 'front', label: t('goLive.frontCamera', { defaultValue: 'Front camera' }) },
    { side: 'back', label: t('goLive.backCamera', { defaultValue: 'Back camera' }) },
  ] as const;
  return (
    <div role="radiogroup" aria-label={t('goLive.sourceCamera')} data-camera-side
      className={cn('grid h-11 grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1', className)}>
      {sides.map(({ side, label }) => (
        <button key={side} type="button" role="radio" aria-checked={value === side} disabled={disabled} onClick={() => onChange(side)}
          className={cn('min-w-0 truncate rounded-lg px-2 text-xs font-medium transition-colors', value === side ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white')}>
          {label}
        </button>
      ))}
    </div>
  );
}
