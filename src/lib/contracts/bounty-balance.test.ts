import { describe, expect, it, vi } from 'vitest';
import { getERC20Balance } from './aa-utils';
import { checkBountyBalance } from './stream-controller';

vi.mock('./aa-utils', () => ({ getERC20Balance: vi.fn() }));
vi.mock('@/lib/api/dehub/core', () => ({ apiCall: vi.fn() }));
vi.mock('@/lib/tip-badges', () => ({ publishTipBadges: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('i18next', () => ({ t: (key: string) => key, default: { t: (key: string) => key } }));

describe('bounty funding', () => {
  it('accepts an exact balance for mixed viewers and commenters on the selected chain', async () => {
    vi.mocked(getERC20Balance).mockResolvedValueOnce(300000000000000000n);
    await expect(checkBountyBalance('creator', 56, 0.1, 2, 1)).resolves.toEqual({
      bountyAmountWei: 100000000000000000n, totalBountyWei: 300000000000000000n,
    });
    expect(getERC20Balance).toHaveBeenCalledWith(expect.any(String), 'creator', 56);
  });

  it('distinguishes a short balance from a failed network read', async () => {
    vi.mocked(getERC20Balance).mockResolvedValueOnce(299999999999999999n);
    await expect(checkBountyBalance('creator', 8453, 0.1, 0, 3)).rejects.toThrow('tokenPayments.notEnoughInWallet');
    vi.mocked(getERC20Balance).mockRejectedValueOnce(new Error('offline'));
    await expect(checkBountyBalance('creator', 8453, 0.1, 0, 3)).rejects.toThrow('nearBuy.balanceUnknown');
  });
});
