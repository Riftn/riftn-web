/**
 * A/B tests on ads: two versions share the views evenly for three days, then
 * the one people tap more often gets the rest of the budget.
 */
export const AB_TEST_MS = 3 * 24 * 60 * 60 * 1000;

export interface AbStat { creative_id: string; impressions: number; clicks: number }

/** The same person always sees the same version while a test runs. */
export function abVersion<T extends { id: string }>(versions: readonly T[], viewerKey: string): T {
  const [a, b] = abPair(versions);
  let hash = 2166136261;
  for (const char of `${a.id}:${viewerKey}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  // Mix the high bits down: the low bit alone follows the last character.
  return ((hash ^ (hash >>> 15)) >>> 0) % 2 ? b : a;
}

/** The two versions under test, in the order they were made. */
export function abPair<T extends { id: string }>(versions: readonly T[]): [T, T] {
  return [versions[0], versions[1]];
}

/**
 * The winner once the three days are up. Highest tap rate wins; a dead heat
 * goes to the first version. Null while a version has not been seen at all, so
 * a test nobody saw keeps running.
 */
export function abWinner(pair: readonly { id: string }[], stats: readonly AbStat[]): string | null {
  const totals = pair.map(({ id }) => {
    const rows = stats.filter((row) => row.creative_id === id);
    const views = rows.reduce((sum, row) => sum + Number(row.impressions || 0), 0);
    const taps = rows.reduce((sum, row) => sum + Number(row.clicks || 0), 0);
    return { id, views, rate: views ? taps / views : 0 };
  });
  if (totals.length < 2 || totals.some((row) => row.views === 0)) return null;
  return totals[1].rate > totals[0].rate ? totals[1].id : totals[0].id;
}
