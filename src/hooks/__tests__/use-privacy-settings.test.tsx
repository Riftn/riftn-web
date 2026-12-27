import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const WALLET = '0xabc';
let saved: Record<string, any>;
const saves: { update: Record<string, any>; done: () => void; fail: () => void }[] = [];

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, o?: any) => o?.defaultValue ?? _ }), initReactI18next: { type: '3rdParty', init: () => {} } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: null, walletAddress: WALLET, isAuthenticated: true, refreshUser: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/hooks/use-dehub-profile', () => ({
  useDeHubProfile: () => useQuery({ queryKey: ['dehub-profile', WALLET], queryFn: async () => ({ walletAddress: WALLET, ...saved }) }),
}));
vi.mock('@/lib/api/dehub', () => ({
  updateProfile: (update: Record<string, any>) => new Promise<void>((resolve, reject) => {
    saves.push({ update, done: () => { saved = { ...saved, ...update }; resolve(); }, fail: () => reject(new Error('no')) });
  }),
}));

import { LIKES_VISIBILITY_KEY, VISITS_VISIBILITY_KEY, usePrivacySettings } from '../use-privacy-settings';

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => usePrivacySettings(), { wrapper });
}

describe('usePrivacySettings', () => {
  beforeEach(() => { saved = { isPrivate: false, customs: {} }; saves.length = 0; });

  it('moves the switch before the server has answered', async () => {
    const { result } = open();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.updateSettings({ is_private: true }));
    await waitFor(() => expect(result.current.isPrivate).toBe(true));
    expect(saves).toHaveLength(1);
    expect(saved.isPrivate).toBe(false);
  });

  it('keeps both when two switches are tapped one after the other', async () => {
    const { result } = open();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.updateSettings({ show_likes: true }));
    await waitFor(() => expect(result.current.showLikes).toBe(true));
    act(() => result.current.updateSettings({ show_visits: true }));
    await waitFor(() => expect(result.current.showVisits).toBe(true));
    // The second waits for the first, then carries both.
    expect(saves).toHaveLength(1);
    await act(async () => { saves[0].done(); });
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(result.current.showVisits).toBe(true);
    await act(async () => { saves[1].done(); });
    await waitFor(() => expect(result.current.isUpdating).toBe(false));
    expect(saved.customs).toMatchObject({ [LIKES_VISIBILITY_KEY]: 'public', [VISITS_VISIBILITY_KEY]: 'public' });
    expect(result.current.showLikes).toBe(true);
  });

  it('goes back when the save fails', async () => {
    const { result } = open();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => result.current.updateSettings({ is_private: true }));
    await waitFor(() => expect(result.current.isPrivate).toBe(true));
    await act(async () => { saves[0].fail(); });
    await waitFor(() => expect(result.current.isPrivate).toBe(false));
  });
});
