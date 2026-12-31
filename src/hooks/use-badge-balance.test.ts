import { afterEach, expect, it, vi } from 'vitest';
import { PREMIUM_CROWN_URL, PREMIUM_TICK_URL } from '@/lib/name-badge-layout';
import { badgeUrls } from './use-badge-balance';

const { premium, accounts } = vi.hoisted(() => ({ premium: vi.fn(), accounts: vi.fn() }));
vi.mock('@/lib/api/dehub/premium', () => ({ getPremiumAmong: premium }));
vi.mock('@/lib/api/dehub/users', () => ({ getAccountInfo: vi.fn(), getAccountSummaries: accounts, getAccountSummariesMixed: vi.fn() }));

const [A, B, C, D] = ['a', 'b', 'c', 'd'].map((letter) => `0x${letter.repeat(40)}`);
afterEach(() => vi.clearAllMocks());

it('asks for blue ticks and badges at the same time', async () => {
  let tick!: (looks: Map<string, string>) => void;
  premium.mockReturnValue(new Promise((resolve) => { tick = resolve; }));
  accounts.mockResolvedValue([{ address: A, badgeBalance: 1e9 }, { address: B, badgeBalance: 1e9 }, { address: C, badgeBalance: 1e9, hideBadgeAndBalance: true }]);
  const answer = badgeUrls([A, B, C, D]);
  expect(accounts).toHaveBeenCalledWith([A, B, C, D]);
  tick(new Map([[A, 'tick'], [D, 'crown']]));
  const urls = await answer;
  expect(urls[A]).toBe(PREMIUM_TICK_URL);
  expect(urls[D]).toBe(PREMIUM_CROWN_URL);
  expect(urls[B]).toBeTruthy();
  expect(urls[B]).not.toBe(PREMIUM_TICK_URL);
  expect(urls).not.toHaveProperty(C);
});

it('does without when either cannot be asked', async () => {
  premium.mockRejectedValue(new Error('down'));
  accounts.mockRejectedValue(new Error('down'));
  await expect(badgeUrls([A])).resolves.toEqual({});
});
