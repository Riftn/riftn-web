import i18n from 'i18next';
import { formatMessageTime } from '@/i18n/date-locale';

type When = string | number | Date;
type Style = 'short' | 'long';

/** "7:05 PM", or "19:05" where the reader's region writes it so. */
export const clockTime = (when: When) => formatMessageTime(new Date(when));

/** "Mon, Dec 28", or "Monday, December 28". The year only when it is another year. */
export function weekDay(when: When, style: Style = 'short'): string {
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' as const };
  return new Intl.DateTimeFormat(i18n.language || undefined, { weekday: style, month: style, day: 'numeric', ...year }).format(date);
}

/** "Mon, Dec 28 · 7:05 PM". */
export function dayAt(when: When, style: Style = 'short'): string {
  const day = weekDay(when, style);
  return day && `${day} · ${clockTime(when)}`;
}

/** "Mon, Dec 28 · 7:05 PM – 9:00 PM", with the second day when it ends on another one. */
export function dayRange(start: When, end?: When | null, style: Style = 'short'): string {
  const from = dayAt(start, style);
  if (!from || !end) return from;
  const last = new Date(end);
  if (Number.isNaN(last.getTime())) return from;
  return `${from} – ${last.toDateString() === new Date(start).toDateString() ? clockTime(last) : dayAt(last)}`;
}
