import { beforeEach, describe, expect, it, vi } from 'vitest';
import { finishOAuthReturn, hasOAuthSessionCallback, keepPlaceForRedirect, restorePlaceAfterRedirect, SOCIAL_OAUTH_PENDING_KEY } from '../oauth-return';

describe('social OAuth redirect', () => {
  it.each([
    ['', ''],
    ['?error=access_denied', ''],
    ['', '#error=access_denied&error_code=access_denied'],
    ['', '#access_token=only-one-token'],
  ])('ignores a return without a session (%s%s)', (search, hash) => {
    expect(hasOAuthSessionCallback(search, hash)).toBe(false);
  });

  it('recognizes a session returned in the fragment', () => {
    expect(hasOAuthSessionCallback('', '#access_token=access&refresh_token=refresh')).toBe(true);
  });
});

describe('the page they left', () => {
  const at = (path: string) => window.history.replaceState(null, '', path);
  const here = () => window.location.pathname + window.location.search + window.location.hash;
  beforeEach(() => {
    sessionStorage.clear();
    at('/');
  });

  const leave = (path: string) => {
    at(path);
    sessionStorage.setItem(SOCIAL_OAUTH_PENDING_KEY, '1');
    keepPlaceForRedirect();
  };

  it('gets its full address back, with the session still to read', () => {
    leave('/link?code=ABCD-1234');
    at('/link#access_token=a&refresh_token=b');
    restorePlaceAfterRedirect();
    expect(here()).toBe('/link?code=ABCD-1234#access_token=a&refresh_token=b');
  });

  it('gets it back after Cancel too', () => {
    leave('/arcade/kings-gambit/online?room=XYZ');
    at('/arcade/kings-gambit/online?error=access_denied');
    restorePlaceAfterRedirect();
    expect(new URLSearchParams(window.location.search).get('room')).toBe('XYZ');
  });

  it('is used once, and only for the same page', () => {
    leave('/link?code=ABCD-1234');
    at('/shorts');
    restorePlaceAfterRedirect();
    expect(here()).toBe('/shorts');
    at('/link');
    restorePlaceAfterRedirect();
    expect(here()).toBe('/link');
  });

  it('leaves an ordinary visit alone', () => {
    leave('/link?code=ABCD-1234');
    sessionStorage.removeItem(SOCIAL_OAUTH_PENDING_KEY);
    at('/link');
    restorePlaceAfterRedirect();
    expect(here()).toBe('/link');
  });
});

describe('a sign-in that came back in the address', () => {
  const session = { access_token: 'a', refresh_token: 'r' };
  const ok = { error: null };
  const bad = { error: { message: 'Failed to fetch' } };

  it('is left to the library when that works', async () => {
    const auth = { initialize: vi.fn(async () => ok), setSession: vi.fn(async () => ok) };
    expect(await finishOAuthReturn(auth, session, 0)).toBeNull();
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it('is put in place again when the first question about it fails', async () => {
    window.history.replaceState(null, '', '/app?room=1#access_token=a&refresh_token=r');
    const auth = { initialize: vi.fn(async () => bad), setSession: vi.fn().mockResolvedValueOnce(bad).mockResolvedValueOnce(ok) };
    expect(await finishOAuthReturn(auth, session, 0)).toBeNull();
    expect(auth.setSession).toHaveBeenCalledTimes(2);
    expect(auth.setSession).toHaveBeenLastCalledWith(session);
    expect(window.location.search + window.location.hash).toBe('?room=1');
  });

  it('says why when it cannot be saved', async () => {
    const auth = { initialize: vi.fn(async () => bad), setSession: vi.fn().mockRejectedValue(new Error('refused')) };
    expect(await finishOAuthReturn(auth, session, 0)).toBe('refused');
  });
});
