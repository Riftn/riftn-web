import { afterEach, expect, it, vi } from 'vitest';

const core = vi.hoisted(() => ({ token: 'old' as string | null, expired: true, refreshTokenShared: vi.fn() }));
vi.mock('@/lib/api/dehub/core', () => ({
  DEHUB_API_BASE: '', getAuthToken: () => core.token, isTokenExpired: () => core.expired, refreshTokenShared: core.refreshTokenShared,
}));
import { signIn } from './useTogether';

afterEach(() => { core.refreshTokenShared.mockReset(); });
const ask = () => signIn(false, new AbortController().signal);

it('renews a sign-in that ran out while HQ stayed open', async () => {
  core.refreshTokenShared.mockImplementation(async () => { core.token = 'new'; });
  expect(await ask()).toBe('new');
});

it('leaves a good sign-in and a guest alone', async () => {
  core.expired = false;
  expect(await ask()).toBe('new');
  Object.assign(core, { token: null, expired: true });
  expect(await ask()).toBe('');
  expect(core.refreshTokenShared).not.toHaveBeenCalled();
});
