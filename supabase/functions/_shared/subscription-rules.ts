/** The Riftn Premium prices, by Stripe lookup key. One wallet holds one of them at a time. */
export const PREMIUM_PRICE_IDS = [
  'dehub_extra_monthly',
  'dehub_family_monthly',
  'dehub_xl_monthly',
];

/** The plan whose first 50 subscribers hold a cashback slot. */
export const XL_PRICE_ID = 'dehub_xl_monthly';

/** States in which Stripe is still billing, or still trying to. */
const BILLING_STATUSES = ['active', 'trialing', 'past_due', 'unpaid', 'paused'];

export function isBilling(status: string | null | undefined): boolean {
  return !!status && BILLING_STATUSES.includes(status);
}

/**
 * Whether buying `wanted` would bill someone twice for the same thing: a second
 * Premium plan beside the first, or a second copy of the same creator plan.
 */
export function wouldDoubleBill(
  wanted: string,
  held: { priceId?: string | null; status?: string | null }[],
): boolean {
  const premium = PREMIUM_PRICE_IDS.includes(wanted);
  return held.some(({ priceId, status }) =>
    isBilling(status) && !!priceId &&
    (priceId === wanted || (premium && PREMIUM_PRICE_IDS.includes(priceId)))
  );
}

/**
 * Whether the backend has the allowance for an invoice covered. `granted` is
 * today's answer; `queued` is the older one, and `already_recorded` means a
 * previous delivery of the same invoice settled it.
 */
export function isAllowanceCovered(body: unknown): boolean {
  const answer = (body ?? {}) as { granted?: unknown; queued?: unknown; reason?: unknown };
  return answer.granted === true || answer.queued === true ||
    answer.reason === 'already_recorded';
}
