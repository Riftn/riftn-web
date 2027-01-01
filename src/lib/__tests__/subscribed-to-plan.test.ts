import { beforeEach, expect, it, vi } from 'vitest';

const apiCall = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/dehub/core', async (original) => ({ ...(await original<Record<string, unknown>>()), apiCall }));

import { isSubscribedToCreator } from '@/lib/api/dehub/subscriptions';

const creator = '0x737a2ef51dada6c163ea4a8a91a59b0c6bf91f47';
const later = new Date(Date.now() + 86_400_000).toISOString();
beforeEach(() => apiCall.mockResolvedValue({ subscriptions: [
  { planId: '43', plan: { id: '43', _id: 'aa43' }, creatorAddress: creator, isActive: true, endDate: later },
] }));

it('counts any live plan when a profile asks', async () => {
  expect(await isSubscribedToCreator(creator)).toBe(true);
});

it('opens a post only for one of its own plans', async () => {
  expect(await isSubscribedToCreator(creator, ['43', 'aa43'])).toBe(true);
  expect(await isSubscribedToCreator(creator, ['44', 'aa44'])).toBe(false);
});
