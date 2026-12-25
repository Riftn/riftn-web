import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { firstPostCard, firstPostCards, type FeedRow } from '@/boot/first-post-card';
import { FIRST_POSTS_KEY, readFirstPosts } from '@/boot/first-posts-record';
import { startFirstPosts } from '@/boot/first-posts';
import { mapToImagePost, mapToTextPost, mapToVideoItem, type UnifiedFeedItem } from '@/hooks/use-unified-feed';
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

describe('a drawn card says what the real card says', () => {
  it('for a video', () => {
    const item = video({ name: 'Harbour at dawn', description: 'First ferry out.' });
    const card = firstPostCard(item)!;
    const real = mapToVideoItem(item as UnifiedFeedItem, 0);
    expect(card).toMatchObject({ id: real.id, name: real.channel, avatar: real.channelAvatar, title: real.title, body: real.description });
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
  ])('the picture and words of a post that is %s', (_, extra) => {
    const card = firstPostCard(video(extra))!;
    expect(card.media).toBeUndefined();
    expect(card).toMatchObject({ title: '', body: null });
  });

  it('words that turn into a link or coin card', () => {
    expect(firstPostCard(row({ name: '', description: 'Read https://example.com' }))!.body).toBeNull();
    expect(firstPostCard(row({ name: '', description: 'Up again $RIFT' }))!.body).toBeNull();
  });

  it('a post type it does not know', () => {
    expect(firstPostCard(row({ postType: 'feed-audio' }))).toBeNull();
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
    expect(firstPostCards([row({ postType: 'feed-audio' }), row({})], [], null, 2)).toEqual([]);
  });
});

describe('the posts kept for the next visit', () => {
  const people = (client: QueryClient, block: string[]) => {
    client.setQueryData(['block-list'], block.map(address => ({ address })));
    client.setQueryData(['mute-list'], []);
  };

  it('come back only for the same person, for a day', () => {
    forgetFirstPosts();
    const rows = [row({}), row({})];
    saveFirstPosts(new QueryClient(), null, rows);
    expect(readFirstPosts(null)?.rows.map(r => r.tokenId)).toEqual(rows.map(r => r.tokenId));
    expect(readFirstPosts('0xabc')).toBeNull();
    vi.useFakeTimers({ now: Date.now() + 25 * 60 * 60 * 1000 });
    expect(readFirstPosts(null)).toBeNull();
  });

  it('wait for the block list and leave blocked people out', () => {
    forgetFirstPosts();
    const client = new QueryClient();
    const rows = [row({}), row({})];
    saveFirstPosts(client, '0xme', rows);
    expect(localStorage.getItem(FIRST_POSTS_KEY)).toBeNull();
    people(client, [rows[0].minter.toUpperCase().replace('0X', '0x')]);
    saveFirstPosts(client, '0xme', rows);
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

  it('draws the first two posts and remembers a tap', async () => {
    page();
    const rows = [row({ name: 'One', description: 'Hello <b>you</b>' }), row({}), row({})];
    const w = start(rows);
    await vi.waitFor(() => expect(drawn()).toEqual(rows.slice(0, 2).map(r => String(r.tokenId))));
    expect(document.querySelector('.bfirst-body')!.textContent).toBe('Hello <b>you</b>');
    (document.querySelector('[data-first-post]') as HTMLElement).click();
    expect(w.__firstPostTap__.id).toBe(String(rows[0].tokenId));
  });

  it.each([
    ['Immersive', () => { document.documentElement.dataset.theme = 'immersive'; }],
    ['another feed tab', () => localStorage.setItem('dehub:defaultFeedTab', 'following')],
    ['kids mode', () => localStorage.setItem('dhb_kids_mode', '1')],
    ['a computer', () => phone(false)],
  ])('keeps the grey cards on %s', async (_, set) => {
    page();
    set();
    start([row({}), row({})]);
    await new Promise(done => setTimeout(done, 20));
    expect(drawn()).toEqual([]);
  });

  it('lets the code in a few files at a time until the posts are there', async () => {
    page();
    const w = window as any; // eslint-disable-line @typescript-eslint/no-explicit-any
    let answer!: (value: unknown) => void;
    w.__DEHUB_FEED__ = new Promise(done => { answer = done; });
    w.__DEHUB_FEED_VIEWER__ = null;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ result: [] }) })));
    startFirstPosts(w);
    const files = document.createDocumentFragment();
    for (let i = 0; i < 20; i++) files.append(document.createElement('link'));
    w.__queueCode(files);
    const links = () => document.head.querySelectorAll('link');
    expect(links()).toHaveLength(6);
    links()[0].dispatchEvent(new Event('load'));
    links()[1].dispatchEvent(new Event('error'));
    expect(links()).toHaveLength(8);
    answer({ result: [row({}), row({})] });
    await vi.waitFor(() => expect(links()).toHaveLength(20));
    expect(w.__queueCode).toBeUndefined();
  });

  describe('of a post link', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const open = (answer: any) => {
      page();
      document.querySelector('.bskel-feed')!.outerHTML = '<div class="bskel-post-loader"></div>';
      delete document.documentElement.dataset.bootHome;
      document.documentElement.dataset.bootPost = '';
      const w = window as any; // eslint-disable-line @typescript-eslint/no-explicit-any
      w.__postPrefetch = { p: Promise.resolve(answer) };
      startFirstPosts(w);
      return new Promise(done => setTimeout(done, 20));
    };

    it('draws that post with all of its words, links included', async () => {
      const post = row({ name: '', description: 'A **long** story :)\n\nwith a link <https://example.com>' });
      await open({ result: post });
      expect(drawn()).toEqual([String(post.tokenId)]);
      expect(document.querySelector('.bfirst-post .bfirst-body')!.textContent).toBe('A long story \u{1F642}\n\nwith a link https://example.com');
    });

    it.each([
      ['a live', { postType: 'live' }],
      ['a mature post', { contentRating: 'mature' }],
      ['a post still uploading', { status: 'pending' }],
    ])('leaves %s to the app', async (_, extra) => {
      await open({ result: row(extra) });
      expect(drawn()).toEqual([]);
    });

    it('stays quiet when the post is gone', async () => {
      await open(null);
      expect(drawn()).toEqual([]);
      expect((window as any).__queueCode).toBeUndefined(); // eslint-disable-line @typescript-eslint/no-explicit-any
    });
  });
});
