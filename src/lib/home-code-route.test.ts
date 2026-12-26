import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PAGES_WITHOUT_HOME, opensWithoutHome } from './home-code-route';

describe('pages that open without the Home feed code', () => {
  it('keeps Home, posts, profiles and unknown addresses on the full load', () => {
    for (const path of ['/', '/app', '/videos', '/images', '/shorts', '/app/post/2008', '/post/2008', '/sggame', '/wallet', '/app/buy', '/app/profile', '/tvshows', '/app/tvx']) {
      expect(opensWithoutHome(path), path).toBe(false);
    }
  });

  it('lets the standalone app pages start without it', () => {
    for (const path of ['/app/messages', '/messages', '/app/messages/', '/app/settings/privacy', '/app/wallet', '/tv', '/app/tv', '/build', '/advertise', '/explore', '/app/notifications', '/arcade', '/events', '/app/communities', '/top-100', '/books', '/app/friends', '/christmasjackpot', '/packs', '/dex']) {
      expect(opensWithoutHome(path), path).toBe(true);
    }
  });

  it('opens a wrap up without it, whatever the link in front', () => {
    for (const path of ['/MEa9kQETHjdbTnMJrx/2026wrapup', '/someone/2026wrapup/']) expect(opensWithoutHome(path), path).toBe(true);
    for (const path of ['/2026wrapup', '/someone/2026wrapup/more', '/someone/followers']) expect(opensWithoutHome(path), path).toBe(false);
  });

  it('only names addresses the page cache really serves as their own page', () => {
    const source = readFileSync('src/components/app/PersistentPageCache.tsx', 'utf8');
    const served = new Set<string>();
    for (const row of source.matchAll(/\{ key: '([^']+)', path: (\[[^\]]+\]|'[^']+')/g)) {
      if (row[1] === 'home') continue;
      for (const path of row[2].matchAll(/'([^']+)'/g)) served.add(path[1]);
    }
    expect(served.size).toBeGreaterThan(30);
    for (const path of ['/app/messages', '/messages', '/app/wallet', '/tv', '/build', '/stats', '/app/jobs', '/live-studio', '/app/stake']) {
      expect(served.has(path), path).toBe(true);
      expect(opensWithoutHome(path), path).toBe(true);
    }
    // Every listed page must be one the cache serves as its own page, or have a route of its own that draws
    // a page (not a redirect), or Home would be skipped where it is needed.
    const routes = readFileSync('src/App.tsx', 'utf8');
    const ownRoute = new Set([...routes.matchAll(/<Route path="\/?([a-z][a-z\d-]*)" element=\{<(?:HeldPage|Suspense)\b[^\n]*?><[A-Z]\w*Page \/>/g)].map((row) => row[1]));
    expect(ownRoute.has('jackpot')).toBe(false);
    for (const page of PAGES_WITHOUT_HOME) expect(served.has(`/app/${page}`) || ownRoute.has(page), page).toBe(true);
    expect(served.has('/wallet')).toBe(false);
    for (const home of ['/', '/app', '/videos', '/images', '/shorts']) expect(served.has(home)).toBe(false);
  });
});
