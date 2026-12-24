import { beforeEach, describe, expect, it } from 'vitest';
import { hasOAuthSessionCallback, keepPlaceForRedirect, restorePlaceAfterRedirect, SOCIAL_OAUTH_PENDING_KEY } from '../oauth-return';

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
