/**
 * How many fractions: slider, number box and 25% / 50% / All. Sell and Send
 * both use it, so picking an amount works the same way in each.
 */
import { useTranslation } from 'react-i18next';
import { Slider } from '@/components/ui/slider';

export function FractionQuantityPicker({ value, max, onChange, disabled, note }: {
  /** 0 while the number box is empty. */
  value: number;
  max: number;
  onChange: (quantity: number) => void;
  disabled?: boolean;
  /** The line beside the label: how many there are to pick from. */
  note?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3" data-fraction-quantity>
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-sm text-white/60">{t('fractions.howMany')}</label>
        <span className="text-right text-xs text-zinc-400">{note}</span>
      </div>
      <div className="flex items-center gap-3">
        <Slider
          value={[value]}
          min={1}
          max={max}
          step={1}
          disabled={disabled}
          onValueChange={([v]) => onChange(v)}
          className="flex-1"
        />
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          value={value || ''}
          disabled={disabled}
          onChange={(e) => onChange(Math.min(max, Math.max(0, parseInt(e.target.value) || 0)))}
          aria-label={t('fractions.howMany')}
          className="w-20 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-center outline-none focus:border-white/30 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
      </div>
      <div className="flex gap-2">
        {[0.25, 0.5, 1].map((f) => (
          <button
            key={f}
            type="button"
            disabled={disabled}
            onClick={() => onChange(Math.max(1, Math.floor(max * f)))}
            className="flex-1 text-xs py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white border border-white/10 transition-colors"
          >
            {f === 1 ? t('fractions.all') : `${f * 100}%`}
          </button>
        ))}
      </div>
    </div>
  );
}
