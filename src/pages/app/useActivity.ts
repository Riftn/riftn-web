import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTopBuilderRows } from '@/hooks/use-top-builders';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { builderDays, periodStart, rankBuilders } from '@/lib/top-builders';

export interface Activity {
  id: string;
  name: string;
  avatar?: string;
  total: number;
  days: Record<string, number>;
  shipped?: number;
  requests?: number;
  comments?: number;
  replies?: number;
  points?: number;
  votes?: number;
  bot?: boolean;
  repos?: Record<string, number>;
  branches?: Record<string, number>;
  outside?: Record<string, number>;
  otherDays?: Record<string, number>;
  eventTotals?: Record<string, number>;
}
interface History {
  asOf: string;
  authors: Activity[];
  commits: number;
  repos: Record<string, { total: number; files: number }>;
}
async function load<T>(name: string, signal: AbortSignal): Promise<T> {
  const response = await fetch('https://git.riftn.com/directory/' + name + '.json?v=14', { credentials: 'omit', signal });
  if (!response.ok) throw new Error('Activity unavailable');
  return response.json();
}

/** Everyone who builds on the board, read live from the board itself. */
function useBuilders() {
  // The same read as the month's top builders, so the page asks once.
  const { data, isError, refetch } = useTopBuilderRows(true, periodStart('month'));
  const builders = useMemo<Activity[]>(() => {
    if (!data) return [];
    const days = builderDays(data.requests, data.comments);
    const requests = new Map<string, number>();
    for (const r of data.requests) {
      const wallet = r.author_wallet_address?.toLowerCase();
      if (wallet) requests.set(wallet, (requests.get(wallet) ?? 0) + 1);
    }
    return rankBuilders(data.requests, data.comments, 0, data.profiles).map(b => {
      const own = days.get(b.wallet) ?? {};
      return {
        id: b.wallet, name: personName({ username: b.username, displayName: null }, '') || personName(b),
        avatar: buildAvatarUrl(b.wallet, b.avatar) || undefined,
        days: own, total: Object.values(own).reduce((sum, n) => sum + n, 0),
        requests: requests.get(b.wallet) ?? 0, comments: b.comments, replies: b.replies,
        shipped: b.shipped, votes: b.votes, points: b.points,
      };
    });
  }, [data]);
  return { builders, ready: !!data, isError: isError && !data, refetch };
}

export function useActivity() {
  const board = useBuilders();
  const [code, setCode] = useState(false);
  const [selected, select] = useState<Activity | null>(null);
  const [year, setYear] = useState('');
  const [date, setDate] = useState('');
  const [filter, setFilter] = useState('');
  const result = useQuery({
    queryKey: ['public-client-activity', 3],
    staleTime: 300000,
    retry: false,
    queryFn: ({ signal }) => load<History>('history', signal),
  });
  const history = board.ready ? result.data : undefined;
  const { builders } = board;
  const authors = history?.authors.filter(p => !p.bot) ?? [];
  const rows = (code ? authors : builders).filter(p => p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  function open(person: Activity | null) {
    select(person);
    setDate('');
    setYear('');
  }
  function changeTab(next: boolean) {
    setCode(next);
    open(null);
    setFilter('');
  }
  return { builders, authors, rows, history, selected, open, changeTab, code, year, setYear, date, setDate, filter, setFilter,
    error: result.isError || board.isError, retry: () => { void result.refetch(); void board.refetch(); } };
}

const day = 86400000;
const palette = ['#212830', '#0e4429', '#006d32', '#26a641', '#39d353'];
export function contributionGrid(person: Activity, year: string) {
  const now = Math.floor(Date.now() / day) * day;
  const from = year ? Date.UTC(Number(year), 0, 1) : now - 364 * day;
  const end = year ? Math.min(now, Date.UTC(Number(year) + 1, 0, 1) - day) : now;
  const first = from - new Date(from).getUTCDay() * day;
  let total = 0;
  const cells = Array.from({ length: Math.floor((end - first) / day) + 1 }, (_, index) => {
    const time = first + index * day;
    const date = new Date(time).toISOString().slice(0, 10);
    const count = time < from ? 0 : person.days[date] ?? 0;
    total += count;
    return { date, count, hidden: time < from, color: palette[count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 10 ? 3 : 4] };
  });
  const years = ['', ...Array.from(new Set(Object.keys(person.days).map(d => d.slice(0, 4)))).sort().reverse()];
  return { cells, years, total };
}

export function breakdown(p: Activity, t: TFunction) {
  if (p.repos) {
    const sum = (counts?: Record<string, number>) => Object.values(counts ?? {}).reduce((a, b) => a + b, 0);
    const parts = Object.entries(p.repos).map(([k, n]) => k + ' ' + n);
    if (p.branches) {
      parts.push(t('buildActivity.otherCommits', { count: sum(p.otherDays) + sum(p.outside) }),
        t('buildActivity.branchCommits', { count: sum(p.branches) }));
    }
    if (p.eventTotals) parts.push(t('buildActivity.githubActivity', {
      list: Object.entries(p.eventTotals).map(([k, n]) => k + ' ' + n).join(', '),
    }));
    return parts.join(' · ');
  }
  return [
    t('buildActivity.requests', { count: p.requests ?? 0 }),
    t('buildActivity.comments', { count: p.comments ?? 0 }),
    t('buildActivity.replies', { count: p.replies ?? 0 }),
    t('buildActivity.shipped', { count: p.shipped ?? 0 }),
    t('buildActivity.votes', { count: p.votes ?? 0 }),
    t('buildActivity.points', { count: p.points ?? 0 }),
  ].join(' · ');
}
