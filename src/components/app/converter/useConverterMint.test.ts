import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { YoutubeImportStatusResponse } from '@/lib/api/dehub/youtube-import';
import { canMint, markForMint, useConverterMint, wantsMint } from './useConverterMint';

const api = vi.hoisted(() => ({
  fee: vi.fn(), quota: vi.fn(), storage: vi.fn(), post: vi.fn(), mint: vi.fn(), sponsored: true,
}));
vi.mock('@/lib/api/dehub', () => ({ getMintFee: api.fee, getPostQuota: api.quota }));
vi.mock('@/lib/api/dehub/content', () => ({ getMintStorage: api.storage }));
vi.mock('@/lib/api/dehub/feed', () => ({ getNFTInfo: api.post }));
vi.mock('@/lib/chains/default-chain', () => ({ getDefaultChainId: () => 8453 }));
vi.mock('@/lib/connection-source', () => ({ isSmartWalletSession: () => api.sponsored }));
vi.mock('@/hooks/use-mint-existing-post', () => ({ useMintExistingPost: () => ({ mint: api.mint, isMinting: false }) }));

const done = (jobId: number) =>
  ({ jobId, state: 'completed', result: { createdTokenId: `90${jobId}` } }) as unknown as YoutubeImportStatusResponse;

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  api.sponsored = true;
  api.fee.mockResolvedValue({ chargeable: false, amount: 0 });
  api.quota.mockResolvedValue({ mintsPerDay: 3, homeMintsRemaining: 2 });
  api.storage.mockResolvedValue({ chargeable: false, tokens: 0 });
  api.post.mockResolvedValue({ postType: 'video' });
  api.mint.mockResolvedValue(true);
});

it('mints free ones without asking, and only those switched on', async () => {
  markForMint([1, 3]);
  renderHook(({ jobs }) => useConverterMint(jobs), { initialProps: { jobs: [done(1), done(2), done(3)] } });
  await waitFor(() => expect(api.mint).toHaveBeenCalledTimes(2));
  expect(api.mint.mock.calls.map(call => call[0])).toEqual(['901', '903']);
  expect(wantsMint(1)).toBe(false);
});

it('mints with the choice made at import', async () => {
  const one = { supply: 1, royalties: [{ address: '0x1', bps: 1000 }] };
  markForMint([1], one);
  markForMint([2]);
  renderHook(({ jobs }) => useConverterMint(jobs), { initialProps: { jobs: [done(1), done(2)] } });
  await waitFor(() => expect(api.mint).toHaveBeenCalledTimes(2));
  expect(api.mint.mock.calls.map(call => call[3])).toEqual([one, undefined]);
});

it.each([
  ['a mint fee', () => api.fee.mockResolvedValue({ chargeable: true, amount: 3 })],
  ['a year of storage', () => api.storage.mockResolvedValue({ chargeable: true, tokens: 3 })],
  ['an unreadable price', () => api.storage.mockResolvedValue(null)],
  ['no free mints left today', () => api.quota.mockResolvedValue({ mintsPerDay: 3, homeMintsRemaining: 0 })],
  ['its own wallet paying', () => { api.sponsored = false; }],
])('asks first with %s', async (_, set) => {
  set();
  markForMint([1]);
  const { result } = renderHook(({ jobs }) => useConverterMint(jobs), { initialProps: { jobs: [done(1)] } });
  await waitFor(() => expect(result.current.ask).toEqual({ tokenId: '901', postType: 'video' }));
  expect(api.mint).not.toHaveBeenCalled();
  act(() => result.current.close());
  expect(result.current.ask).toBeNull();
});

it('offers Mint only while there is something to mint', async () => {
  const minted = { ...done(71), postStatus: 'minted' };
  expect([canMint(done(70)), canMint(minted), canMint({ ...done(72), postStatus: 'checking' })]).toEqual([true, false, false]);
  // Its Mint switch is on: that mint is on its way.
  markForMint([73]);
  expect(canMint(done(73))).toBe(false);
  const { result } = renderHook(({ jobs }) => useConverterMint(jobs), { initialProps: { jobs: [done(73)] } });
  await waitFor(() => expect(api.mint).toHaveBeenCalledTimes(1));
  expect(canMint(done(73))).toBe(false);
  // One that failed can be tried again.
  api.mint.mockResolvedValue(false);
  await act(async () => { await result.current.mint('9070', 8453); });
  expect(canMint(done(70))).toBe(true);
});
