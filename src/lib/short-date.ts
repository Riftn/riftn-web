import i18n from 'i18next';

type When = string | number | Date | null | undefined;

const format = (when: When, extra: Intl.DateTimeFormatOptions, locale = i18n.language): string => {
  if (when == null) return '';
  const date = new Date(when);
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' as const };
  return new Intl.DateTimeFormat(locale || undefined, { day: 'numeric', month: 'short', ...year, ...extra }).format(date);
};

/** "Dec 28", in the reader's Riftn language. The year only when it is another year. */
export const shortDay = (when: When) => format(when, {});

/** Affiliate join dates always include the year. */
export const affiliateJoinedDay = (when: When) => format(when, { year: 'numeric' }, i18n.language?.replace('_', '-'));

/** "Dec 28, 2:24 PM". */
export const shortDayTime = (when: When) => format(when, { hour: 'numeric', minute: '2-digit' });
