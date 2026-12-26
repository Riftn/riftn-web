import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LATE_PROFILE, askProfileDetails, defaultCover, firstProfileSeed, startProfile, takeFirstProfile, type ProfileWindow } from '@/boot/first-profile';
import { defaultCoverFiles } from '@/build/default-covers';
import { getDefaultBanner } from '@/components/app/profile/ProfileConstants';
import { DEFAULT_BANNER_COUNT } from '@/lib/default-banner';
import { takePagePosts } from '@/lib/page-posts';

const person = { address: '0xabc', username: 'sandy', displayName: 'Sandy', avatarImageUrl: 'statics/avatars/0xabc.jpg', coverImageUrl: 'statics/covers/0xabc.jpg' };
const w = window as ProfileWindow;
const settle = () => new Promise(done => setTimeout(done, 10));
let request: ReturnType<typeof vi.fn>;

function open(answer: unknown = { result: person }, viewer: string | null = null) {
  document.body.innerHTML = '<div id="root"><div class="bprof"><div class="bprof-card"><i class="bprof-cover"></i><i class="bprof-avatar"></i><i class="bprof-name"></i><i class="bprof-handle"></i><i class="bprof-line"></i><i class="bprof-line"></i></div></div></div>';
  request = vi.fn(async () => ({ ok: true, json: async () => answer }));
  vi.stubGlobal('fetch', request);
  const drawn = vi.fn();
  startProfile(w, viewer, drawn);
  return drawn;
}
const name = () => document.querySelector('.bprof-name')!.textContent;

beforeEach(() => { localStorage.clear(); history.replaceState(null, '', '/Sandy'); });
afterEach(() => { vi.unstubAllGlobals(); w.__firstProfile__ = undefined; history.replaceState(null, '', '/'); });

it('shows the cover, photo and name, and hands the same to the app', async () => {
  const drawn = open();
  expect(request.mock.calls[0][0]).toBe('https://api.dehub.io/api/account_info/Sandy');
  await settle();
  expect(name()).toBe('Sandy');
  expect(document.querySelector('.bprof-handle')!.textContent).toBe('@sandy');
  const cover = document.querySelector<HTMLImageElement>('img.bprof-cover')!;
  expect(cover.src).toContain('covers/');
  expect(drawn).toHaveBeenCalledWith(cover);
  expect(firstProfileSeed()).toMatchObject({ name: 'Sandy', handle: '@sandy' });
  history.replaceState(null, '', '/someone-else');
  expect(firstProfileSeed()).toBeUndefined();
});

it('shows what the person wrote about themselves in full', async () => {
  open({ result: { ...person, aboutMe: ' Sailor.\nLighthouses, mostly. ' } });
  await settle();
  const lines = document.querySelectorAll('.bprof-line');
  expect([...lines].map(line => line.textContent)).toEqual(['Sailor.\nLighthouses, mostly.']);
  expect(firstProfileSeed()?.bio).toContain('Sailor.');
});

it('answers the app once, and only for the same person and sign-in', async () => {
  open({ result: person }, '0xme');
  expect(request.mock.calls[0][0]).toMatch(/\?address=0xme$/);
  expect(await takeFirstProfile('other', '0xMe', false)).toBeNull();
  expect(await takeFirstProfile('Sandy', undefined, false)).toBeNull();
  expect(await takeFirstProfile('Sandy', '0xMe', true)).toBeNull();
  expect(await takeFirstProfile('Sandy', '0xMe', false)).toEqual({ result: person });
  expect(await takeFirstProfile('Sandy', '0xMe', false)).toBeNull();
});

it('shows a profile seen before at once', () => {
  localStorage.setItem('dehub-profile-cache:Sandy', JSON.stringify({ v: 1, t: Date.now(), data: { name: 'Sandy K', handle: '@sandy' } }));
  open();
  expect(name()).toBe('Sandy K');
});

it.each([['someone who blocked you', { ...person, blockedYou: true }], ['a banned account', { ...person, isBanned: true }], ['nobody', {}]])(
  'keeps the grey shape for %s', async (_, user) => {
    const drawn = open({ result: user });
    await settle();
    expect(name()).toBe('');
    expect(drawn).toHaveBeenCalledWith(undefined);
  });

it('asks nothing while the sign-in has to be renewed first', () => {
  localStorage.setItem('dehub_token', 'x');
  localStorage.setItem('dehub_token_expires_at', String(Date.now() - 1));
  const drawn = open();
  expect(request).not.toHaveBeenCalled();
  expect(drawn).toHaveBeenCalled();
});

it('draws a member what everybody sees, while the sign-in is renewed', async () => {
  localStorage.setItem('dehub_token', 'x');
  localStorage.setItem('dehub_token_expires_at', String(Date.now() - 1));
  w.__firstAnswer = (path, drawing) => (drawing && path === 'account_info/Sandy' ? Promise.resolve({ result: person }) : null);
  open(undefined, '0xme');
  await settle();
  expect(name()).toBe('Sandy');
  expect(request).not.toHaveBeenCalled();
  // The app asks for its own answer: this one says nothing about the member.
  expect(await takeFirstProfile('Sandy', '0xme', true)).toBeNull();
  localStorage.setItem('dehub.firstPosts', JSON.stringify({ at: Date.now(), viewer: '0xme', hidden: [person.address], rows: [] }));
  open(undefined, '0xme');
  await settle();
  expect(name()).toBe('');
  w.__firstAnswer = undefined;
});

describe('when our server gives no answer', () => {
  /** The edge sends its older copy with the end of the page. `answer` is the server's own, when it comes after all. */
  const wait = () => {
    let noAnswer!: () => void;
    let answer!: (value: unknown) => void;
    const sent = new Promise<unknown>(done => { noAnswer = () => { w.__lastAnswers = { 'account_info/Sandy': { result: person } }; done(null); }; });
    w.__firstAnswer = () => sent;
    const drawn = open(new Promise(done => { answer = done; }));
    return { drawn, noAnswer, answer };
  };
  afterEach(() => { w.__firstAnswer = undefined; w.__lastAnswers = undefined; });

  it('shows the profile as it was a while ago, and hands the app no answer from that', async () => {
    const { drawn, noAnswer, answer } = wait();
    await settle();
    expect(name()).toBe('');
    noAnswer();
    await settle();
    expect(name()).toBe('Sandy');
    const taken = takeFirstProfile('Sandy', undefined, false);
    expect(await Promise.race([taken, settle().then(() => 'still asking')])).toBe('still asking');
    answer({ result: { ...person, displayName: 'Sandra' } });
    await settle();
    expect(name()).toBe('Sandra');
    expect(await taken).toMatchObject({ result: { displayName: 'Sandra' } });
    expect(drawn).toHaveBeenCalledTimes(1);
  });

  it.each([['blocked you', { ...person, blockedYou: true }], ['was banned', { ...person, isBanned: true }]])(
    'takes it away again when the person %s since', async (_, user) => {
      const { noAnswer, answer } = wait();
      noAnswer();
      await settle();
      expect(name()).toBe('Sandy');
      answer({ result: user });
      await settle();
      expect(name()).toBe('');
      expect(firstProfileSeed()).toBeUndefined();
    });

  it('tells the app\'s own grey profile, which is up by then', async () => {
    const { noAnswer, answer } = wait();
    const seeds: unknown[] = [];
    const look = () => seeds.push(firstProfileSeed()?.name);
    window.addEventListener(LATE_PROFILE, look);
    document.getElementById('root')!.replaceChildren();
    noAnswer();
    await settle();
    answer({ result: { ...person, isBanned: true } });
    await settle();
    window.removeEventListener(LATE_PROFILE, look);
    expect(seeds).toEqual(['Sandy', undefined]);
  });

  it('takes it away when there is no such profile any more', async () => {
    const { noAnswer } = wait();
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }));
    noAnswer();
    await settle();
    expect(name()).toBe('');
    expect(await takeFirstProfile('Sandy', undefined, false)).toBeNull();
  });
});

it('gives a person without a cover the one the app has for them', async () => {
  const files = Array.from({ length: DEFAULT_BANNER_COUNT }, (_, i) => `assets/default-banner-${i + 1}.webp`);
  const wallets = Array.from({ length: 40 }, (_, i) => '0xAb' + i);
  for (const wallet of wallets) expect(getDefaultBanner(wallet)).toContain(defaultCover(wallet, files.join(' '))!.replace('/assets/', '/banners/'));
  expect(new Set(wallets.map(wallet => defaultCover(wallet, files.join(' ')))).size).toBeGreaterThan(5);
  // Without the build's file names, as in development, the place stays grey.
  expect(defaultCover('0xabc')).toBeUndefined();
});

it('takes the covers from the build in the order the app counts them', () => {
  const bundle = Object.fromEntries(Array.from({ length: DEFAULT_BANNER_COUNT }, (_, i) => i + 1).reverse()
    .map(n => [`assets/default-banner-${n}-x.webp`, { fileName: `assets/default-banner-${n}-x.webp`, originalFileNames: [`src/assets/banners/default-banner-${n}.webp`] }]));
  expect(defaultCoverFiles(bundle)[0]).toBe('assets/default-banner-1-x.webp');
  expect(defaultCoverFiles(bundle).at(-1)).toBe(`assets/default-banner-${DEFAULT_BANNER_COUNT}-x.webp`);
  expect(() => defaultCoverFiles({})).toThrow('default cover 1');
});

describe('what the page needs next', () => {
  const seed = { walletAddress: '0xAbC', hasCustomOrder: true };
  const feed = 'https://api.dehub.io/api/feed?page=1&limit=10&minter=0xAbC&sortBy=custom&sortOrder=desc&status=all';
  const asked = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel=preload]')].map((link) => link.href);
  beforeEach(() => {
    document.head.innerHTML = '';
    request = vi.fn(async () => ({ ok: true, json: async () => ({ result: [{ tokenId: 5 }] }) }));
    vi.stubGlobal('fetch', request);
  });

  it('asks as the page does, and hands the posts to the feed', async () => {
    expect(await askProfileDetails(seed, null, 'https://db.co key')).toEqual([{ tokenId: 5 }]);
    expect(request.mock.calls.map(([url]) => url)).toEqual([feed]);
    expect(asked()).toEqual([
      'https://api.dehub.io/api/profile_counts/0xAbC',
      'https://api.dehub.io/api/users/0xAbC/milestones',
      'https://api.dehub.io/api/live-overlay/creator/0xAbC/pet',
      'https://api.dehub.io/api/stories/highlights/of/0xabc',
      'https://db.co/rest/v1/pinned_communities?select=*%2Ccommunities%28*%29&wallet_address=eq.0xabc&order=display_order.asc&apikey=key',
    ]);
    expect(await takePagePosts(feed)).toEqual({ result: [{ tokenId: 5 }] });
  });

  it('leaves the posts out when another tab opens first', () => {
    askProfileDetails({ ...seed, customs: { defaultProfileTab: 'videos' } }, null, '');
    history.replaceState(null, '', '/Sandy?ref=x&tab=music');
    askProfileDetails(seed, null, '');
    expect(request).not.toHaveBeenCalled();
    expect(asked()).toHaveLength(8);
  });

  it('leaves a member to the app, whose requests carry their sign-in', () => {
    askProfileDetails(seed, '0xme', '');
    localStorage.setItem('dehub_token', 'x');
    askProfileDetails(seed, null, '');
    expect([...request.mock.calls, ...asked()]).toEqual([]);
  });
});
