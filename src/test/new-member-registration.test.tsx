import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auth: {} as Record<string, unknown>, invoke: vi.fn(async () => ({ data: {}, error: null })) }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }), useQuery: vi.fn(), useInfiniteQuery: vi.fn(), useMutation: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/lib/api/dehub', () => ({ getAuthToken: () => 'token' }));
vi.mock('@/lib/api/dehub/users', () => ({ getDiscoveryHidden: vi.fn() }));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (query: unknown) => query }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
import { useRegisterNewMember } from '@/hooks/use-new-members';

const WALLET = '0xABC';
const as = (user: Record<string, unknown>) => { mocks.auth = { isAuthenticated: true, walletAddress: WALLET, user }; };
beforeEach(() => { sessionStorage.clear(); mocks.invoke.mockClear(); });
afterEach(cleanup);

it('tells the roster once, and again only when the name or the picture changed', async () => {
  as({ username: 'sam', displayName: 'Sam', avatarImageUrl: 'a.jpg' });
  const { rerender } = renderHook(useRegisterNewMember);
  const show = async (user: Record<string, unknown>) => { as(user); await act(async () => { rerender(); }); };
  await act(async () => undefined);
  expect(mocks.invoke).toHaveBeenCalledTimes(1);
  await show({ username: 'sam', displayName: 'Sam', avatarImageUrl: 'a.jpg', followers: 5 });
  expect(mocks.invoke).toHaveBeenCalledTimes(1);
  await show({ username: 'sam', displayName: 'Samuel', avatarImageUrl: 'a.jpg' });
  expect(mocks.invoke).toHaveBeenCalledTimes(2);
  await show({ username: 'sam', displayName: 'Samuel', avatarImageUrl: 'blob:https://riftn.com/1' });
  expect(mocks.invoke).toHaveBeenCalledTimes(2);
  await show({ username: 'sam', displayName: 'Samuel', avatarImageUrl: 'b.jpg' });
  expect(mocks.invoke).toHaveBeenCalledTimes(3);
});
