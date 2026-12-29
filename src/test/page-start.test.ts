import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startPage, type PageStart, type PageStartWindow } from '@/boot/page-start';
import { lightsDone } from '@/components/app/arcade/street-lights';
import { PAGE_CODE } from '@/build/page-list';
import { racePosters } from '@/build/arcade-posters.mjs';
import { pictureIn, wordsIn } from '@/build/page-words';
import { listShapes } from '@/data/list-bones';
import phone from '@/data/page-bones/phone.json';
import scene from '@/data/page-bones/scene-phone.json';
import { PAGES_ALONE, opensWithoutHome, standsAlone } from '@/lib/home-code-route';
import english from '@/i18n/locales/en.json';
import type { BonesSize, PageShapes } from '@/lib/page-bones-look';
import { ownAnswer, takePagePosts, takePageRow } from '@/lib/page-posts';
import { getPeriodCutoff } from '@/lib/topic-period';
import { TV_APP_COPY } from '@/lib/tv-app-copy';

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
afterEach(() => { vi.useRealTimers(); delete document.documentElement.dataset.theme; localStorage.clear(); document.head.innerHTML = ''; document.body.innerHTML = ''; });

describe('a page opened by its own address', () => {
  it('puts its measured shape on the screen and hands over its code', () => {
    expect(startPage(page())).toEqual(['/assets/ExplorePage.js']);
    expect(document.querySelectorAll('#root .page-bones i')).toHaveLength(2);
    expect(document.querySelector('#root [data-pill-skeleton]')).not.toBeNull();
    expect(document.querySelector<HTMLElement>('.bskel p')!.style.visibility).toBe('hidden');
    expect((window as PageStartWindow).__pageShape).toMatchObject({ page: 'explore', path: '/explore' });
  });

  it('has its headings as words in English, and as grey bars in any other language', () => {
    const words = { phone: { 0: ['Trending', '700 17px/21px', '58px', 50] } } satisfies PageStart['words'];
    document.documentElement.dataset.theme = 'system';
    startPage(page({ words }));
    const heading = document.querySelector<HTMLElement>('.page-bones b')!;
    expect(heading.textContent).toBe('Trending');
    expect(heading.getAttribute('style')).toMatch(/top:50px;left:58px.*700 17px\/21px/);
    expect(document.querySelectorAll('.page-bones i')).toHaveLength(1);
    document.querySelector('.page-bones')!.parentElement!.remove();
    localStorage.setItem('user-preferred-language', 'tr');
    startPage(page({ words }));
    expect(document.querySelector('.page-bones b')).toBeNull();
    expect(document.querySelectorAll('.page-bones i')).toHaveLength(2);
  });

  it('draws nothing once the app is there, or for a page without a shape', () => {
    startPage(page({ bones: 'unknown' }));
    document.querySelector('.bskel')!.remove();
    startPage(page());
    expect(document.querySelector('.page-bones')).toBeNull();
  });

  it('draws a member\'s chats, but not for a visitor or over a link to one chat', () => {
    const chats = page({ bones: 'messages', shapes: { phone: listShapes('phone') }, data: [], reads: [] });
    startPage(chats);
    expect(document.querySelector('.page-bones')).toBeNull();
    localStorage.setItem('dehub_token', 't');
    history.replaceState(null, '', '/app/messages?conversation=c1');
    startPage(chats);
    expect(document.querySelector('.page-bones')).toBeNull();
    history.replaceState(null, '', '/app/messages');
    startPage(chats);
    expect(document.querySelectorAll('.page-bones[data-inbox-skeleton] i').length).toBeGreaterThan(30);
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

  it('asks as usual for an address that only says who sent the visitor', () => {
    for (const search of ['?ref=CODE', '?hl=tr', '?utm_source=x&fbclid=1']) {
      document.head.innerHTML = '';
      history.replaceState(null, '', `/explore${search}`);
      startPage(page());
      expect(asked()).toHaveLength(2);
    }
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

describe('a page that opens over the whole screen for a member', () => {
  const mine = 'https://api.dehub.io/api/post-stats/year?year=2026&tz={tz}';
  const url = mine.replace('{tz}', encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'));
  const wrapup = page({ bones: 'explore', data: [], reads: [], opens: { look: '<i></i>', files: ['/assets/StoryViewer.js'], fonts: ['/fonts/mono.woff2'], mine } });
  const signIn = (until: number) => {
    localStorage.setItem('dehub_token', 't');
    localStorage.setItem('dehub_token_expires_at', String(until));
    localStorage.setItem('dehub_user', JSON.stringify({ address: '0x1', avatarImageUrl: 'avatars/0x1.jpg' }));
  };
  const answering = vi.fn(async (..._ask: [string, RequestInit]) => ({ ok: true, json: async () => ({ result: { year: 2026 } }) }));
  beforeEach(() => { answering.mockClear(); vi.stubGlobal('fetch', answering); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('opens on their face, with the code and the answer that are theirs', async () => {
    signIn(Date.now() + 3_600_000);
    expect(startPage(wrapup)).toEqual(['/assets/StoryViewer.js']);
    expect(document.querySelector<HTMLImageElement>('#root [data-early] img')!.src).toContain('0x1.jpg');
    expect(document.querySelector('.page-bones')).toBeNull();
    expect(asked()).toEqual([expect.stringContaining('/fonts/mono.woff2')]);
    expect(answering).toHaveBeenCalledTimes(1);
    expect(answering.mock.calls[0][0]).toBe(url);
    expect(answering.mock.calls[0][1].headers).toMatchObject({ Authorization: 'Bearer t' });
    expect(await takePagePosts(ownAnswer(url))).toEqual({ result: { year: 2026 } });
  });

  it('never hands the answer to another account', () => {
    signIn(Date.now() + 3_600_000);
    startPage(wrapup);
    localStorage.setItem('dehub_token', 'someone else');
    expect(takePagePosts(ownAnswer(url))).toBeNull();
  });

  it('leaves the answer to the app when the token is about to run out', () => {
    signIn(Date.now() + 5_000);
    startPage(wrapup);
    expect(answering).not.toHaveBeenCalled();
    expect(document.querySelector('#root [data-early]')).not.toBeNull();
  });

  it('is an ordinary page for a visitor', () => {
    expect(startPage(wrapup)).toEqual(['/assets/ExplorePage.js']);
    expect(answering).not.toHaveBeenCalled();
    expect(document.querySelector('#root .page-bones')).not.toBeNull();
    expect(document.querySelector('[data-early]')).toBeNull();
  });
});

describe('the list of pages', () => {
  it('names files that are there', async () => {
    const covers = await racePosters('public/arcade/smashed-action.png');
    for (const { code, opens, night, picture } of Object.values(PAGE_CODE)) {
      for (const file of [code, ...opens?.code ?? [], ...night?.code ?? []]) expect(existsSync(`src/${file}`), file).toBe(true);
      for (const file of [...opens?.fonts ?? [], ...night?.pictures ?? [], ...picture ? [picture] : []]) {
        expect(covers.has(file) || existsSync(`public${file}`), file).toBe(true);
      }
    }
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
    const known = [...Object.keys(phone), ...Object.keys(listShapes('phone'))];
    for (const [name, { bones }] of Object.entries(PAGE_CODE)) {
      if (bones) expect(known.some((key) => key.replace('@in', '') === bones), name).toBe(true);
    }
  });
});

it('starts a period of the trending topics on the hour', () => {
  expect(getPeriodCutoff('1w')).toBe('2026-12-18T23:00:00.000Z');
});

describe('the one row a page is about', () => {
  const row = 'https://db.example/rest/v1/audio_spaces?select=*&short_id=eq.{id}&apikey=k';
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [{ short_id: 60 }] }))));
  afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

  it('is asked for by the last part of the address', async () => {
    window.history.replaceState(null, '', '/stages/60/');
    startPage(page({ row }));
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe(row.replace('{id}', '60'));
    await expect(takePageRow()).resolves.toEqual({ short_id: 60 });
  });

  it('is left to the app for a member, whose own sign-in may show more', () => {
    window.history.replaceState(null, '', '/stages/60');
    localStorage.setItem('sb-abc-auth-token', '{}');
    startPage(page({ row }));
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('a page with its own words and picture from the start', () => {
  const tvApp = (name: BonesSize, shapes: PageShapes) => page({
    bones: 'tv-app', shapes: { [name]: shapes }, data: [], reads: [],
    words: { [name]: wordsIn(shapes['tv-app'], PAGE_CODE['tv-app'].words!) },
    picture: { [name]: pictureIn(shapes['tv-app'], PAGE_CODE['tv-app'].picture!) },
  });
  beforeEach(() => { document.documentElement.dataset.theme = 'system'; });

  it('puts a paragraph in place of all its lines, and the picture where the page has it', () => {
    const shapes = phone as unknown as PageShapes;
    startPage(tvApp('phone', shapes));
    const [heading, paragraph] = document.querySelectorAll<HTMLElement>('.page-bones b');
    expect(heading.textContent).toBe('Riftn on your TV');
    expect(paragraph.textContent).toMatch(/^Videos, Shorts.*to watch\.$/);
    expect(paragraph.style.whiteSpace).toBe('normal');
    expect([paragraph.style.left, paragraph.style.right]).toEqual(['16px', '16px']);
    const picture = document.querySelector<HTMLImageElement>('.page-bones img')!;
    expect(picture.getAttribute('src')).toBe('/tv-app/live.webp');
    expect(picture.getAttribute('style')).toContain('top:181px;left:16px;width:calc(100% - 32px)');
    // The heading, the three lines and the picture took the place of five bars.
    expect(document.querySelectorAll('.page-bones i')).toHaveLength(shapes['tv-app'][3].split(';').length - 5);
  });

  it('keeps the picture for a reader of another language', () => {
    localStorage.setItem('user-preferred-language', 'tr');
    startPage(tvApp('phone', phone as unknown as PageShapes));
    expect(document.querySelector('.page-bones b')).toBeNull();
    expect(document.querySelector('.page-bones img')).not.toBeNull();
  });

  it('says what the page says', () => {
    const said = (name: string) => PAGE_CODE[name].words!.map(({ text }) => text);
    expect([...new Set(said('tv-app'))]).toEqual([TV_APP_COPY.heading, TV_APP_COPY.intro]);
    expect([...new Set(said('converter'))]).toEqual([english.converter.copyrightNote]);
  });
});

describe('the Arcade street before the app is there', () => {
  const street = page({ bones: 'arcade', reads: [], night: { files: ['/assets/ArcadeStreet.js'], pictures: ['/arcade/a.w640.webp'] } });
  const upright = (matches: (query: string) => boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches(query) }));
  beforeEach(() => {
    vi.stubGlobal('WebGL2RenderingContext', class {});
    upright(() => true);
    history.replaceState(null, '', '/arcade');
  });
  afterEach(() => { lightsDone(); vi.unstubAllGlobals(); sessionStorage.clear(); delete (window as { ReactNativeWebView?: unknown }).ReactNativeWebView; });
  const night = () => document.querySelector<HTMLElement>('#root [data-early]');

  it('stands there unlit, with its code and first pictures on their way', () => {
    expect(startPage(street)).toEqual(['/assets/ArcadeStreet.js']);
    expect(night()?.querySelector('img')?.getAttribute('src')).toBe('/arcade/street-tall.webp');
    expect(night()?.textContent).toBe('Arcade');
    expect(asked().at(-1)).toContain('/arcade/a.w640.webp');
    expect(document.querySelector('.page-bones')).toBeNull();
  });

  it('asks for the answers with a view in the address too', () => {
    history.replaceState(null, '', '/arcade?view=street');
    startPage(street);
    expect(asked()[0]).toContain('get_categories');
  });

  it('has a wide picture for a wide screen, with every light to come on', () => {
    upright((query) => query.includes('pointer'));
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: vi.fn() });
    try {
      startPage(street);
      const pictures = [...night()!.querySelectorAll('img')];
      expect(new Set(pictures.map((one) => one.getAttribute('src')))).toEqual(new Set([
        '/arcade/street-wide.webp', '/arcade/signs/smashed.svg', '/arcade/signs/last-chad-standing.svg',
      ]));
      expect(night()!.querySelectorAll('img[data-hall]')).toHaveLength(1);
      expect(night()!.querySelectorAll('[data-cabinet]')).toHaveLength(10);
      expect(night()!.querySelectorAll('[data-strand]')).toHaveLength(3);
      expect(night()!.querySelectorAll('[data-bulb]')).toHaveLength(41 + 25 + 17);
      expect(night()!.querySelectorAll('canvas')).toHaveLength(2);
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, 'animate', original);
      else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
    }
  });

  it('tells the phone app when there is something to see, and leaves the name to it', () => {
    const postMessage = vi.fn();
    (window as { ReactNativeWebView?: unknown }).ReactNativeWebView = { postMessage };
    startPage(street);
    expect(night()?.textContent).toBe('');
    expect(postMessage).not.toHaveBeenCalled();
    // The moon is ready before the still has come over the network.
    expect(night()!.querySelector('canvas')).not.toBeNull();
    vi.advanceTimersByTime(32);
    expect(postMessage).toHaveBeenCalledWith('arcade:lights');
  });

  it('is only dark where the square is left out', () => {
    history.replaceState(null, '', '/arcade/street?without=square');
    startPage(street);
    expect(night()?.querySelector('img')).toBeNull();
  });

  it.each([
    ['chose the list', () => localStorage.setItem('riftn.arcade.list', '1')],
    ['opens a link to the list', () => history.replaceState(null, '', '/arcade?view=list')],
    ['has no 3D', () => vi.stubGlobal('WebGL2RenderingContext', undefined) && Reflect.deleteProperty(window, 'WebGL2RenderingContext')],
  ])('is the list for whoever %s', (_, choose) => {
    choose();
    expect(startPage(street)).toEqual(['/assets/ExplorePage.js']);
    expect(night()).toBeNull();
  });
});

describe('headings that are words from the start', () => {
  // Measured again with other words or another size? Then page-list.ts has to follow.
  const looks: Record<string, PageShapes> = { phone, scene } as never;
  it.each(Object.entries(PAGE_CODE).filter(([, { words }]) => words))('%s has a measured line for each', (name, { bones = name, words }) => {
    for (const shapes of Object.values(looks)) {
      const found = Object.values(wordsIn(shapes[bones], words!)).flatMap((word) => word?.[0] ?? []);
      expect(found.sort()).toEqual([...new Set(words!.map(({ text }) => text))].sort());
    }
  });
});
