import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { screen, waitFor } from '@testing-library/dom';

// ---- Auth: a mutable stand-in we flip between signed in / out --------------
const authState = {
  walletAddress: null as string | null,
  isAuthenticated: false,
  isLoading: false,
};
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => authState }));

// ---- Supabase: the wallet's saved preference blob --------------------------
let serverPrefs: Record<string, unknown> | null = null;

vi.mock('@/integrations/supabase/client', () => {
  const query = () => {
    const q: Record<string, unknown> = {};
    const self = () => q;
    q.select = self;
    q.eq = self;
    q.maybeSingle = self;
    q.upsert = self;
    // Thenable so `await withWalletHeader(query, addr)` resolves.
    q.then = (onFulfilled: (v: unknown) => unknown) =>
      Promise.resolve({
        data: serverPrefs ? { preferences: serverPrefs } : null,
        error: null,
      }).then(onFulfilled);
    return q;
  };
  return { supabase: { from: () => query() } };
});
vi.mock('@/lib/supabase-wallet-client', () => ({
  withWalletHeader: (q: unknown) => q,
}));

vi.mock('@/i18n', () => ({
  default: { language: 'en', changeLanguage: vi.fn() },
  loadLanguage: vi.fn(() => Promise.resolve(true)),
}));

import { UserPreferencesProvider } from '@/contexts/UserPreferencesContext';
import { ThemeProvider, useAppTheme } from '@/contexts/ThemeContext';

const WALLET = '0xAbCdEf0000000000000000000000000000000001';
const MIRROR_KEY = `dehub.prefs::${WALLET.toLowerCase()}`;

function Probe() {
  const { theme, dimLights, themeHues } = useAppTheme();
  return (
    <>
      <span data-testid="theme">{theme}</span>
      <span data-testid="dim">{dimLights ? 'on' : 'off'}</span>
      <span data-testid="hue">{String(themeHues.cosmic)}</span>
    </>
  );
}

function renderApp() {
  return render(
    <UserPreferencesProvider>
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    </UserPreferencesProvider>,
  );
}

function signIn() {
  authState.walletAddress = WALLET;
  authState.isAuthenticated = true;
}

function signOut() {
  authState.walletAddress = null;
  authState.isAuthenticated = false;
}

describe('appearance reset on sign-out', () => {
  beforeEach(() => {
    localStorage.clear();
    // These cover the saved look; keep the Halloween 2026 override out of the way.
    localStorage.setItem('dehub.halloween2026.optOut', '1');
    authState.isLoading = false;
    signOut();
    serverPrefs = null;
  });

  it('restores the default theme on sign-out and brings the saved look back on sign-in', async () => {
    // The wallet has a saved look; the browser is already wearing it.
    serverPrefs = { theme: 'hazy', dimLights: true, themeHues: { cosmic: 200 } };
    localStorage.setItem('dehub.theme', 'hazy');
    localStorage.setItem('dehub.dimLights', '1');
    signIn();

    const { rerender } = renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('hazy'));
    expect(screen.getByTestId('dim').textContent).toBe('on');
    expect(screen.getByTestId('hue').textContent).toBe('200');

    // Sign out → the default look, and the local keys the pre-React inline
    // script in index.html reads are rewritten too.
    signOut();
    rerender(
      <UserPreferencesProvider>
        <ThemeProvider>
          <Probe />
        </ThemeProvider>
      </UserPreferencesProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('system'));
    expect(screen.getByTestId('dim').textContent).toBe('off');
    expect(screen.getByTestId('hue').textContent).toBe('-1');
    expect(localStorage.getItem('dehub.theme')).toBeNull();
    expect(localStorage.getItem('dehub.dimLights')).toBe('0');

    // The account's own copy is untouched, so the look is not lost.
    expect(JSON.parse(localStorage.getItem(MIRROR_KEY) ?? '{}')).toMatchObject({ theme: 'hazy' });

    // Sign back in → the saved look returns.
    signIn();
    rerender(
      <UserPreferencesProvider>
        <ThemeProvider>
          <Probe />
        </ThemeProvider>
      </UserPreferencesProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('hazy'));
    expect(screen.getByTestId('dim').textContent).toBe('on');
  });

  it('resets an appearance context that mounts while signed out', async () => {
    localStorage.setItem('dehub.theme', 'war');
    renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('system'));
    expect(localStorage.getItem('dehub.theme')).toBeNull();
  });

  it('ignores the old implicit Winter default while signed out', async () => {
    localStorage.setItem('dehub.defaultTheme', 'winter');
    renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('system'));
  });

  it.each([null, {}, { theme: null }])('resets a stale pick for an account with %j', async prefs => {
    localStorage.setItem('dehub.theme', 'winter');
    serverPrefs = prefs;
    signIn();
    renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('system'));
    expect(localStorage.getItem('dehub.theme')).toBeNull();
  });

  it.each(['winter', 'christmas'])('restores explicit account choice %s', async theme => {
    serverPrefs = { theme };
    signIn();
    renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('winter'));
    expect(localStorage.getItem('dehub.theme')).toBe('winter');
  });

  it('renders Legacy with storage blocked', () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      renderApp();
      expect(screen.getByTestId('theme').textContent).toBe('system');
    } finally {
      blocked.mockRestore();
    }
  });

  it('leaves the look alone while auth is still resolving', async () => {
    localStorage.setItem('dehub.theme', 'hazy');
    authState.isLoading = true;
    renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('hazy'));
    expect(localStorage.getItem('dehub.theme')).toBe('hazy');
  });

  it('does not reset non-appearance preferences such as language', async () => {
    localStorage.setItem('user-preferred-language', 'es');
    renderApp();
    await waitFor(() => expect(screen.getByTestId('theme').textContent).toBe('system'));
    expect(localStorage.getItem('user-preferred-language')).toBe('es');
  });

  it('draws nothing again when a visitor turns out to be signed out with the usual look', async () => {
    let draws = 0;
    const Count = () => { useAppTheme(); draws++; return null; };
    authState.walletAddress = null;
    authState.isAuthenticated = false;
    authState.isLoading = true;
    const page = () => <UserPreferencesProvider><ThemeProvider><Count /></ThemeProvider></UserPreferencesProvider>;
    const view = render(page());
    const child = draws;
    authState.isLoading = false;
    // Its parent draws again here, which is one draw; the reset must not add another.
    view.rerender(page());
    await waitFor(() => expect(localStorage.getItem('dehub:theme-hues') ?? '{}').toBe('{}'));
    expect(draws - child).toBe(1);
  });
});
