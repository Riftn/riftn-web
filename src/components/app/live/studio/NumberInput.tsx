import { useState, type ComponentProps } from 'react';
import { Input } from '@/components/ui/input';

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur' | 'type' | 'min' | 'max'> & {
  value: number;
  min: number;
  max: number;
  onValue: (next: number) => void;
};

/**
 * A number box that can be emptied while typing. Only a number inside the
 * limits is passed on; leaving the box puts back the last good one.
 */
export function NumberInput({ value, min, max, onValue, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      inputMode="numeric"
      {...rest}
      type="number"
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => {
        const raw = e.target.value.replace(/^0+(?=\d)/, '');
        const n = Math.round(Number(raw));
        setDraft(raw && n > max ? String(max) : raw);
        if (raw && Number.isFinite(n) && n >= min) onValue(Math.min(max, n));
      }}
      onBlur={() => {
        if (draft && Number(draft) < min) onValue(min);
        setDraft(null);
      }}
    />
  );
}
