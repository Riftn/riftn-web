/** Post Info date ranges. '24h' and 'custom' are Reach-only. */
export type StatsRange = '24h' | '7' | '30' | '90' | 'all' | 'custom';

/** The range a by-the-day tab (Overview, Earnings) shows for a Reach-only pick. */
export function rangeForDays(range: StatsRange): Exclude<StatsRange, '24h' | 'custom'> {
  return range === '24h' ? '7' : range === 'custom' ? '30' : range;
}
