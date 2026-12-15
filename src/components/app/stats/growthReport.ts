interface Snapshot {
  fetchedAt: string;
  totals: { registered: number; total?: number };
  /** The platform's active counts: the same figures the activity tiles and chart show. */
  active?: { daily: number; monthly: number };
  history: { days: Array<{
    date: string;
    registered: number;
    total?: number;
    activeDaily?: number | null;
    activeMonthly?: number | null;
  }> };
}

const goals = [
  { key: 'activeDaily', label: 'Daily active users', target: 1000, steps: [250, 500, 750], lag: 1 },
  { key: 'registered', label: 'Members', target: 10000, steps: [5000, 7500], lag: 1 },
  { key: 'activeMonthly', label: 'Monthly active users', target: 1000, steps: [500, 750], lag: 30 },
] as const;

const day = 86400000;
const valid = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

export function growthReport(data: Snapshot) {
  const today = Date.parse(data.fetchedAt.slice(0, 10) + 'T00:00:00Z');
  const date = (offset: number) => new Date(today - offset * day).toISOString().slice(0, 10);
  const history = new Map(data.history.days.map(row => [row.date, row]));
  const week = Array.from({ length: 7 }, (_, i) => history.get(date(i + 1))?.activeDaily);
  const average = week.every(valid) ? week.reduce((sum, n) => sum + n, 0) / 7 : null;
  return goals.map(({ key, label, target, steps, lag }) => {
    // One source per metric: members is the same total the Members card and
    // chart show, and active users are the same counts as the activity tiles.
    const current = key === 'registered' ? (data.totals.total ?? data.totals.registered) :
      key === 'activeDaily' ? data.active?.daily : data.active?.monthly;
    function read(row?: Snapshot['history']['days'][number]) {
      return key === 'registered' ? (row?.total ?? row?.registered) :
        key === 'activeDaily' ? row?.activeDaily : row?.activeMonthly;
    }
    const series = Array.from({ length: 31 }, (_, i) => {
      const stamp = date(31 - i);
      const value = read(history.get(stamp));
      return { date: stamp, value: valid(value) ? value : null };
    });
    const last = series[30].value;
    const prior = series[30 - lag].value;
    const delta = last == null || prior == null ? null : last - prior;
    const first = data.history.days.find(row => Date.parse(row.date) < today && (read(row) ?? -1) >= target);
    const value = valid(current) ? current : null;
    const next = steps.find(step => value != null && value < step) ?? target;
    const percent = value == null ? null : Math.floor(value * 1000 / target) / 10;
    return {
      key, label, target, series, value, percent, next, lag, delta,
      remaining: value == null ? null : Math.max(0, target - value),
      first: first?.date,
      average: key === 'activeDaily' ? average : null,
      through: date(1),
      period: key === 'registered' ? 'All members' :
        key === 'activeDaily' ? 'Today so far (UTC)' : 'Last 30 days including today',
    };
  });
}
