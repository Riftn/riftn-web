import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isAccountOnlyPath } from '@/lib/after-sign-in';

/** The page's first script, as it stands in index.html. */
const script = readFileSync('index.html', 'utf8').match(/<script>\s*(\/\/ Signed out,[\s\S]*?)<\/script>/)![1];
const signInFor = () => (window as Window & { __signInFor?: string }).__signInFor;
const open = (address: string) => {
  window.history.replaceState(null, '', address);
  new Function(script)();
  return location.pathname + location.search + location.hash;
};

const clean = () => {
  localStorage.clear();
  sessionStorage.clear();
  delete (window as Window & { __signInFor?: string }).__signInFor;
};
beforeEach(clean);
afterEach(() => { clean(); vi.resetModules(); window.history.replaceState(null, '', '/'); });

it('starts as Home for somebody signed out, on pages about their own account only', () => {
  for (const path of ['/app/messages', '/messages', '/notifications', '/app/settings/', '/assistant', '/app/wallet', '/affiliate', '/app/bookmarks', '/live-studio']) {
    expect(open(path)).toBe('/');
    expect(signInFor()).toBe(path);
    expect(isAccountOnlyPath(path)).toBe(true);
  }
  // /wallet is a member's handle, the rest are pages of their own.
  for (const path of ['/wallet', '/app', '/app/settings/privacy', '/app/buy', '/maldoteth', '/chat']) expect(open(path)).toBe(path);
});

it('leaves an address with anything behind it alone, and a tab that is under way', () => {
  expect(open('/app/messages?chat=public')).toBe('/app/messages?chat=public');
  expect(open('/app/settings#keys')).toBe('/app/settings#keys');
  sessionStorage.setItem('any', '1');
  expect(open('/app/messages')).toBe('/app/messages');
});

it('leaves whoever may be signed in where they are', () => {
  for (const key of ['sb-abc-auth-token', 'sb-abc-auth-token.0', 'dehub_token', 'dehub_refresh_token', 'dehub_user', 'dehub_wallet', 'dehub_supabase_uid', 'dehub_connection_source', 'dehub_last_session']) {
    localStorage.setItem(key, 'x');
    expect(open('/app/messages')).toBe('/app/messages');
    localStorage.clear();
  }
});

it('asks for the sign-in once the app is there, however long that took', async () => {
  open('/app/messages');
  vi.resetModules();
  const { takeSheetAfterLeave } = await import('@/lib/after-sign-in');
  const later = Date.now() + 60_000;
  vi.spyOn(Date, 'now').mockReturnValue(later);
  expect(takeSheetAfterLeave('/')).toBe('/app/messages');
  expect(takeSheetAfterLeave('/')).toBeNull();
  vi.restoreAllMocks();
});
