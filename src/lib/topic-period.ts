export type TopicPeriod = '1d' | '1w' | '1m' | '1y' | 'all';

/**
 * Where a period of the trending topics starts. On the hour: the log only changes
 * once a day, and an address that stays the same can be asked for before the app
 * is there (src/boot/page-start.ts).
 */
export function getPeriodCutoff(period: TopicPeriod): string {
  const now = new Date();
  now.setUTCMinutes(0, 0, 0);

  switch (period) {
    case '1d':
      now.setDate(now.getDate() - 1);
      break;
    case '1w':
      now.setDate(now.getDate() - 7);
      break;
    case '1m':
      now.setMonth(now.getMonth() - 1);
      break;
    case '1y':
      now.setFullYear(now.getFullYear() - 1);
      break;
    case 'all':
      now.setFullYear(now.getFullYear() - 3);
      break;
  }

  return now.toISOString();
}
