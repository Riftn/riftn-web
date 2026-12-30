import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { YoutubeImportStatusResponse } from '@/lib/api/dehub/youtube-import';
import { markForMint, useConverterMint, wantsMint } from './useConverterMint';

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
