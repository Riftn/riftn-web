import { useTranslation } from 'react-i18next';
import type { BirthDraft } from '@/lib/birth-date';

const YEARS = 110;
const selectClass = 'h-14 w-full appearance-none rounded-2xl border border-white/15 bg-white/[0.06] px-4 text-[17px] font-semibold text-white outline-none';

interface BirthDateFieldsProps {
  value: BirthDraft;
  onChange: (value: BirthDraft) => void;
  idPrefix: string;
  disabled?: boolean;
}

/** Month, day and year pickers for a date of birth. */
export function BirthDateFields({ value, onChange, idPrefix, disabled }: BirthDateFieldsProps) {
  const { t, i18n } = useTranslation();
  const months = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString(i18n.language || undefined, { month: 'long' }));
  const thisYear = new Date().getFullYear();
  const month = t('welcome.about.month', { defaultValue: 'Month' });
  const day = t('welcome.about.day', { defaultValue: 'Day' });
  const year = t('welcome.about.year', { defaultValue: 'Year' });

  return (
    <div className="grid grid-cols-[1.4fr_0.8fr_1fr] gap-2">
      <select id={`${idPrefix}-month`} aria-label={month} value={value.m} disabled={disabled} onChange={(e) => onChange({ ...value, m: e.target.value })} className={selectClass}>
        <option value="" disabled>{month}</option>
        {months.map((label, i) => <option key={label} value={String(i + 1)}>{label}</option>)}
      </select>
      <select id={`${idPrefix}-day`} aria-label={day} value={value.d} disabled={disabled} onChange={(e) => onChange({ ...value, d: e.target.value })} className={selectClass}>
        <option value="" disabled>{day}</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1}</option>)}
      </select>
      <select id={`${idPrefix}-year`} aria-label={year} value={value.y} disabled={disabled} onChange={(e) => onChange({ ...value, y: e.target.value })} className={selectClass}>
        <option value="" disabled>{year}</option>
        {Array.from({ length: YEARS }, (_, i) => thisYear - i).map((y) => <option key={y} value={String(y)}>{y}</option>)}
      </select>
    </div>
  );
}
