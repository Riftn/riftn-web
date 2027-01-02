import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { UserPreferencesProvider, useUserPreferences } from '@/contexts/UserPreferencesContext';

const state = vi.hoisted(() => ({ wallet: 'alice', read: vi.fn(), write: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ walletAddress: state.wallet, isAuthenticated: !!state.wallet, isLoading: false }),
}));
vi.mock('@/lib/supabase-wallet-client', () => ({ withWalletHeader: (query: unknown) => query }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: state.read }) }),
    upsert: state.write,
  }) },
}));
vi.mock('@/lib/user-language-store', () => ({ LANGUAGE_STORAGE_KEY: 'language', applyResolvedLanguage: vi.fn() }));
vi.mock('@/i18n', () => ({ default: { language: 'en' }, loadLanguage: vi.fn() }));

const mount = () => renderHook(() => useUserPreferences()!, { wrapper: UserPreferencesProvider });
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  state.wallet = 'alice';
  state.read.mockReset().mockResolvedValue({ data: { preferences: {} } });
  state.write.mockReset().mockResolvedValue({});
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('does not redirect a pending save to the next wallet', async () => {
  const view = mount();
  await act(async () => {});
  view.result.current.setPref('layout', 'compact');
  state.wallet = 'bob';
  state.read.mockReturnValueOnce(new Promise(() => {}));
  view.rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(800); });
  expect(state.write).not.toHaveBeenCalled();
});

it('ignores a stale editor callback after switching accounts', async () => {
  const view = mount();
  await act(async () => {});
  const old = view.result.current;
  state.wallet = 'bob';
  view.rerender();
  await act(async () => {});
  old.setPref('layout', 'compact');
  await old.flushPref('other', true);
  expect(state.write).not.toHaveBeenCalled();
  expect(localStorage.getItem('dehub.prefs::bob')).toBe('{}');
});

it('merges early edits with the incoming account before writing', async () => {
  let finish!: (value: unknown) => void;
  state.read.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = mount();
  view.result.current.setPref('layout', 'compact');
  await act(async () => { await vi.advanceTimersByTimeAsync(800); });
  expect(state.write).not.toHaveBeenCalled();
  await act(async () => { finish({ data: { preferences: { layout: 'old', other: true } } }); });
  expect(state.write.mock.calls[0][0]).toEqual({
    wallet_address: 'alice', preferences: { layout: 'compact', other: true },
  });
});

it('retries an unavailable account read before replacing the blob', async () => {
  state.read.mockResolvedValueOnce({ error: new Error('offline') })
    .mockResolvedValueOnce({ data: { preferences: { other: true } } });
  const view = mount();
  await act(async () => {});
  await act(async () => { await view.result.current.flushPref('layout', 'compact'); });
  expect(state.write.mock.calls[0][0].preferences).toEqual({ layout: 'compact', other: true });
});
