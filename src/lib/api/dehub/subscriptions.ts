import { apiCall } from './core';

/**
 * Creator subscription plans.
 *
 * Every function here used to unwrap `{ result: … }` or a bare array. The API
 * returns neither — it answers `{ plans: [...] }`, `{ plan: … }` and
 * `{ subscription: [...] }`. So the unwrap fell through to its
 * `Array.isArray(response) ? response : []` fallback and handed back an empty
 * list on every single call, no matter what the server said. That is why no
 * plan has ever rendered on a profile and why "am I subscribed" has always
 * answered no.
 *
 * `unwrap` below reads the real keys and still tolerates `result`/array, so a
 * future response-shape change does not silently empty the UI again.
 */

export interface SubscriptionPlanChain {
  chainId: number;
  token: string;
  price: number;
  currency?: string;
  decimals?: number;
  isPublished?: boolean;
  status?: boolean;
}

export interface SubscriptionPlan {
  isPinned?: boolean;
  _id?: string;
  id?: string;
  address?: string;
  creatorAddress?: string;
  name: string;
  description?: string;
  /** Headline price, mirrored from the primary chain entry. */
  price?: number;
  currency?: string;
  decimals?: number;
  /** Whole months. 0 is lifetime — see normaliseDuration in lib/contracts. */
  duration: number;
  tier?: number;
  benefits?: string[];
  chains?: SubscriptionPlanChain[];
  /** Chain the headline price belongs to. */
  chainId?: number;
  token?: string;
  /** True once the creator has listed the plan on chain and it can be bought. */
  isPublished?: boolean;
  isLifetime?: boolean;
  durationLabel?: string;
  isActive?: boolean;
  subscriberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface Subscription {
  _id?: string;
  id?: string;
  planId: string;
  plan?: SubscriptionPlan;
  subscriberAddress: string;
  creatorAddress: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  isLifetime?: boolean;
  chainId?: number;
  autoRenew?: boolean;
  renewalTokens?: number;
  renewalMonths?: number;
  transactionHash?: string;
  createdAt?: string;
}

/** Intent returned by `/plan/buy` — everything the on-chain call needs. */
export interface SubscriptionIntent {
  id: string;
  planId: string;
  creatorAddress: string;
  subscriberAddress: string;
  duration: number;
  chainId: number;
  token: string;
  price: number;
  currency: string;
  decimals?: number;
  settlementMode?: 'onchain_usdt' | 'dhb_custody' | 'app_tokens';
  dhbToken?: string;
  treasuryAddress?: string;
  dhbAmount?: number;
  dhbAmountWei?: string;
  usdtCredit?: number;
  quoteExpiresAt?: string;
}

export interface SubscriptionEarnings {
  currency: 'USDT';
  payoutChainId: number;
  pendingUsdt: number;
  processingUsdt: number;
  paidUsdt: number;
  totalEarnedUsdt: number;
  reserveCovered: boolean;
  withdrawalAvailable: boolean;
  withdrawalMessage: string | null;
}

interface PendingSubscriptionPayment {
  subId: string;
  hash: string;
  chainId: number;
  /** A checkout started on the retired subscription-token route. */
  mode?: 'credits';
}

const PENDING_SUBSCRIPTION_PAYMENTS_KEY = 'dehub.pending-subscription-payments.v1';

function pendingSubscriptionPayments(): PendingSubscriptionPayment[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = JSON.parse(localStorage.getItem(PENDING_SUBSCRIPTION_PAYMENTS_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function storePendingSubscriptionPayments(payments: PendingSubscriptionPayment[]): void {
  if (typeof window === 'undefined') return;
  if (payments.length) {
    localStorage.setItem(PENDING_SUBSCRIPTION_PAYMENTS_KEY, JSON.stringify(payments));
  } else {
    localStorage.removeItem(PENDING_SUBSCRIPTION_PAYMENTS_KEY);
  }
}

export function rememberPendingSubscriptionPayment(payment: PendingSubscriptionPayment): void {
  const payments = pendingSubscriptionPayments().filter((item) => item.subId !== payment.subId);
  storePendingSubscriptionPayments([...payments, payment]);
}

export function clearPendingSubscriptionPayment(subId: string): void {
  storePendingSubscriptionPayments(
    pendingSubscriptionPayments().filter((payment) => payment.subId !== subId),
  );
}

/**
 * Finish any checkout whose DHB transfer succeeded while the confirmation
 * request was interrupted. This runs before subscription reads, so reopening
 * the app credits the existing transfer instead of asking for another one.
 */
export async function reconcilePendingSubscriptionPayments(): Promise<void> {
  const payments = pendingSubscriptionPayments();
  for (const payment of payments) {
    try {
      if (payment.mode === 'credits') {
        // Finishes a checkout begun on the retired subscription-token route,
        // so its top-up still ends in the subscription that was paid for.
        await apiCall('/api/plan/buy/credits', {
          method: 'POST',
          body: { subId: payment.subId, hash: payment.hash, chainId: payment.chainId },
          requiresAuth: true,
        });
      } else {
        await confirmSubscriptionPurchase(payment.subId, payment.hash, payment.chainId);
      }
      clearPendingSubscriptionPayment(payment.subId);
    } catch {
      // Keep it for the next authenticated read. The backend is idempotent,
      // and a failed confirmation must never result in a second DHB payment.
    }
  }
}

type Envelope<T> = Record<string, unknown> | T;

function unwrap<T>(response: Envelope<T>, ...keys: string[]): T | undefined {
  if (response === null || response === undefined) return undefined;
  if (Array.isArray(response)) return response as unknown as T;
  if (typeof response !== 'object') return response as T;
  const obj = response as Record<string, unknown>;
  for (const key of [...keys, 'result', 'data']) {
    if (key in obj && obj[key] !== undefined && obj[key] !== null) return obj[key] as T;
  }
  return undefined;
}

/**
 * The primary chain entry for a plan — the one a purchase should target.
 * Prefers a chain the creator has actually published on, because an
 * unpublished one reverts.
 */
export function primaryPlanChain(plan: SubscriptionPlan): SubscriptionPlanChain | undefined {
  const chains = plan.chains || [];
  return chains.find((c) => c.isPublished) || chains[0];
}

/** Headline price, from whichever source the server gave us. */
export function planPrice(plan: SubscriptionPlan): number | undefined {
  if (typeof plan.price === 'number') return plan.price;
  return primaryPlanChain(plan)?.price;
}

export function isPlanPublished(plan: SubscriptionPlan): boolean {
  if (typeof plan.isPublished === 'boolean') return plan.isPublished;
  return (plan.chains || []).some((c) => c.isPublished);
}

/**
 * Is this subscription actually live right now?
 *
 * `isActive` alone is not enough for an old row, and `new Date(undefined)` is
 * an Invalid Date that every comparison quietly answers `false` to — so an
 * unconfirmed purchase with no dates read as "not expired" and counted as
 * active.
 */
export function isLiveSubscription(sub: Subscription): boolean {
  if (!sub.isActive) return false;
  if (sub.isLifetime) return true;
  const end = sub.endDate ? new Date(sub.endDate) : null;
  if (!end || Number.isNaN(end.getTime())) return false;
  return end.getTime() > Date.now();
}

/**
 * Monthly USD cost of a set of subscriptions. Stablecoin plans are already
 * dollar-denominated; legacy DHB plans use the current DHB/USD quote.
 *
 * `duration` is whole months. The old sum did `(price / duration) * 30`,
 * reading duration as days — so a 1,000 DHB monthly plan was reported as
 * 30,000 a month. Lifetime plans (0 months) are one-off purchases and are
 * excluded rather than divided by zero.
 */
export function monthlySpend(subscriptions: Subscription[], dhbUsd = 0): number {
  return subscriptions.reduce((sum, sub) => {
    const months = sub.plan?.duration ?? 1;
    if (!months) return sum;
    const plan = sub.plan || ({} as SubscriptionPlan);
    const monthlyPrice = (planPrice(plan) || 0) / months;
    const currency = (primaryPlanChain(plan)?.currency || plan.currency || 'DHB').toUpperCase();
    return sum + (currency === 'DHB' ? monthlyPrice * dhbUsd : monthlyPrice);
  }, 0);
}

export async function getPlans(creatorAddress?: string): Promise<SubscriptionPlan[]> {
  const response = await apiCall<Envelope<SubscriptionPlan[]>>('/api/plans', {
    // Lowercased because plan addresses are stored lowercased; a checksummed
    // address matches nothing.
    params: creatorAddress ? { creator: creatorAddress.toLowerCase() } : {},
  });
  return (unwrap<SubscriptionPlan[]>(response, 'plans') || []).sort((a, b) => Number(b.isPinned === true) - Number(a.isPinned === true));
}

export async function getMySubscriptions(): Promise<Subscription[]> {
  await reconcilePendingSubscriptionPayments();
  const response = await apiCall<Envelope<Subscription[]>>('/api/subscription/me', {
    requiresAuth: true,
  });
  return unwrap<Subscription[]>(response, 'subscription', 'subscriptions') || [];
}

export async function getSubscription(subscriptionId: string): Promise<Subscription | undefined> {
  const response = await apiCall<Envelope<Subscription>>(`/api/subscription/${subscriptionId}`, {
    requiresAuth: true,
  });
  return unwrap<Subscription>(response, 'subscription');
}

export async function createPlan(planData: {
  name: string;
  description?: string;
  duration: number;
  tier: number;
  benefits?: string[];
  chains: { chainId: number; token: string; price: number; currency?: string; decimals?: number }[];
}): Promise<SubscriptionPlan | undefined> {
  const response = await apiCall<Envelope<SubscriptionPlan>>('/api/plans', {
    method: 'POST',
    body: planData,
    requiresAuth: true,
  });
  return unwrap<SubscriptionPlan>(response, 'plan');
}

export async function updatePlan(
  planId: string,
  planData: Partial<{
    isPinned: boolean;
    name: string;
    description: string;
    price: number;
    duration: number;
    benefits: string[];
    chains: { chainId: number; token: string; price: number; currency?: string; decimals?: number }[];
  }>,
): Promise<SubscriptionPlan | undefined> {
  const response = await apiCall<Envelope<SubscriptionPlan>>(`/api/plans/${planId}`, {
    method: 'POST',
    body: planData,
    requiresAuth: true,
  });
  return unwrap<SubscriptionPlan>(response, 'plan');
}

/**
 * Reserve the row a purchase settles against.
 *
 * This does **not** subscribe anyone — it returns an inactive intent. Only an
 * on-chain purchase followed by `confirmSubscriptionPurchase` activates it.
 * The old code called this and toasted "Subscribed successfully!", which is
 * why the system looked like it worked while never taking a payment.
 */
export async function buyPlan(
  planId: string,
  chainId?: number,
  withTokens = false,
): Promise<SubscriptionIntent | undefined> {
  const response = await apiCall<Envelope<SubscriptionIntent>>('/api/plan/buy', {
    method: 'POST',
    body: { planId, ...(chainId ? { chainId } : {}), ...(withTokens ? { paymentMethod: 'app_tokens' } : {}) },
    requiresAuth: true,
  });
  return unwrap<SubscriptionIntent>(response, 'data', 'subscription');
}

/** Pay for the checkout `buyPlan` opened from the token balance. A retry never charges twice. */
export function payPlanWithTokens(subId: string, autoRenew = false): Promise<{ ok: true; active: boolean; balance: string }> {
  return apiCall('/api/plan/buy/tokens', { method: 'POST', body: { subId, autoRenew }, requiresAuth: true });
}

export function setSubscriptionRenewal(sub: Subscription, enabled: boolean) {
  return apiCall<{ autoRenew: boolean }>('/api/subscription/renewal', {
    method: 'POST', requiresAuth: true,
    body: { subId: sub.id, enabled, tokens: sub.renewalTokens, months: sub.renewalMonths },
  });
}

/** Put a plan on sale. The server checks it is the caller's own. */
export async function confirmPlanPublished(planId: string, chainId: number): Promise<void> {
  await apiCall('/api/plan/webhook/create', {
    method: 'POST',
    body: { planId, chainId, isSuccess: true },
    requiresAuth: true,
  });
}

/** Tell the API a purchase landed, so it can verify it against the chain. */
export async function confirmSubscriptionPurchase(
  subId: string,
  hash: string,
  chainId: number,
): Promise<void> {
  await apiCall('/api/plan/webhook/purchased', {
    method: 'POST',
    body: { subId, hash, chainId, isSuccess: true },
    requiresAuth: true,
  });
}

/**
 * With planIds, only a subscription to one of those plans counts: a post opens
 * for its own plans, and a subscriber of the creator's other plan is still
 * locked out by the server.
 */
export async function isSubscribedToCreator(creatorAddress: string, planIds?: string[]): Promise<boolean> {
  try {
    const subscriptions = await getMySubscriptions();
    return subscriptions.some(
      (sub) =>
        (sub.creatorAddress || sub.plan?.address || '').toLowerCase() ===
          creatorAddress.toLowerCase() &&
        (!planIds?.length ||
          [sub.planId, sub.plan?.id, sub.plan?._id].some((id) => id != null && planIds.includes(String(id)))) &&
        // isLiveSubscription, not isActive — the reason is written above it.
        // This is what the gate drawer reads to decide whether to unlock and
        // show "Subscribed", so on `isActive` alone a lapsed subscriber kept
        // both, and an unconfirmed purchase with no end date counted too.
        isLiveSubscription(sub),
    );
  } catch {
    return false;
  }
}
