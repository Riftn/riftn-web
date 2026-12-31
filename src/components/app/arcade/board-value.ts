import type { TFunction } from 'i18next';
import { formatCount } from '@/lib/format-count';
import type { ArcadeBoard } from '@/lib/api/dehub/arcade-boards';

/** A figure on a board the server keeps, in words. `short` is for a sign read from far away. */
export function boardValue(t: TFunction, unit: ArcadeBoard['unit'], total: number, short?: boolean): string {
  if (unit !== 'time') {
    const shown = total > 999_999 ? formatCount(total) : total.toLocaleString('en-US');
    return unit === 'metres' ? t('arcade.metres', { shown }) : unit === 'kills' ? t('arcade.online.kills', { count: total, shown }) : shown;
  }
  const minutes = Math.max(1, Math.floor(total / 60_000)), h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h) return t('leaderboard.liveMinutes', { m });
  return short || !m ? t('leaderboard.liveHoursOnly', { h: formatCount(h) }) : t('leaderboard.liveHours', { h: formatCount(h), m });
}
