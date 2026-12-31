import { afterEach, describe, expect, it, vi } from 'vitest';
import { planFromLink } from '@/lib/premium-plans';

describe('premium plan links', () => {
  it('opens a plan from new links and from the first checkout names', () => {
    expect(planFromLink('family')).toBe('family');
    expect(planFromLink('dehub_xl_monthly')).toBe('xl');
    expect(planFromLink('creator_monthly')).toBeNull();
    expect(planFromLink(null)).toBeNull();
  });
});

describe('profile visits', () => {
  afterEach(() => { vi.resetModules(); vi.doUnmock('@/lib/api/dehub/core'); });
  it('counts each person once', async () => {
    const apiCall = vi.fn(() => Promise.resolve({}));
    vi.doMock('@/lib/api/dehub/core', () => ({ apiCall }));
    const { countProfileVisit } = await import('@/lib/api/dehub/premium');
    countProfileVisit('0xABC');
    countProfileVisit('0xabc');
    expect(apiCall).toHaveBeenCalledTimes(1);
  });
});
