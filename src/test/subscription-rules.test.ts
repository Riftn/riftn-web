import { describe, expect, it } from 'vitest';
import checkout from '../../supabase/functions/create-checkout/index.ts?raw';
import { isAllowanceCovered, PREMIUM_PRICE_IDS, wouldDoubleBill, XL_PRICE_ID } from '../../supabase/functions/_shared/subscription-rules';

describe('subscription rules', () => {
  it('never sells a second Premium plan beside a live one', () => {
    expect(wouldDoubleBill('dehub_family_monthly', [{ priceId: 'dehub_extra_monthly', status: 'active' }])).toBe(true);
    expect(wouldDoubleBill('dehub_extra_monthly', [{ priceId: 'dehub_extra_monthly', status: 'past_due' }])).toBe(true);
    expect(wouldDoubleBill('dehub_extra_monthly', [{ priceId: 'dehub_extra_monthly', status: 'canceled' }])).toBe(false);
    expect(wouldDoubleBill('dehub_extra_monthly', [{ priceId: 'dehub_extra_monthly', status: 'incomplete' }])).toBe(false);
  });

  it('keeps creator plans apart from Premium', () => {
    expect(wouldDoubleBill('ultra_monthly', [{ priceId: 'dehub_extra_monthly', status: 'active' }])).toBe(false);
    expect(wouldDoubleBill('dehub_extra_monthly', [{ priceId: 'ultra_monthly', status: 'active' }])).toBe(false);
    expect(wouldDoubleBill('ultra_monthly', [{ priceId: 'ultra_monthly', status: 'active' }])).toBe(true);
  });

  it("reads the backend's answer to a paid invoice", () => {
    expect(isAllowanceCovered({ granted: true, grantId: 'x' })).toBe(true);
    expect(isAllowanceCovered({ granted: false, reason: 'already_recorded' })).toBe(true);
    expect(isAllowanceCovered({ queued: false, reason: 'disabled' })).toBe(false);
    expect(isAllowanceCovered(null)).toBe(false);
  });

  it('names the same prices checkout sells', () => {
    expect(PREMIUM_PRICE_IDS).toContain(XL_PRICE_ID);
    for (const id of PREMIUM_PRICE_IDS) expect(checkout).toContain(`"${id}"`);
  });
});
