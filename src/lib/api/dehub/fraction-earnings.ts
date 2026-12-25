import { apiCall } from './core';

/** Who is asking: a holder (shares received) or a creator (shares paid out of their earnings). */
export type FractionEarningsRole = 'holder' | 'creator';

export interface FractionEarningPerson {
  address: string;
  username: string | null;
  displayName: string | null;
  avatarImageUrl: string | null;
}

/** One share of one post earning. Amounts are exact token strings. */
export interface FractionEarning {
  id: string;
  tokenId: number;
  /** tip, ppv or ad */
  source: string;
  amount: string;
  fractions: number;
  supply: number;
  /** false = owed: the creator's balance was short, retried every 5 minutes. */
  paid: boolean;
  createdAt: string;
  post: { name: string; postType: string | null; deleted: boolean } | null;
  /** Holder view: the creator who paid it. Creator view: the holder who got it. */
  counterparty: FractionEarningPerson;
}

export interface FractionEarningsPage {
  symbol: string;
  role: FractionEarningsRole;
  totals: { paid: string; owed: string; shares: number; posts: number };
  items: FractionEarning[];
  nextBefore: string | null;
}

export async function getFractionEarnings(role: FractionEarningsRole, before?: string | null): Promise<FractionEarningsPage> {
  const qs = new URLSearchParams({ role });
  if (before) qs.set('before', before);
  const res = await apiCall<FractionEarningsPage | { result: FractionEarningsPage }>(`/api/fraction-earnings?${qs}`, { requiresAuth: true });
  return 'result' in res ? res.result : res;
}
