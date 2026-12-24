import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (query: unknown) => query }));
const ensureWalletSession = vi.fn();
vi.mock('@/lib/wallet-session', () => ({ ensureWalletSession: (...args: unknown[]) => ensureWalletSession(...args) }));

import { attributeReferralIfPending, claimInviteCode } from '@/lib/affiliate';
import { setAffiliateRef } from '@/lib/affiliateRef';
import { inviteClaimOpen } from '@/components/app/affiliate/InviteCodeClaimCard';

const wallet = '0x1111111111111111111111111111111111111111';
const misses = () => rpc.mock.calls.filter(([name]) => name === 'report_affiliate_miss');

beforeEach(() => {
  document.cookie.split('; ').forEach(row => { document.cookie = `${row.split('=')[0]}=; expires=${new Date(0).toUTCString()}; path=/`; });
  localStorage.clear();
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  ensureWalletSession.mockReset().mockResolvedValue({ token: 'ok' });
});

describe('lost invite log', () => {
  it('reports a held code for an account made before the link, once', async () => {
    setAffiliateRef('INVITER');
    const before = new Date(Date.now() - 3600_000).toISOString();
    await attributeReferralIfPending(wallet, before);
    await attributeReferralIfPending(wallet, before);
    expect(rpc.mock.calls.some(([name]) => name === 'attribute_affiliate_referral')).toBe(false);
    expect(misses()).toHaveLength(1);
    expect(misses()[0][1]).toMatchObject({ p_code: 'INVITER', p_reason: 'client_created_before_link', p_platform: 'web' });
  });

  it('reports a code that could not be sent without a session', async () => {
    setAffiliateRef('INVITER');
    ensureWalletSession.mockResolvedValueOnce(null);
    await expect(attributeReferralIfPending(wallet, new Date(Date.now() + 1000).toISOString())).rejects.toThrow();
    expect(misses()[0][1]).toMatchObject({ p_reason: 'client_no_session' });
  });

  it('stays quiet for members older than a week', async () => {
    setAffiliateRef('INVITER');
    await attributeReferralIfPending(wallet, new Date(Date.now() - 8 * 86400_000).toISOString());
    expect(misses()).toHaveLength(0);
  });
});

describe('typed invite code', () => {
  it('is offered only in the first 7 days', () => {
    const now = Date.parse('2026-12-18T00:00:00Z');
    expect(inviteClaimOpen('2026-12-12T00:00:00Z', now)).toBe(true);
    expect(inviteClaimOpen('2026-12-10T00:00:00Z', now)).toBe(false);
    expect(inviteClaimOpen(null, now)).toBe(false);
  });

  it('maps server answers', async () => {
    rpc.mockResolvedValueOnce({ data: 'ok', error: null });
    expect(await claimInviteCode(wallet, 'riftn.com/r/inviter')).toBe('ok');
    expect(rpc).toHaveBeenLastCalledWith('claim_affiliate_invite_code', { p_code: 'riftn.com/r/inviter' });
    rpc.mockResolvedValueOnce({ data: 'existing_affiliate', error: null });
    expect(await claimInviteCode(wallet, 'X1Y2Z3')).toBe('account_too_old');
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'down' } });
    expect(await claimInviteCode(wallet, 'X1Y2Z3')).toBe('failed');
  });
});
