import { render, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { MatureAgeGuard } from '@/components/app/MatureAgeGuard';

const mocks = vi.hoisted(() => ({
  user: {} as Record<string, unknown>,
  birthDate: undefined as string | undefined,
  read: vi.fn(),
  turnOff: vi.fn(),
  patchUser: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mocks.user, isAuthenticated: true, walletAddress: '0xABC', patchUser: mocks.patchUser }),
}));
vi.mock('@/hooks/use-mature-content', () => ({ useMatureContent: () => ({ turnOffMatureContent: mocks.turnOff }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.read }) }) }) },
}));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (query: unknown) => query }));

const child = `${new Date().getFullYear() - 15}-01-01`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockImplementation(async () => ({ data: { preferences: { birthDate: mocks.birthDate } } }));
});

it.each([{ showMatureContent: true }, { matureAgeAsk: true }])('switches it off for a saved birthday under 18: %o', async (user) => {
  mocks.user = user;
  mocks.birthDate = child;
  render(<MatureAgeGuard />);
  await waitFor(() => expect(mocks.turnOff).toHaveBeenCalledTimes(1));
  expect(mocks.patchUser).toHaveBeenCalledWith({ showMatureContent: false, matureAgeAsk: false });
});

it.each(['1990-05-21', undefined])('leaves everyone else alone and shows nothing: %s', async (birthDate) => {
  mocks.user = { showMatureContent: true, matureAgeAsk: true };
  mocks.birthDate = birthDate;
  const { container } = render(<MatureAgeGuard />);
  await waitFor(() => expect(mocks.read).toHaveBeenCalled());
  await Promise.resolve();
  expect(mocks.turnOff).not.toHaveBeenCalled();
  expect(container).toBeEmptyDOMElement();
});

it('does not look when mature content is off', () => {
  mocks.user = { showMatureContent: false };
  render(<MatureAgeGuard />);
  expect(mocks.read).not.toHaveBeenCalled();
});
