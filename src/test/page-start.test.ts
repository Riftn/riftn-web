import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startPage, type PageStart, type PageStartWindow } from '@/boot/page-start';
import { PAGE_CODE } from '@/build/page-list';
import phone from '@/data/page-bones/phone.json';
import { PAGES_ALONE, opensWithoutHome, standsAlone } from '@/lib/home-code-route';
import { takePagePosts } from '@/lib/page-posts';
import { getPeriodCutoff } from '@/lib/topic-period';

const page = (over: Partial<PageStart> = {}): PageStart => ({
  bones: 'explore',
  size: 'phone',
  shapes: { phone: { explore: [412, 900, 1, '10,50,500,20,6,bone;0,90,1000,60,12,card'] } },
  data: ['https://api.dehub.io/api/get_categories'],
  reads: ['https://db.example/rest/v1/rpc/counts?p_since={week}&apikey=k'],
  files: ['/assets/ExplorePage.js'],
  ...over,
});
const asked = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="preload"]')].map((link) => link.href);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-25T23:14:55Z') });
  document.head.innerHTML = '';
  document.body.innerHTML = '<div id="root"><div class="bskel"><p>grey</p></div></div>';
  delete (window as PageStartWindow).__pageShape;
  localStorage.clear();
  history.replaceState(null, '', '/explore');
});
afterEach(() => { vi.useRealTimers(); localStorage.clear(); document.head.innerHTML = ''; document.body.innerHTML = ''; });

describe('a page opened by its own address', () => {
  it('puts its measured shape on the screen and hands over its code', () => {
    expect(startPage(page())).toEqual(['/assets/ExplorePage.js']);
    expect(document.querySelectorAll('#root .page-bones i')).toHaveLength(2);
    expect(document.querySelector('#root [data-pill-skeleton]')).not.toBeNull();
    expect(document.querySelector<HTMLElement>('.bskel p')!.style.visibility).toBe('hidden');
    expect((window as PageStartWindow).__pageShape).toMatchObject({ page: 'explore', path: '/explore' });
  });

  it('draws nothing once the app is there, or for a page without a shape', () => {
    startPage(page({ bones: 'unknown' }));
    document.querySelector('.bskel')!.remove();
    startPage(page());
    expect(document.querySelector('.page-bones')).toBeNull();
  });

  it('asks for a visitor\'s first answers', () => {
    startPage(page());
    expect(asked()).toEqual([
      'https://api.dehub.io/api/get_categories',
      `https://db.example/rest/v1/rpc/counts?p_since=${encodeURIComponent('2026-12-18T23:00:00.000Z')}&apikey=k`,
    ]);
  });

  it('leaves a member\'s own answers to the app, which sends their token', () => {
    localStorage.setItem('dehub_token', 't');
    startPage(page());
    expect(asked()).toHaveLength(1);
    expect(asked()[0]).toContain('db.example');
  });

  it('asks for nothing early with a search in the address or in kids mode', () => {
    history.replaceState(null, '', '/explore?q=music');
    startPage(page());
    history.replaceState(null, '', '/explore');
    localStorage.setItem('dhb_kids_mode', '1');
    startPage(page());
    expect(asked()).toEqual([]);
  });
});

describe('a tab that opens on a list of posts', () => {
  const url = 'https://api.dehub.io/api/feed?page=1&postType=video';
  const post = { tokenId: 7, imageUrl: 'images/7.jpg' };
  const loaded: string[] = [];
  beforeEach(() => {
    loaded.length = 0;
    vi.stubGlobal('Image', class { sizes = ''; srcset = ''; set src(value: string) { loaded.push(value); } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('asks for the first picture as soon as the posts are there, and the feed takes them over once', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ result: [{ tokenId: 6 }, post] }) })));
    startPage(page({ data: [url, `${url}&limit=10`], posts: 'cards', reads: [] }));
    expect(asked()).toEqual([`${url}&limit=10`]);
    expect(takePagePosts(`${url}&limit=10`)).toBeNull();
    expect(await takePagePosts(url)).toEqual({ result: [{ tokenId: 6 }, post] });
    expect(takePagePosts(url)).toBeNull();
    await Promise.resolve();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]).toContain('images/7.jpg');
  });

  it('leaves it to the feed when the answer did not come', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    startPage(page({ data: [url], posts: 'wall' }));
    expect(await takePagePosts(url)).toBeNull();
    expect(loaded).toEqual([]);
  });

  it('asks for nothing with a member signed in', () => {
    const fetching = vi.fn();
    vi.stubGlobal('fetch', fetching);
    localStorage.setItem('dehub_token', 't');
    startPage(page({ data: [url], posts: 'cards', reads: [] }));
    expect(fetching).not.toHaveBeenCalled();
    expect(takePagePosts(url)).toBeNull();
  });
});

describe('the list of pages', () => {
  it('names files that are there', () => {
    for (const { code } of Object.values(PAGE_CODE)) expect(existsSync(`src/${code}`), code).toBe(true);
  });

  it('starts a page outside the frame without the frame and Home', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    for (const name of PAGES_ALONE) {
      expect(PAGE_CODE[name], name).toBeDefined();
      expect(app, name).toMatch(new RegExp(`path="/${name}" element=\\{<HeldPage>`));
      expect(standsAlone(`/${name}`) && opensWithoutHome(`/${name}`), name).toBe(true);
    }
    for (const path of ['/explore', '/app/premium', '/premium/checkout', '/premiumfan', '/']) expect(standsAlone(path), path).toBe(false);
    expect(opensWithoutHome('/premiumfan')).toBe(false);
  });

  it('knows the shape of the pages it names one for', () => {
    for (const [name, { bones }] of Object.entries(PAGE_CODE)) {
      if (bones) expect(Object.keys(phone).some((key) => key.replace('@in', '') === bones), name).toBe(true);
    }
  });
});

it('starts a period of the trending topics on the hour', () => {
  expect(getPeriodCutoff('1w')).toBe('2026-12-18T23:00:00.000Z');
});
