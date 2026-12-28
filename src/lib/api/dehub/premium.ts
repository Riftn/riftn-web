import { apiCall } from './core';

/** Riftn Premium: plans paid from the Token balance, and what they unlock. */

export type PremiumPlanId = 'extra' | 'family' | 'xl';

export interface PremiumPerson {
  address: string;
  username?: string | null;
  displayName?: string | null;
  avatarImageUrl?: string | null;
}

export interface PremiumMe {
  plan: PremiumPlanId | null;
  /** `staking`: free with their badge. `seat`: on someone else's plan. */
  source: 'paid' | 'staking' | 'seat' | null;
  owner?: string;
  onSale: boolean;
  /** Decimal strings, in Tokens. */
  balance: string;
  prices: Record<PremiumPlanId, string>;
  paid: null | {
    plan: PremiumPlanId;
    /** `grace`: the renewal is waiting for Tokens. */
    status: 'active' | 'grace';
    paidUntil: string;
    cancelAtEnd: boolean;
    nextPlan: PremiumPlanId | null;
  };
  seats: { limit: number; people: PremiumPerson[] };
  /** The blue tick of a paid base plan. `canPick`: an animal badge can show instead. Without one it is only on or off. */
  tick?: null | { worn: boolean; canPick: boolean };
}

export interface PremiumEngager extends PremiumPerson {
  tips: number;
  fractions: number;
  unlocks: number;
  reposts: number;
  comments: number;
  likes: number;
  earned: number;
}

export interface PremiumInsights {
  /** Days covered. */
  period: number;
  visitors: {
    days: Array<{ date: string; visitors: number }>;
    total: number;
    /** Only visitors who let their name show. */
    people: Array<PremiumPerson & { lastAt: string; days: number }>;
  };
  engagers: PremiumEngager[];
}

const post = <T>(path: string, body: Record<string, unknown> = {}) => apiCall<T>(`/api/premium/${path}`, { method: 'POST', requiresAuth: true, body });

export const getPremiumOnSale = () => apiCall<{ onSale: boolean }>('/api/premium/plans').then((r) => r.onSale === true);
export const getMyPremium = () => apiCall<PremiumMe>('/api/premium/me', { requiresAuth: true });
export const getPremiumInsights = () => apiCall<PremiumInsights>('/api/premium/insights', { requiresAuth: true });
export const getPremiumAmong = (wallets: string[]) =>
  apiCall<{ tick?: string[] }>(`/api/premium/status?wallets=${wallets.join(',')}`).then((r) => r.tick ?? []);

export const subscribePremium = (plan: PremiumPlanId) => post<PremiumMe>('subscribe', { plan });
export const wearBlueTick = (on: boolean) => post<PremiumMe>('tick', { on });
export const cancelPremium = () => post<PremiumMe>('cancel');
export const addPremiumSeat = (who: string) => post<PremiumMe>('seats', { who });
export const removePremiumSeat = (address: string) => post<PremiumMe>('seats/remove', { address });
export const leavePremiumSeat = () => post<PremiumMe>('seats/leave');

const visited = new Set<string>();
/** Count a visit to someone's profile, once per person per page load. */
export function countProfileVisit(address: string): void {
  const key = address.toLowerCase();
  if (visited.has(key)) return;
  visited.add(key);
  post('visit', { address: key }).catch(() => {});
}
