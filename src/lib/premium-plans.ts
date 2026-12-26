import type { PremiumPlanId } from '@/lib/api/dehub/premium';

/** Smallest to largest. */
export const PREMIUM_RANK: PremiumPlanId[] = ['extra', 'family', 'xl'];

type PlanFacts = {
  name: string;
  /** The price for 30 days, and the AI Tokens it comes with. */
  tokens: number;
  aiTokens: number;
  /** People the owner can add. */
  seats: number;
  /** How far back profile visitors go. */
  visitorDays: number;
  /** Timeline boosts every two weeks. */
  boosts: number;
};

/** What the page shows for each plan. The server charges its own numbers (premium-plans.ts in the API). */
export const PREMIUM_PLANS: Record<PremiumPlanId, PlanFacts> = {
  extra: { name: 'Riftn Extra', tokens: 4_990, aiTokens: 3_300, seats: 0, visitorDays: 30, boosts: 1 },
  family: { name: 'Riftn Family', tokens: 11_990, aiTokens: 7_900, seats: 5, visitorDays: 30, boosts: 1 },
  xl: { name: 'Riftn Extra Large', tokens: 50_000, aiTokens: 33_300, seats: 20, visitorDays: 90, boosts: 2 },
};

/** Links from the app and older posts still carry the first checkout's names. */
export function planFromLink(raw: string | null): PremiumPlanId | null {
  const id = (raw ?? '').replace(/^dehub_/, '').replace(/_monthly$/, '');
  return id === 'extra' || id === 'family' || id === 'xl' ? id : null;
}
