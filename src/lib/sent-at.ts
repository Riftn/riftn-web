import i18n from 'i18next';
import { formatMessageTime, formatRelativeTime } from '@/i18n/date-locale';
import { shortDay } from '@/lib/short-date';

/** When a chat line was sent: "7:05 PM" today, "Dec 27, 7:05 PM" before. */
export function sentAt(when: string | number | Date): string {
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return '';
  const time = formatMessageTime(date);
  return date.toDateString() === new Date().toDateString() ? time : `${shortDay(date)}, ${time}`;
}

/** "5 minutes ago", never "about 1 hour ago". */
export const timeAgo = (when: string | number | Date | null | undefined) => formatRelativeTime(when, i18n.language || 'en');
