/** When a notification can come back, in the reader's own time. */
export type ReminderChoice = { key: 'hour' | 'evening' | 'tomorrow' | 'week'; at: Date };

const at = (from: Date, days: number, hour: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, hour);

export function reminderChoices(now = new Date()): ReminderChoice[] {
  const evening = at(now, 0, 18);
  // Monday; on a Monday, the one after.
  const nextWeek = at(now, ((8 - now.getDay()) % 7) || 7, 9);
  return [
    { key: 'hour', at: new Date(now.getTime() + 60 * 60_000) },
    // Not worth offering beside "in 1 hour" once it is nearly there.
    ...(evening.getTime() - now.getTime() > 2 * 60 * 60_000 ? [{ key: 'evening' as const, at: evening }] : []),
    { key: 'tomorrow', at: at(now, 1, 9) },
    // On a Sunday tomorrow is that Monday already.
    ...(now.getDay() === 0 ? [] : [{ key: 'week' as const, at: nextWeek }]),
  ];
}

/** "18:00" today, "tomorrow 09:00", "Mon 29 Dec 09:00" after that. */
export function reminderWhen(when: Date, language?: string, now = new Date()): string {
  const format = (options: Intl.DateTimeFormatOptions) => {
    try {
      return new Intl.DateTimeFormat(language, options).format(when);
    } catch {
      return new Intl.DateTimeFormat(undefined, options).format(when);
    }
  };
  const time = format({ hour: 'numeric', minute: '2-digit' });
  const days = Math.round((at(when, 0, 0).getTime() - at(now, 0, 0).getTime()) / 86_400_000);
  if (days === 0) return time;
  if (days === 1) {
    try {
      return `${new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(1, 'day')} ${time}`;
    } catch {
      // No wording for tomorrow in this language: the date says it.
    }
  }
  return `${format({ weekday: 'short', day: 'numeric', month: 'short' })} ${time}`;
}

/** The value a `datetime-local` input wants, in local time. */
export function localInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
