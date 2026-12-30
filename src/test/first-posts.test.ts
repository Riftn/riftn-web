import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { Fragment, createElement } from 'react';
import { LINK_SIGN, firstPostCard, firstPostCards, type FeedRow } from '@/boot/first-post-card';
import { peekLinkPreview, previewedLinkUrl } from '@/lib/api/link-preview';
import { firstLinkOf } from '../../CLOUDFLARE_WORKER_SEO.js';
import { FIRST_POSTS_KEY, hasFreshRows, readFirstPosts } from '@/boot/first-posts-record';
import { startFirstPosts } from '@/boot/first-posts';
import { useDrawnPost } from '@/components/app/feeds/FirstPostBones';
import { mapToImagePost, mapToTextPost, mapToVideoItem, type UnifiedFeedItem } from '@/hooks/use-unified-feed';
import { COMIC_FOILS } from '@/lib/comic-look';
import { drawnLive, opensLiveRoom } from '@/lib/live-room-route';
import { buildImageUrl, cdnImage, deviceWidth, livePhonePicture } from '@/lib/media-url';
import { forgetFirstPosts, saveFirstPosts } from '@/lib/save-first-posts';

let next = 100;
const row = (extra: FeedRow): FeedRow => {
  const id = next++;
  return {
    tokenId: id, minter: '0x' + String(id).padStart(40, 'a'), minterUsername: 'person' + id, minterDisplayName: 'Person ' + id,
    minterAvatarUrl: `statics/avatars/0x${id}.jpg`, postType: 'feed-simple', name: 'Morning', description: 'Coffee first,\nthen the news.',
    createdAt: new Date().toISOString(), views: 1, commentCount: 0, ...extra,
  };
};
const video = (extra: FeedRow = {}) => row({ postType: 'video', imageUrl: 'images/1.jpg', videoInfo: { w: 1920, h: 1080 }, ...extra });
const photo = (extra: FeedRow = {}) => row({
  postType: 'feed-images', imageUrls: ['feed-images/a.jpg'], imageSizes: [{ f: 'a.jpg', w: 1600, h: 900 }], name: '', ...extra,
});

function phone(matches = true) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: /max-width/.test(query) ? matches : !matches, media: query, addEventListener() {}, removeEventListener() {} }));
}

beforeEach(() => { phone(); localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('frames a comic in the colours of comic.css', () => {
  const css = readFileSync('src/styles/comic.css', 'utf8');
  for (const [name, colours] of Object.entries(COMIC_FOILS)) {
    const start = name === 'gold' ? '[data-comic] {' : css.includes(`[data-comic-border="${name}"] {`) ? `[data-comic-border="${name}"] {` : `html[data-theme="${name}"] [data-comic] {`;
    const rule = css.slice(css.indexOf(start), css.indexOf('}', css.indexOf(start)));
    expect(['--foil-a', '--foil-b', '--foil-c', '--comic-face'].map(key => rule.match(new RegExp(key + ': ([^;]+);'))?.[1]).join(' '), name).toBe(colours);
  }
});

describe('a drawn card says what the real card says', () => {
  it('for a video', () => {
    const item = video({ name: 'Harbour at dawn', description: 'First ferry out.' });
    const card = firstPostCard(item)!;
    const real = mapToVideoItem(item as UnifiedFeedItem, 0);
    expect(card).toMatchObject({ id: real.id, name: real.channel, avatar: real.channelAvatar, title: real.title, body: real.description });
  });

  it('for a live, on air or over: the frame it saved, in the shape it was sent', () => {
    const live = { startedAt: '2026-12-25T21:11:26.643Z', thumbnail: 'live/thumbnails/a-2.jpg', frameSize: { w: 1280, h: 2276 } };
    for (const stream of [{ ...live, status: 'LIVE', isActive: true }, { ...live, status: 'ENDED', endedAt: '2026-12-25T23:21:07.050Z', recording: { size: { w: 1280, h: 720 } } }]) {
      const item = video({ postType: 'live', imageUrl: 'live/thumbnails/a-1.jpg', stream });
      const card = firstPostCard(item)!;
      const real = mapToVideoItem(item as UnifiedFeedItem, 0);
      expect(card.media!.src).toBe(cdnImage(real.thumbnail!, { width: deviceWidth(360) }));
      expect(card.media!.ratio).toBeCloseTo(real.storedAspect!);
      expect(card.openEnd).toBe(false);
    }
  });

  it('for a video from before posts had a kind', () => {
    const old = video({ postType: undefined, videoUrl: 'streams/video/1', videoExt: 'mp4' });
    const { id, ...card } = firstPostCard({ ...old, postType: 'video' })!;
    expect(firstPostCard(old)).toEqual({ id, ...card });
    expect(card).toMatchObject({ kind: 'video', media: { ratio: 1920 / 1080 } });
  });

  it('for a photo', () => {
    const item = photo({ description: 'Snow at last [soundtrack:x|y]' });
    const card = firstPostCard(item)!;
    const real = mapToImagePost(item as UnifiedFeedItem, 0);
    expect(card).toMatchObject({ id: real.id, name: real.username, avatar: real.avatar, title: real.title ?? '', body: real.description });
    expect(card.media?.src).toBe(real.image);
  });

  it('for a comic', () => {
    const item = photo({ layout: 'comic', name: 'Cigarette', imageUrls: ['feed-images/a.jpg', 'feed-images/b.jpg'], mediaCaptions: ['An encounter', ''], comicBorder: 'bronze' });
    const card = firstPostCard(item)!;
    const real = mapToImagePost(item as UnifiedFeedItem, 0);
    expect(card.comic).toMatchObject({ name: real.title, pages: 2, caption: real.mediaCaptions?.[0], face: '#170f0a' });
    expect(card.media).toEqual({ src: cdnImage(real.imageUrls?.[0] ?? real.image, { width: 720 }), ratio: 1.5 });
  });

  it('for words', () => {
    const item = row({ name: 'Coffee first,', description: 'Coffee first,\nthen the news.' });
    const card = firstPostCard(item)!;
    const real = mapToTextPost(item as UnifiedFeedItem, 0);
    expect(card).toMatchObject({ id: real.id, name: real.author.name, avatar: real.author.avatarSeed, title: real.title ?? '' });
    expect(real.content).toContain(card.body);
  });
});

describe('what a drawn card leaves to the app', () => {
  it.each([
    ['locked', { streamInfo: { isLockContent: true } }],
    ['paid', { streamInfo: { isPayPerView: true } }],
    ['behind a warning', { spoilerText: 'Spoilers' }],
    ['for followers', { visibility: 'followers' }],
    ['a private live', { postType: 'live', stream: { startedAt: 'x', thumbnail: 'live/thumbnails/a.jpg', frameSize: { w: 16, h: 9 }, privateLive: { status: 'none' } } }],
  ])('the picture and words of a post that is %s', (_, extra) => {
    const card = firstPostCard(video(extra))!;
    expect(card.media).toBeUndefined();
    expect(card).toMatchObject({ title: '', body: null });
  });

  it('words that turn into a coin card or one of our own', () => {
    expect(firstPostCard(row({ name: '', description: 'Read https://riftn.com/post/1' }))!.body).toBeNull();
    expect(firstPostCard(row({ name: '', description: 'Up again $RIFT' }))!.body).toBeNull();
  });

  it('a post type it does not know', () => {
    expect(firstPostCard(row({ postType: 'something-new' }))).toBeNull();
  });
});

describe('a link in the words', () => {
  const url = 'https://example.com/news?a=1&b=2';
  const words = (description: string, extra: FeedRow = {}) => firstPostCard(row({ name: '', description, ...extra }))!;

  it('is a sign, unless the writer named it or wants it read', () => {
    expect(words(`Look (${url}), and ${url}.`).body).toBe(`Look (${LINK_SIGN}), and ${LINK_SIGN}.`);
    expect(words(`See [the news](${url})`).body).toBe('See the news');
    expect(words(`See <${url}>`).body).toBe('See ' + url);
  });

  it('leaves room for the line that says who passed the post on, on Home only', () => {
    expect(firstPostCard(row({ totalReposts: 2 }))!.reposted).toBe(true);
    expect(firstPostCard(row({ totalReposts: 2 }), true)!.reposted).toBe(false);
    expect(firstPostCard(row({ reposts: 0 }))!.reposted).toBe(false);
  });

  it('has its card under it once it is known, and the next post under that', () => {
    const post = row({ name: '', description: 'Read ' + url });
    const next = row({});
    const links = { [url]: { title: 'Tom &amp; Jerry', description: '', image: 'https://example.com/a.jpg', siteName: 'Example' } };
    expect(firstPostCards([post, next], [], null, 2)).toHaveLength(1);
    const [card, after] = firstPostCards([post, next], [], null, 2, links);
    expect(card.link).toEqual({ url, title: 'Tom & Jerry', description: '', image: 'https://example.com/a.jpg', siteName: 'Example' });
    expect(after.id).toBe(String(next.tokenId));
    const closed = firstPostCard({ ...post, hiddenLinkPreviews: [url] }, false, links)!;
    expect([closed.link, closed.openEnd]).toEqual([undefined, true]);
    expect(words(`See <${url}>`).openEnd).toBe(true);
  });

  it('gives the app the same card at once', () => {
    const video = 'https://youtu.be/dQw4w9WgXcQ';
    vi.stubGlobal('__firstLinks', { [url]: { title: 'News' }, [video]: { title: 'YouTube' } });
    expect(peekLinkPreview(url)).toEqual({ url, title: 'News', description: '', image: null, siteName: 'example.com' });
    expect(peekLinkPreview(video)).toBeNull();
  });

  it('is picked by the edge as the app picks it', () => {
    for (const text of [
      `One ${url} two https://other.example/x`, `(${url}).`, `[named](${url}) then https://other.example/x`, 'mail https://a@b.com/x',
      'https://example.com', 'no link', `<${url}>`, 'http://example.com:8080/x!',
    ]) expect(firstLinkOf({ postType: 'feed-simple', description: text }), text).toBe(previewedLinkUrl(text));
  });

  it('is left to the app when its card needs more than the page behind it', () => {
    for (const link of ['https://youtu.be/dQw4w9WgXcQ', 'https://x.com/a/status/2130059593975808449', 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
      'https://snapshot.org/#/a.eth/proposal/0x' + 'a'.repeat(64), 'https://audius.co/a/b', 'https://defillama.com/protocol/aave', 'https://polymarket.com/event/abc', 'https://riftn.com/post/1',
    ]) expect(firstLinkOf({ postType: 'feed-simple', description: link }), link).toBeUndefined();
  });
});

describe('which posts are drawn', () => {
  it('puts the boost on top and never shows one person twice in a row', () => {
    const [a, b, c] = [row({}), row({}), row({})];
    const again = row({ minter: a.minter });
    expect(firstPostCards([a, again, b, c], [], null, 2).map(card => card.id)).toEqual([a, b].map(r => String(r.tokenId)));
    expect(firstPostCards([a, b, c], [], c, 2).map(card => card.id)).toEqual([c, a].map(r => String(r.tokenId)));
  });

  it('skips blocked people, deleted posts and mature posts', () => {
    const [blocked, deleted, mature, fine] = [row({}), row({}), row({ contentRating: 'mature' }), row({})];
    const cards = firstPostCards([blocked, deleted, mature, fine], [blocked.minter.toLowerCase(), String(deleted.tokenId)], null, 2);
    expect(cards.map(card => card.id)).toEqual([String(fine.tokenId)]);
  });

  it('stops at a post it cannot draw, so nothing moves when the app takes over', () => {
    expect(firstPostCards([row({ postType: 'something-new' }), row({})], [], null, 2)).toEqual([]);
  });

  it.each([
    ['with a quoted post', { isQuotePost: true, quotedPost: {} }],
    ['that is an article', { articleBody: 'A long read' }],
    ['with a link card', { description: 'Read https://example.com' }],
    ['that is locked', { streamInfo: { isLockContent: true } }],
    ['with a video of an unknown shape', { postType: 'video', imageUrl: 'images/1.jpg' }],
  ])('stops after a post %s: it ends lower than the words say', (_, extra) => {
    const [open, below] = [row(extra), row({})];
    expect(firstPostCards([open, below], [], null, 2).map(card => card.id)).toEqual([String(open.tokenId)]);
    expect(firstPostCards([below, open], [], null, 2)).toHaveLength(2);
  });
});

describe('the posts kept for the next visit', () => {
  const people = (client: QueryClient, block: string[]) => {
    client.setQueryData(['block-list'], block.map(address => ({ address })));
    client.setQueryData(['mute-list'], []);
  };

  it('come back only for the same person, for a day, and who they hide for a month', () => {
    forgetFirstPosts();
    const rows = [row({}), row({})];
    saveFirstPosts(new QueryClient(), null, rows);
    expect(readFirstPosts(null)?.rows.map(r => r.tokenId)).toEqual(rows.map(r => r.tokenId));
    expect(readFirstPosts('0xabc')).toBeNull();
    expect(hasFreshRows(readFirstPosts(null)!)).toBe(true);
    vi.useFakeTimers({ now: Date.now() + 25 * 60 * 60 * 1000 });
    expect(hasFreshRows(readFirstPosts(null)!)).toBe(false);
    vi.useFakeTimers({ now: Date.now() + 30 * 24 * 60 * 60 * 1000 });
    expect(readFirstPosts(null)).toBeNull();
  });

  it('wait for the block list and leave blocked people out', () => {
    forgetFirstPosts();
    const client = new QueryClient();
    const rows = [row({}), row({})];
    expect(saveFirstPosts(client, '0xme', rows)).toBe(false);
    expect(localStorage.getItem(FIRST_POSTS_KEY)).toBeNull();
    people(client, [rows[0].minter.toUpperCase().replace('0X', '0x')]);
    expect(saveFirstPosts(client, '0xme', rows)).toBe(true);
    expect(readFirstPosts('0xme')?.rows.map(r => r.tokenId)).toEqual([rows[1].tokenId]);
    forgetFirstPosts();
    expect(readFirstPosts('0xme')).toBeNull();
  });
});

describe('the page', () => {
  const page = () => {
    document.head.innerHTML = '';
    document.body.innerHTML = '<div id="root"><div class="bskel-feed"><div class="bskel-feed-card">1</div><div class="bskel-feed-card">2</div></div></div>';
    for (const key of Object.keys(document.documentElement.dataset)) delete document.documentElement.dataset[key];
    document.documentElement.dataset.bootHome = '';
  };
  const start = (rows: FeedRow[]) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    w.__DEHUB_FEED__ = Promise.resolve({ result: rows });
    w.__DEHUB_FEED_VIEWER__ = null;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ result: [] }) })));
    startFirstPosts(w);
    return w;
  };
  const drawn = () => [...document.querySelectorAll('[data-first-post]')].map(el => el.getAttribute('data-first-post'));

  it.each([['?ref=CODE', 1], ['?hl=tr&utm_source=x', 1], ['?post=7', 0], ['?ref=CODE&short=7', 0]])('draws them for %s: %i', async (search, posts) => {
    page();
    history.replaceState(null, '', `/app${search}`);
    start([row({})]);
    await new Promise(done => setTimeout(done, 20));
    history.replaceState(null, '', '/');
    expect(drawn()).toHaveLength(posts);
  });

  it('draws the first posts of another page into its grey cards, up to a live', () => {
    page();
    delete document.documentElement.dataset.bootHome;
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width'), addEventListener() {}, removeEventListener() {} }));
    const w = start([]);
    const feed = document.querySelector('.bskel-feed')!;
    const rows = [row({ totalReposts: 3 }), row({})];
    w.__drawPosts(feed, rows);
    expect(drawn()).toEqual(rows.map(({ tokenId }) => String(tokenId)));
    // "Reposted by" stands above a card on Home only.
    expect(feed.querySelector('.bfirst-reposted')).toBeNull();
    expect(w.__firstPosts__).toHaveLength(2);
    page();
    w.__drawPosts(document.querySelector('.bskel-feed')!, [row({}), row({ postType: 'live' })]);
    expect(drawn()).toHaveLength(1);
    vi.unstubAllGlobals();
  });

  it('draws the first two posts and remembers a tap', async () => {
    page();
    const rows = [row({ name: 'One', description: 'Hello <b>you</b>' }), row({}), row({})];
    const w = start(rows);
    await vi.waitFor(() => expect(drawn()).toEqual(rows.slice(0, 2).map(r => String(r.tokenId))));
    expect(document.querySelector('.bfirst-body')!.textContent).toBe('Hello <b>you</b>');
    (document.querySelector('[data-first-post]') as HTMLElement).click();
    expect(w.__firstPostTap__.id).toBe(String(rows[0].tokenId));
  });

  describe('after Home from the phone\'s own memory', () => {
    const both = (touched = false) => {
      page();
      document.documentElement.insertAdjacentHTML('beforeend', '<div id="home-start" data-home-start></div>');
      const [old, fresh] = [[row({}), row({})], [row({}), row({})]];
      saveFirstPosts(new QueryClient(), null, old);
      Object.assign(window, { __startTouched__: touched, __pageHere: vi.fn() });
      return { old, fresh, w: start(fresh) };
    };
    const ids = (rows: FeedRow[]) => rows.map(r => String(r.tokenId));
    afterEach(() => {
      document.getElementById('home-start')?.remove();
      Object.assign(window, { __startTouched__: undefined, __pageHere: undefined });
      forgetFirstPosts();
    });

    it('shows the newest posts, takes that away, and lets the app start', async () => {
      const { fresh, w } = both();
      await vi.waitFor(() => expect(drawn()).toEqual(ids(fresh)));
      await vi.waitFor(() => expect(document.getElementById('home-start')).toBeNull(), 3000);
      expect(w.__pageHere).toHaveBeenCalled();
    });

    it('keeps the same posts for someone who touched them already', async () => {
      const { old } = both(true);
      await vi.waitFor(() => expect(document.getElementById('home-start')).toBeNull(), 3000);
      expect(drawn()).toEqual(ids(old));
    });
  });

  it('draws the player of a song with its name in it, and nothing under it', async () => {
    page();
    const song = row({ postType: 'feed-audio', name: 'A Message', description: 'Slow and wide', audioUrl: 'feed-audio/1-audio.mp3' });
    start([song, row({})]);
    await vi.waitFor(() => expect(drawn()).toEqual([String(song.tokenId)]));
    expect(document.querySelector('.bfirst-song-name')!.textContent).toContain('A Message');
    expect(document.querySelector('.bfirst-stage')).not.toBeNull();
    expect(document.querySelector('.bfirst-body')!.textContent).toBe('Slow and wide');
  });

  it('lets the code through at once when the newest post is of a kind it does not know', async () => {
    page();
    const w = start([row({ postType: 'something-new' }), row({})]);
    const styles = vi.fn();
    void w.__firstCards.then(styles);
    const files = document.createDocumentFragment();
    for (let i = 0; i < 12; i++) files.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href: `/assets/f${i}.js` }));
    w.__queueCode?.(files);
    await vi.waitFor(() => expect(document.head.querySelectorAll('link')).toHaveLength(12), { timeout: 900 });
    await vi.waitFor(() => expect(styles).toHaveBeenCalled(), { timeout: 900 });
    expect(drawn()).toEqual([]);
  });

  it('puts the boost on top that came along with the page', async () => {
    page();
    const rows = [row({}), row({})];
    const boosted = row({ name: 'Boosted' });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const sent: Record<string, unknown> = { ['nft_info/' + boosted.tokenId]: { result: boosted } };
    w.__DEHUB_FEED__ = Promise.resolve({ result: rows });
    w.__DEHUB_FEED_VIEWER__ = null;
    w.__DEHUB_SLOTS__ = Promise.resolve({ result: [{ tokenId: boosted.tokenId, endsAt: new Date(Date.now() + 60_000).toISOString() }] });
    w.__firstAnswer = async (path: string) => sent[path] ?? null;
    const asked = vi.fn(async () => ({ ok: false, status: 500 }));
    vi.stubGlobal('fetch', asked);
    startFirstPosts(w);
    await vi.waitFor(() => expect(drawn()).toEqual([boosted, rows[0]].map(r => String(r.tokenId))));
    expect(asked).not.toHaveBeenCalled();
    delete w.__firstAnswer;
    delete w.__DEHUB_SLOTS__;
  });

  describe('while our server is slow', () => {
    const FEED = 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=all';
    const ids = (rows: FeedRow[]) => rows.map(r => String(r.tokenId));
    /** What the edge sent hours ago came with the page; `answer` is the server's own, when it comes. */
    const wait = (last: Record<string, unknown>) => {
      page();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = window as any;
      let answer!: (posts: unknown) => void;
      w.__lastAnswers = last;
      w.__DEHUB_FEED__ = new Promise(done => { answer = done; });
      w.__DEHUB_FEED_VIEWER__ = null;
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ result: [] }) })));
      startFirstPosts(w);
      return answer;
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    afterEach(() => { delete (window as any).__lastAnswers; });

    it('shows the posts from a while ago, and the new ones once they are there', async () => {
      const [fresh, boosted, ...rows] = [row({}), row({}), row({}), row({}), row({})];
      const answer = wait({
        [FEED]: { result: rows }, ['nft_info/' + boosted.tokenId]: { result: boosted },
        'superpowers/slots': { result: [{ tokenId: boosted.tokenId, endsAt: new Date(Date.now() + 60_000).toISOString() }] },
      });
      await new Promise(done => setTimeout(done, 300));
      expect(drawn()).toEqual([]);
      await vi.waitFor(() => expect(drawn()).toEqual(ids([boosted, rows[0]])));
      answer({ result: [fresh, ...rows] });
      await vi.waitFor(() => expect(drawn()).toEqual(ids([fresh, rows[0]])));
    });

    it('takes them away when none of the new ones can be drawn', async () => {
      const answer = wait({ [FEED]: { result: [row({}), row({})] } });
      await vi.waitFor(() => expect(drawn()).toHaveLength(2));
      answer({ result: [row({ postType: 'something-new' })] });
      await vi.waitFor(() => expect(drawn()).toEqual([]));
      expect(document.querySelectorAll('.bskel-feed > .bskel-feed-card')).toHaveLength(2);
    });

    it('shows them when no answer comes at all, and draws a quick answer only once', async () => {
      const rows = [row({}), row({}), row({}), row({})];
      wait({ [FEED]: { result: rows.slice(0, 2) } })(null);
      await vi.waitFor(() => expect(drawn()).toEqual(ids(rows.slice(0, 2))), { timeout: 400 });
      wait({ [FEED]: { result: rows.slice(0, 2) } })({ result: rows.slice(2) });
      await vi.waitFor(() => expect(drawn()).toEqual(ids(rows.slice(2))), { timeout: 400 });
      await new Promise(done => setTimeout(done, 700));
      expect(drawn()).toEqual(ids(rows.slice(2)));
    });
  });

  describe('for a member', () => {
    const ids = (rows: FeedRow[]) => rows.map(r => String(r.tokenId));
    /** `days` since the last visit, whose record says who is hidden. */
    const visit = ({ sent, own, days = 2, hidden = [], record = true }: { sent?: FeedRow[]; own?: Promise<unknown>; days?: number; hidden?: string[]; record?: boolean }) => {
      page();
      localStorage.setItem('dehub_wallet', '0xMe');
      if (record) localStorage.setItem(FIRST_POSTS_KEY, JSON.stringify({ at: Date.now() - days * 864e5, viewer: '0xme', hidden, rows: [row({ name: 'Old' })] }));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = window as any;
      const answers: Record<string, unknown> = sent ? { 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&status=all': { result: sent }, 'superpowers/slots': { result: [] } } : {};
      w.__firstAnswer = (path: string, drawing?: boolean) => (drawing && answers[path] ? Promise.resolve(answers[path]) : null);
      w.__DEHUB_FEED__ = own ?? Promise.resolve({ result: [] });
      // The sign-in has run out: index.html asked as nobody.
      w.__DEHUB_FEED_VIEWER__ = own ? '0xme' : null;
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ result: [] }) })));
      startFirstPosts(w);
      return w;
    };
    afterEach(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (window as any).__firstAnswer;
    });
    const later = () => new Promise(done => setTimeout(done, 30));

    it('draws what came with the page, while the sign-in is renewed', async () => {
      const rows = [row({}), row({})];
      visit({ sent: rows });
      await vi.waitFor(() => expect(drawn()).toEqual(ids(rows)));
    });

    it('never shows somebody they hide, also days after they were here', async () => {
      const rows = [row({}), row({}), row({})];
      visit({ sent: rows, days: 6, hidden: [rows[0].minter.toLowerCase()] });
      await vi.waitFor(() => expect(drawn()).toEqual(ids(rows.slice(1))));
    });

    it('waits for the app when nothing says who they hide', async () => {
      visit({ sent: [row({}), row({})], record: false });
      await later();
      expect(drawn()).toEqual([]);
    });

    it('puts their own answer in its place when that is another one', async () => {
      const rows = [row({}), row({}), row({})];
      let answer = (_: unknown) => {};
      visit({ sent: rows.slice(1), own: new Promise(done => { answer = done; }) });
      await vi.waitFor(() => expect(drawn()).toEqual(ids(rows.slice(1))));
      answer({ result: rows });
      await vi.waitFor(() => expect(drawn()).toEqual(ids(rows.slice(0, 2))));
    });

    it('lets the code through when nothing came along', async () => {
      const w = visit({});
      const styles = vi.fn();
      void w.__firstCards.then(styles);
      await vi.waitFor(() => expect(styles).toHaveBeenCalled(), { timeout: 900 });
      expect(drawn()).toEqual([]);
    });
  });

  it('draws only the videos above the first other post in Immersive', async () => {
    const video = () => row({ postType: 'video', imageUrls: undefined, imageUrl: 'images/1.jpg', videoInfo: { w: 1080, h: 1920 } });
    const rows = [video(), video(), row({}), video()];
    page();
    document.documentElement.dataset.theme = 'immersive';
    start(rows);
    await vi.waitFor(() => expect(drawn()).toEqual([rows[0], rows[1]].map(r => String(r.tokenId))));
  });

  it('keeps the grey cards in Immersive when the first post is not a video', async () => {
    page();
    document.documentElement.dataset.theme = 'immersive';
    start([row({}), row({ postType: 'video', imageUrls: undefined, imageUrl: 'images/1.jpg', videoInfo: { w: 1080, h: 1920 } })]);
    await new Promise(done => setTimeout(done, 20));
    expect(drawn()).toEqual([]);
  });

  it.each([
    ['Scroller', () => { document.documentElement.dataset.theme = 'scroller'; }],
    ['Immersive on a computer', () => { phone(false); document.documentElement.dataset.homeIntro = 'off'; document.documentElement.dataset.theme = 'immersive'; }],
    ['another feed tab', () => localStorage.setItem('dehub:defaultFeedTab', 'following')],
    ['kids mode', () => localStorage.setItem('dhb_kids_mode', '1')],
    ['a computer with the welcome above the posts', () => phone(false)],
    ['a computer with several columns', () => { phone(false); document.documentElement.dataset.homeIntro = 'off'; document.documentElement.dataset.sidebarCollapsed = 'true'; }],
    ['a computer with another film frame', () => { phone(false); document.documentElement.dataset.homeIntro = 'off'; localStorage.setItem('dehub.wideVideoMode.v2', 'standard'); }],
  ])('keeps the grey cards on %s', async (_, set) => {
    page();
    set();
    start([row({}), row({})]);
    await new Promise(done => setTimeout(done, 20));
    expect(drawn()).toEqual([]);
  });

  it('goes before the full styles, and lets them in when no post comes', async () => {
    const settled = async (w: { __firstCards: Promise<void> }) => {
      let done = false;
      w.__firstCards.then(() => { done = true; });
      await new Promise(next => setTimeout(next, 60));
      return done;
    };
    page();
    let answer = (_: { result: never[] }) => {};
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__DEHUB_SLOTS__ = new Promise(done => { answer = done; });
    const w = start([row({}), row({})]);
    expect(fetch).not.toHaveBeenCalled();
    expect(await settled(w)).toBe(false);
    answer({ result: [] });
    expect(await settled(w)).toBe(true);
    expect(drawn()).toHaveLength(2);

    delete w.__DEHUB_SLOTS__;
    page();
    expect(await settled(start([]))).toBe(true);
    expect(drawn()).toEqual([]);
  });

  it('runs whole films and photos that are not wide to the edges of the card on a computer', async () => {
    const frame = async (first: FeedRow) => {
      page();
      phone(false);
      document.documentElement.dataset.homeIntro = 'off';
      start([first, row({})]);
      await vi.waitFor(() => expect(drawn()).toHaveLength(2));
      const media = document.querySelector('.bskel-media')!;
      return [media.classList.contains('bfirst-edge'), media.querySelectorAll('img').length];
    };
    expect(await frame(video())).toEqual([true, 2]);
    expect(await frame(photo({ imageSizes: [{ f: 'a.jpg', w: 1200, h: 1000 }] }))).toEqual([true, 2]);
    expect(await frame(photo())).toEqual([false, 1]);
    localStorage.setItem('feed-video-shape', 'square');
    expect(await frame(video())).toEqual([false, 1]);
  });

  it('leaves room for "Show more" under words that run on', async () => {
    const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get');
    const words = async (kind: (extra: FeedRow) => FeedRow, lines: (text: string) => number) => {
      height.mockImplementation(function (this: Element) { return lines(this.textContent!); });
      page();
      start([kind({ name: '', description: 'One\n\nTwo' }), row({})]);
      await vi.waitFor(() => expect(drawn()).toHaveLength(2));
      const card = document.querySelector('[data-first-post]')!;
      return [card.querySelector('.bfirst-body')!.textContent, !!card.querySelector('.bfirst-more')];
    };
    expect(await words(photo, () => 90)).toEqual(['One\nTwo', true]);
    expect(await words(photo, text => (text.includes('\n\n') ? 90 : 0))).toEqual(['One\n\nTwo', false]);
    expect(await words(row, () => 90)).toEqual(['One\n\nTwo', true]);
    height.mockRestore();
  });

  it('loads the photo on screen first, under a post of only words too', async () => {
    const order = async (rows: FeedRow[]) => {
      page();
      start(rows);
      await vi.waitFor(() => expect(drawn()).toHaveLength(2));
      return [...document.querySelectorAll('.bskel-media img')].map(img => [img.getAttribute('fetchpriority'), !!img.getAttribute('src')]);
    };
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
    HTMLImageElement.prototype.decode = () => new Promise(() => {});
    expect(await order([row({}), photo()])).toEqual([['high', true]]);
    expect(await order([photo(), photo()])).toEqual([['high', true], [null, false]]);
    vi.restoreAllMocks();
  });

  it.each([['slow', 1.4, 3], ['quick', 10, 6]])('lets the code in a few files at a time until the first photo is there, on a %s line', async (line, downlink, most) => {
    page();
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { connection: { downlink } }));
    const w = window as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    delete w.__firstPhoto;
    document.head.innerHTML = '';
    let answer!: (value: unknown) => void;
    w.__DEHUB_FEED__ = new Promise(done => { answer = done; });
    w.__DEHUB_FEED_VIEWER__ = null;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ result: [] }) })));
    startFirstPosts(w);
    const files = document.createDocumentFragment();
    for (let i = 0; i < 20; i++) files.append(document.createElement('link'));
    // The last file the app starts with.
    (files.children[12] as HTMLElement).dataset.entry = '';
    w.__queueCode(files);
    const links = () => document.head.querySelectorAll('link');
    expect(links()).toHaveLength(most);
    links()[0].dispatchEvent(new Event('load'));
    links()[1].dispatchEvent(new Event('error'));
    expect(links()).toHaveLength(most + 2);
    // A slow answer does not open the gates.
    await new Promise(done => setTimeout(done, 700));
    expect(links()).toHaveLength(most + 2);

    let shown!: () => void;
    const decode = vi.fn(() => new Promise<void>(done => { shown = done; }));
    HTMLImageElement.prototype.decode = decode;
    const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
    answer({ result: [photo(), row({})] });
    await vi.waitFor(() => expect(decode).toHaveBeenCalled());
    links()[2].dispatchEvent(new Event('load'));
    expect(links()).toHaveLength(line === 'slow' ? most + 2 : most + 3);
    expect(!!w.__firstPhoto).toBe(line === 'slow');
    shown();
    await vi.waitFor(() => expect(links()).toHaveLength(13));
    links()[12].dispatchEvent(new Event('load'));
    expect(links()).toHaveLength(20);
    expect(w.__queueCode).toBeUndefined();
    await w.__firstPhoto;
    complete.mockRestore();
  });

  describe('of a post link', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const open = (answer: any, last?: unknown, sent: Promise<unknown> = Promise.resolve(null)) => {
      page();
      document.querySelector('.bskel-feed')!.outerHTML = '<div class="bskel"><div class="bskel-post-loader"></div></div>';
      delete document.documentElement.dataset.bootHome;
      document.documentElement.dataset.bootPost = '';
      const w = window as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      w.__postPrefetch = { p: Promise.resolve(answer) };
      // The edge sends its older copy with the end of the page, once it knows that no answer comes.
      w.__lastAnswers = undefined;
      w.__postSent = last && sent.then(value => { w.__lastAnswers = { 'nft_info/7': last }; return value; });
      startFirstPosts(w);
      return new Promise(done => setTimeout(done, 20));
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    afterEach(() => { delete (window as any).__lastAnswers; delete (window as any).__postSent; });

    const words = () => document.querySelector('.bfirst-post .bfirst-title')?.textContent;
    it('shows it as it was a while ago once our server gave no answer, and as it is when that comes', async () => {
      const post = row({ name: 'Before' });
      let noAnswer!: (_: null) => void;
      let answer!: (_: unknown) => void;
      await open(new Promise(done => { answer = done; }), { result: post }, new Promise(done => { noAnswer = done; }));
      expect(drawn()).toEqual([]);
      noAnswer(null);
      await vi.waitFor(() => expect(words()).toBe('Before'));
      answer({ result: { ...post, name: 'After' } });
      await vi.waitFor(() => expect(words()).toBe('After'));
      expect(drawn()).toHaveLength(1);
    });

    it.each([
      ['taken down', () => ({ gone: true })],
      ['rated mature', (post: FeedRow) => ({ result: { ...post, contentRating: 'mature' } })],
    ])('takes an older copy away when the post was %s since, and never shows it after that', async (_, answered) => {
      const post = row({});
      let answer!: (_: unknown) => void;
      await open(new Promise(done => { answer = done; }), { result: post });
      expect(drawn()).toEqual([String(post.tokenId)]);
      answer(answered(post));
      await vi.waitFor(() => expect(drawn()).toEqual([]));
      expect(document.querySelector('.bskel-post-loader')).not.toBeNull();
      let noAnswer!: (_: null) => void;
      await open(answered(post), { result: post }, new Promise(done => { noAnswer = done; }));
      noAnswer(null);
      await new Promise(done => setTimeout(done, 20));
      expect(drawn()).toEqual([]);
    });

    it('hands an older copy to the app when its own loading page is up by then', async () => {
      const post = row({ name: 'Before' });
      let noAnswer!: (_: null) => void;
      await open(new Promise(() => {}), { result: post }, new Promise(done => { noAnswer = done; }));
      document.getElementById('root')!.replaceChildren();
      const { result } = renderHook(() => useDrawnPost());
      expect(result.current).toBeNull();
      await act(async () => { noAnswer(null); });
      const { container } = render(createElement(Fragment, null, result.current));
      expect(container.querySelector('.bfirst-title')!.textContent).toBe('Before');
    });

    it('covers the picture of an older copy when the post was locked since', async () => {
      const post = photo({ name: 'Mine' });
      let answer!: (_: unknown) => void;
      await open(new Promise(done => { answer = done; }), { result: post });
      expect(document.querySelector('.bfirst-post .bskel-media img')).not.toBeNull();
      answer({ result: { ...post, streamInfo: { isPayPerView: true } } });
      await vi.waitFor(() => expect(document.querySelector('.bfirst-post .bskel-media img')).toBeNull());
    });

    it('draws that post with all of its words, links included', async () => {
      const post = row({ name: '', description: 'A **long** story :)\n\nwith a link <https://example.com>' });
      await open({ result: post });
      expect(drawn()).toEqual([String(post.tokenId)]);
      expect(document.querySelector('.bfirst-post .bfirst-body')!.textContent).toBe('A long story \u{1F642}\n\nwith a link https://example.com');
    });

    it.each([
      ['a live without a picture', { postType: 'live' }],
      ['a mature post', { contentRating: 'mature' }],
      ['a post still uploading', { status: 'pending' }],
    ])('leaves %s to the app', async (_, extra) => {
      await open({ result: row(extra) });
      expect(drawn()).toEqual([]);
    });

    describe('to a live', () => {
      const stream = { status: 'LIVE', isActive: true, startedAt: new Date(Date.now() - 3_725_000).toISOString(), frameSize: { w: 720, h: 1280 } };
      const live = (extra: FeedRow = {}) => row({ postType: 'live', imageUrl: 'live/thumbnails/a-1.jpg', stream, ...extra });
      const room = () => document.querySelector('.bskel > .blive');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      afterEach(() => { delete (window as any).__firstLive__; });

      it.each([['phone', true], ['computer', false]])('on a %s', async (_, small) => {
        phone(small);
        const post = live();
        await open({ result: post });
        expect(drawn()).toEqual([]);
        expect(!!room()).toBe(small);
        expect(!!drawnLive()).toBe(small);
        expect(opensLiveRoom('/app/post/some-live-1', null)).toBe(small);
        if (!small) return;
        expect(room()!.className).toContain('blive-fills');
        expect(room()!.querySelector('img')!.src).toBe(livePhonePicture(buildImageUrl(post.tokenId, post.imageUrl)!));
        expect(room()!.textContent).toMatch(new RegExp(`^${post.minterDisplayName}LIVE1:02:\\d\\d$`));
      });

      it('that is over, without the mark', async () => {
        await open({ result: live({ stream: { ...stream, status: 'ENDED', isActive: false, endedAt: new Date().toISOString() } }) });
        expect(room()!.querySelector('.blive-line')).toBeNull();
      });

      it.each([
        ['is for some people only', { streamInfo: { isPayPerView: true } }],
        ['has no picture yet', { imageUrl: undefined }],
        ['is mature', { contentRating: 'mature' }],
      ])('leaves one to the app that %s', async (_, extra) => {
        await open({ result: live(extra) });
        expect(room()).toBeNull();
      });

      it('never from an older copy: it can be over', async () => {
        const post = live();
        await open(new Promise(() => {}), { result: post });
        expect(room()).toBeNull();
      });
    });

    it('opens an article with its cover and the title on it', async () => {
      await open({ result: row({ name: 'Town hall', articleBody: '## One\n\nWords', articleImageUrl: 'nfts/images/7-article-1.jpg', imageUrls: [] }) });
      const cover = document.querySelector('.bfirst-post .bfirst-cover')!;
      expect(cover.querySelector('img')!.src).toContain('feed-images/7-article-1.jpg');
      expect(cover.textContent).toBe('Town hall');
    });

    it('loads the photo ahead on a computer, where the app draws the post', async () => {
      const made: HTMLImageElement[] = [];
      const make = document.createElement.bind(document);
      const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
        const el = make(tag);
        if (tag === 'img') made.push(el as HTMLImageElement);
        return el;
      }) as typeof document.createElement);
      phone(false);
      const post = photo();
      await open({ result: post });
      expect(drawn()).toEqual([]);
      expect(made).toHaveLength(1);
      expect(made[0].getAttribute('fetchpriority')).toBe('high');
      spy.mockRestore();
    });

    it('stays quiet when the post is gone', async () => {
      await open(null);
      expect(drawn()).toEqual([]);
      const files = document.createDocumentFragment();
      for (let i = 0; i < 9; i++) files.append(document.createElement('link'));
      (window as any).__queueCode(files); // eslint-disable-line @typescript-eslint/no-explicit-any
      expect(document.head.querySelectorAll('link')).toHaveLength(9);
    });
  });
});
