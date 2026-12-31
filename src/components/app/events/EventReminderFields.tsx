import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  MAX_REMINDERS, MAX_REMINDER_MINUTES, REMINDER_CHOICES, beforeLabel, inTime, toggleMinutes, type ReminderAudience,
} from '@/lib/event-reminders';

export function ReminderChip({ on, className, ...props }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn('flex h-9 items-center rounded-lg border px-3 text-sm transition-colors disabled:opacity-40',
        on ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.04] text-zinc-300', className)}
      {...props}
    />
  );
}

export function ReminderAudiencePick({ who, onChange, hasCommunity }: {
  who: ReminderAudience; onChange: (who: ReminderAudience) => void; hasCommunity: boolean;
}) {
  const { t } = useTranslation();
  const choices: [ReminderAudience, string][] = [
    ['going', t('events.going')],
    ['maybe', t('events.goingAndMaybe', 'Going and interested')],
    ...(hasCommunity ? [['members', t('events.allMembers', 'All members')] as [ReminderAudience, string]] : []),
  ];
  return (
    <div>
      <Label className="text-zinc-400 text-xs">{t('events.remindWho', 'Who gets it')}</Label>
      <div className="mt-1 flex flex-wrap gap-2">
        {choices.map(([value, label]) => (
          <ReminderChip key={value} on={who === value} onClick={() => onChange(value)}>{label}</ReminderChip>
        ))}
      </div>
    </div>
  );
}

const UNITS = [['events.minutes', 1], ['events.hours', 60], ['events.days', 1440]] as const;

/** "Remind people before it starts": several times at once, and who hears from us. */
export function EventReminderFields({ minutes, onMinutes, who, onWho, startsAt, hasCommunity }: {
  minutes: number[];
  onMinutes: (minutes: number[]) => void;
  who: ReminderAudience;
  onWho: (who: ReminderAudience) => void;
  startsAt?: Date;
  hasCommunity: boolean;
}) {
  const { t } = useTranslation();
  const [other, setOther] = useState(false);
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState(60);
  const wanted = Number(amount) * unit;
  const ready = Number.isInteger(wanted) && wanted >= 1 && wanted <= MAX_REMINDER_MINUTES
    && !minutes.includes(wanted) && inTime(startsAt, wanted);
  const shown = [...new Set<number>([...REMINDER_CHOICES, ...minutes])].sort((a, b) => b - a);
  const full = minutes.length >= MAX_REMINDERS;
  const add = () => {
    if (!ready) return;
    onMinutes(toggleMinutes(minutes, wanted));
    setAmount('');
    setOther(false);
  };

  return (
    <div className="space-y-4 border-t border-white/10 pt-4" data-event-reminders>
      <div>
        <Label className="text-zinc-400 text-xs">{t('events.remindBefore', 'Remind people before it starts')}</Label>
        <div className="mt-1 flex flex-wrap gap-2">
          {shown.map((m) => {
            const on = minutes.includes(m);
            return (
              <ReminderChip key={m} on={on && inTime(startsAt, m)} disabled={!inTime(startsAt, m) || (full && !on)}
                onClick={() => onMinutes(toggleMinutes(minutes, m))}>
                {beforeLabel(m, t)}
              </ReminderChip>
            );
          })}
          <ReminderChip on={other} disabled={full && !other} onClick={() => setOther((open) => !open)}>{t('stores.podOther', 'Other')}</ReminderChip>
        </div>
        {other && (
          <div className="mt-2 flex gap-2">
            <Input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
              aria-label={t('events.remindBefore', 'Remind people before it starts')}
              className="w-20 bg-white/5 border-white/10 text-white"
            />
            <div className="flex flex-1 gap-1">
              {UNITS.map(([name, size]) => (
                <ReminderChip key={name} on={unit === size} className="h-10 flex-1 justify-center px-2" onClick={() => setUnit(size)}>{t(name)}</ReminderChip>
              ))}
            </div>
            <Button type="button" className="h-10" disabled={!ready} onClick={add}>{t('readLanguages.add', 'Add')}</Button>
          </div>
        )}
      </div>
      {minutes.length > 0 && <ReminderAudiencePick who={who} onChange={onWho} hasCommunity={hasCommunity} />}
    </div>
  );
}
