/** Live data for Stats > Developer ecosystem. */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getAccountSummaries, type AccountSummary } from '@/lib/api/dehub/users';
import { TEAM_ACCOUNTS } from '@/lib/top-builders';
import { checkService, releaseNote, shippedPerDay, topMakers, windowStart, type ShipRow } from '@/lib/dev-ecosystem';

// The ship-date table is newer than the generated Supabase types.
const db = supabase as unknown as { from: (table: string) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any

const PAGE = 1000;
const LISTED = 5;
const SHIPPED = ['shipped', 'completed'];

export interface EcosystemPerson {
  wallet: string;
  username: string | null;
  avatar: string | null;
}

async function shippedSince(since: Date): Promise<ShipRow[]> {
  const rows: ShipRow[] = [];
  for (;;) {
    const { data, error } = await db.from('feature_request_ship_dates')
      .select('shipped_at,feature_requests!inner(author_wallet_address,status)')
      .in('feature_requests.status', SHIPPED)
      .gte('shipped_at', since.toISOString())
      .order('shipped_at').order('request_id')
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    const page = (data ?? []) as { shipped_at: string; feature_requests: { author_wallet_address: string | null } }[];
    rows.push(...page.map(row => ({ shipped_at: row.shipped_at, wallet: row.feature_requests.author_wallet_address })));
    if (page.length < PAGE) return rows;
  }
}

export function useShippedRequests() {
  return useQuery({
    queryKey: ['dev-ecosystem', 'shipped'],
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const now = Date.now();
      const [rows, total, latest] = await Promise.all([
        shippedSince(windowStart(now)),
        supabase.from('feature_requests').select('id', { count: 'exact', head: true }).in('status', SHIPPED),
        db.from('feature_request_ship_dates')
          .select('request_id,feature_requests!inner(title,author_wallet_address,author_username,author_avatar,status)')
          .in('feature_requests.status', SHIPPED)
          .order('shipped_at', { ascending: false }).order('request_id')
          .limit(LISTED),
      ]);
      if (total.error) throw total.error;
      if (latest.error) throw latest.error;
      const recent = (latest.data ?? []) as { request_id: string; feature_requests: { title: string; author_wallet_address: string | null; author_username: string | null; author_avatar: string | null } }[];
      const makers = topMakers(rows, TEAM_ACCOUNTS, LISTED);
      const wallets = [...makers.map(maker => maker.wallet), ...recent.map(row => row.feature_requests.author_wallet_address ?? '')].filter(Boolean);
      const accounts = await getAccountSummaries(wallets).catch(() => [] as AccountSummary[]);
      const byWallet = new Map(accounts.map(account => [account.address.toLowerCase(), account] as const));
      // Today's handle and picture; what the request stored is only a stand-in.
      const person = (wallet: string, username: string | null = null, avatar: string | null = null): EcosystemPerson => {
        const account = byWallet.get(wallet.toLowerCase());
        return { wallet, username: account?.username ?? username, avatar: account?.avatarImageUrl ?? avatar };
      };
      return {
        total: total.count ?? 0,
        lastMonth: rows.length,
        days: shippedPerDay(rows, now),
        makers: makers.map(maker => ({ ...person(maker.wallet), shipped: maker.shipped })),
        recent: recent.map(({ request_id, feature_requests: r }) => ({ id: request_id, title: r.title, by: person(r.author_wallet_address ?? '', r.author_username, r.author_avatar) })),
      };
    },
  });
}

export const SERVICES = [
  { id: 'site', address: 'riftn.com', url: '/version.json' },
  { id: 'api', address: 'api.dehub.io', url: 'https://api.dehub.io/api/health' },
  { id: 'mcp', address: 'riftn.com/mcp', url: '/mcp' },
] as const;

export type ServiceId = (typeof SERVICES)[number]['id'];

/** What answers right now, asked from this browser. Nothing is kept, so it never claims a history. */
export function useServiceStatus() {
  return useQuery({
    queryKey: ['dev-ecosystem', 'status'],
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const checks = await Promise.all(SERVICES.map(service => checkService(service.url)));
      return Object.fromEntries(SERVICES.map((service, i) => [service.id, checks[i]])) as Record<ServiceId, (typeof checks)[number]>;
    },
  });
}

export function useLatestRelease() {
  return useQuery({
    queryKey: ['dev-ecosystem', 'release'],
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const release = await fetch('/version.json', { cache: 'no-store' }).then(response => (response.ok ? response.json() : null)).catch(() => null) as { note?: string; revision?: string } | null;
      return release?.note ? { note: releaseNote(release.note), revision: release.revision?.slice(0, 7) ?? '' } : null;
    },
  });
}
