import type { PremiumPlanId } from '@/lib/api/dehub/premium';

/** What the page shows for each plan. The server charges its own numbers (premium-plans.ts in the API). */
export const PREMIUM_PLANS: Record<PremiumPlanId, { name: string; tokens: number; aiTokens: number; usd: string }> = {
  extra: { name: 'Riftn Extra', tokens: 4_990, aiTokens: 3_300, usd: '$4.99' },
  family: { name: 'Riftn Family', tokens: 11_990, aiTokens: 7_900, usd: '$11.99' },
  xl: { name: 'Riftn Extra Large', tokens: 50_000, aiTokens: 33_300, usd: '$50' },
};

/** Links from the app and older posts still carry the first checkout's names. */
export function planFromLink(raw: string | null): PremiumPlanId | null {
  const id = (raw ?? '').replace(/^dehub_/, '').replace(/_monthly$/, '');
  return id === 'extra' || id === 'family' || id === 'xl' ? id : null;
}
