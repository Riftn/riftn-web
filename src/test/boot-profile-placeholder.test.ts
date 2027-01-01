import { describe, expect, it, vi } from 'vitest';
import { isPostPagePath } from '@/lib/post-page-path';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROUTE_SEGMENTS, WORKER_ASSET_ROUTES } from '@/lib/reserved-usernames.js';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const viteConfig = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
const MARKER = '__BOOT_ROUTE_SEGMENTS__';

/** The script that picks the boot placeholder, the one sitting right before #root. */
function bootScript(): string {
  const start = html.indexOf('var bootPath');
  const end = html.indexOf('</script>', start);
  expect(start).toBeGreaterThan(-1);
  return 'try {' + html.slice(start, end).replace(/\}\s*catch\s*\(e\)\s*\{\}\s*$/, '} catch (e) { throw e; }');
}

/** Attributes the boot script stamps on <html> for a path. */
function bootAttributes(pathname: string, filled = true): string[] {
  const source = filled
    ? bootScript().replace(MARKER, [...ROUTE_SEGMENTS, ...WORKER_ASSET_ROUTES].join('|'))
    : bootScript();
  const set: string[] = [];
  const document = { documentElement: { setAttribute: (name: string) => { set.push(name); } } };
  new Function('location', 'document', source)({ pathname }, document);
  return set;
}

it('starts every game of the Arcade on the dark of its loading screen', () => {
  for (const path of ['/arcade/gods-eye/', '/arcade/okey', '/arcade/kings-gambit/online']) expect(bootAttributes(path), path).toContain('data-boot-game');
  for (const path of ['/', '/app/explore', '/explore', '/arcade', '/arcade/street']) {
    expect(bootAttributes(path), path).not.toContain('data-boot-game');
  }
});

it('never shows the grey page before the Arcade street', () => {
  const night = (path: string, search = '', list: string | null = null) => {
    vi.stubGlobal('WebGL2RenderingContext', class {});
    vi.stubGlobal('localStorage', { getItem: () => list });
    const set: string[] = [];
    new Function('location', 'document', bootScript().replace(MARKER, 'arcade'))({ pathname: path, search }, { documentElement: { setAttribute: (name: string) => { set.push(name); } } });
    vi.unstubAllGlobals();
    return set.includes('data-boot-night');
  };
  for (const path of ['/arcade', '/arcade/', '/app/arcade', '/arcade/street']) expect(night(path), path).toBe(true);
  for (const path of ['/', '/arcade/smashed', '/explore']) expect(night(path), path).toBe(false);
  expect(night('/arcade', '?view=list')).toBe(false);
  expect(night('/arcade', '', '1')).toBe(false);
  expect(night('/arcade', '?view=street', '1')).toBe(true);
});

describe('profile-shaped first frame', () => {
  it('is picked for riftn.com/<name>', () => {
    for (const path of ['/mike', '/Mike', '/@mike', '/mike/', '/mal.eth']) {
      expect(bootAttributes(path), path).toContain('data-boot-profile');
    }
  });

  it('is not picked for the app\'s own pages, files or deeper paths', () => {
    for (const path of ['/', '/app', '/shorts', '/chat', '/leaderboard', '/explore', '/settings', '/docs/start', '/post/123', '/mike/followers', '/favicon.ico', '/version.json']) {
      expect(bootAttributes(path), path).not.toContain('data-boot-profile');
    }
  });

  it('marks nothing when the build did not fill the page list in', () => {
    expect(bootAttributes('/mike', false)).not.toContain('data-boot-profile');
  });

  it('gets its page list from the build', () => {
    expect(html.split(MARKER).length - 1).toBe(1);
    expect(viteConfig).toContain("const MARKER = '" + MARKER + "'");
    expect(viteConfig).toMatch(/\n\s+bootProfileRoutesPlugin\(\),/);
  });

  it('shows on phones and tablets only, in place of the feed placeholder', () => {
    expect(html).toMatch(/@media \(max-width: 1023px\) \{\s*html\[data-boot-profile\] \.bskel \{ display: none; \}\s*html\[data-boot-profile\] \.bprof \{ display: block; \}\s*\}/);
    expect(html).toMatch(/\.bprof \{ display: none;/);
    expect(html).toContain('<div class="bprof" aria-hidden="true">');
  });
});

describe('post loading before and after the router starts', () => {
  it.each([
    '/app/post/a-readable-title', '/post/123', '/app/video/7/', '/video/7',
    '/newpost/42', '/app/newpost/42', '/posts/123', '/posts/123/b', '/posts/123/b/abc',
  ])('uses the creator row on %s', path => {
    expect(bootAttributes(path)).toEqual(['data-boot-post']);
    expect(isPostPagePath(path)).toBe(true);
  });

  it.each(['/', '/app', '/app/post/7/info', '/post/7/reactions', '/videos', '/guides/music', '/alice'])(
    'keeps the normal loading state on %s', path => {
      expect(bootAttributes(path)).not.toContain('data-boot-post');
      expect(isPostPagePath(path)).toBe(false);
    },
  );
});
