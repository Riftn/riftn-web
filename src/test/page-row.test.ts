import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PostsDrawer } from '@/boot/first-posts';
import { fillCommunity, fillStage } from '@/boot/page-row';
import { startPage, type PageStart, type PageStartWindow } from '@/boot/page-start';
import { listShapes } from '@/data/list-bones';
import phone from '@/data/page-bones/phone.json';
import { PAGE_CODE } from '@/build/page-list';
import type { PageShapes } from '@/lib/page-bones-look';
import { takePagePosts, takePageRead } from '@/lib/page-posts';

const DB = 'https://db.example/rest/v1/';
const FEED = 'https://api.dehub.io/api/feed?category={id}';
const answers: Record<string, unknown> = {};
const answer = (match: string, value: unknown) => { answers[match] = value; };
const settle = () => vi.waitFor(() => { if (!(window as PageStartWindow).__pageShape?.filled) throw new Error('not yet'); });
const shape = () => document.querySelector<HTMLElement>('.page-bones')!;
const topOf = (el: Element) => parseFloat((el as HTMLElement).style.top);

beforeEach(() => {
  for (const key of Object.keys(answers)) delete answers[key];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const found = Object.keys(answers).find((match) => url.includes(match));
    return new Response(JSON.stringify(found ? answers[found] : null), { status: found ? 200 : 500 });
  }));
  document.body.innerHTML = '<div id="root"><div class="bskel"><div class="bskel-feed"><div class="bskel-feed-card" data-feed-item></div><div class="bskel-feed-card" data-feed-item></div></div></div></div>';
  document.documentElement.dataset.theme = 'system';
  // Every line of text here is as long as its words need at 40 letters a line.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return Math.ceil((this.textContent ?? '').length / 40) * (this.tagName === 'P' ? 20 : 28);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return topOf(this) || 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return (parseFloat(this.style.left) / 100) * 390 || 0; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  delete document.documentElement.dataset.theme;
  localStorage.clear();
  const w = window as PageStartWindow & { __pagePosts?: unknown; __pageReads?: unknown; __pageRow?: unknown; __drawPosts?: unknown };
  for (const key of ['__pageShape', '__pagePosts', '__pageReads', '__pageRow', '__drawPosts'] as const) delete w[key];
  history.replaceState(null, '', '/');
});

describe('a Stage says what it is about before the app is there', () => {
  const open = (row: Record<string, unknown>) => {
    history.replaceState(null, '', '/stages/60');
    answer('audio_spaces', [row]);
    startPage({ bones: 'stage', size: 'phone', shapes: { phone: listShapes('phone') }, data: [], reads: [], row: `${DB}audio_spaces?short_id=eq.{id}&apikey=k`, files: [] }, fillStage);
    return settle();
  };
  const words = 'x'.repeat(100);

  it('with its title and words in place of their grey bars', async () => {
    await open({ title: 'Town Hall', description: words, status: 'ended', ended_at: '2026-12-22T20:31:21Z' });
    expect(shape().querySelector('b')!.textContent).toBe('Town Hall');
    expect(shape().querySelector('p')!.textContent).toBe(words);
    expect(shape().querySelectorAll('i')).toHaveLength(listShapes('phone').stage[3].split(';').length - 4);
  });

  it('and moves the rest down for a longer text, up for none', async () => {
    /** After the card, its art, two buttons, the date and three numbers with their signs. */
    const host = () => topOf(shape().querySelectorAll('i')[11]);
    await open({ title: 'Town Hall', description: words, status: 'ended', ended_at: '2026-12-22T20:31:21Z' });
    const usual = host();
    document.querySelector('.page-bones')!.parentElement!.remove();
    await open({ title: 'Town Hall', description: 'x'.repeat(200), status: 'ended', ended_at: '2026-12-22T20:31:21Z' });
    expect(host()).toBe(usual + 40);
    document.querySelector('.page-bones')!.parentElement!.remove();
    await open({ title: 'Town Hall', description: null, status: 'ended', ended_at: '2026-12-22T20:31:21Z' });
    expect(host()).toBe(usual - 72);
  });

  it('has its cover, and neither numbers nor a player while it is still to come', async () => {
    await open({ title: 'Soon', description: null, status: 'scheduled', scheduled_at: '2027-01-01T20:00:00Z', cover_image_url: 'https://cdn.example/cover.jpg' });
    expect(shape().querySelector('img')!.src).toContain('cover.jpg');
    expect(shape().querySelectorAll('i')).toHaveLength(7);
  });

  it('stays grey for a member, and for a Stage that is not there', async () => {
    localStorage.setItem('dehub_token', 't');
    await expect(open({ title: 'Town Hall' })).rejects.toThrow();
    expect(shape().querySelector('b')).toBeNull();
    localStorage.clear();
    await expect(open(null as never)).rejects.toThrow();
  });
});

describe('a community has its first posts before the app is there', () => {
  const drawn = vi.fn<PostsDrawer>();
  const page: PageStart = { bones: 'community', size: 'phone', shapes: { phone: phone as unknown as PageShapes }, data: [FEED], reads: [], posts: 'drawn', row: `${DB}communities?select=*&slug=eq.{id}&apikey=k`, files: [] };
  const open = async (row: Record<string, unknown> = {}) => {
    history.replaceState(null, '', '/communities/dehub');
    answer('/communities?', [{ id: 'c1', name: 'Riftn', avatar_url: 'https://cdn.example/logo.jpg', is_private: false, ...row }]);
    startPage(page, fillCommunity);
    await settle();
    await new Promise((done) => setTimeout(done, 20));
  };
  const post = (tokenId: number, minter: string) => ({ tokenId, minter });
  beforeEach(() => {
    drawn.mockClear();
    (window as Window & { __drawPosts?: PostsDrawer }).__drawPosts = drawn;
    answer('community_members', [{ wallet_address: '0xAA' }]);
    answer('community_post_shares', []);
    answer('/api/feed', { result: [post(1, '0xbb'), post(2, '0xaa'), post(3, '0xAA')] });
  });

  it('under its name and logo, and only those of its members', async () => {
    await open();
    expect(shape().querySelector('b')!.textContent).toBe('Riftn');
    expect(shape().querySelector('span img')).not.toBeNull();
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(drawn.mock.calls[0][1].map((row) => row.tokenId)).toEqual([2, 3]);
    expect(shape().contains(drawn.mock.calls[0][0])).toBe(true);
    expect(shape().querySelector('[data-feed-item]')).toBeNull();
  });

  it('and hands every answer to the app, once', async () => {
    await open();
    expect(await takePagePosts(FEED.replace('{id}', 'dehub'))).toHaveProperty('result');
    const members = `${DB}community_members?select=*&community_id=eq.c1&status=eq.active&order=joined_at.asc&apikey=k`;
    expect(await (await takePageRead(members))!.json()).toEqual([{ wallet_address: '0xAA' }]);
    expect(takePageRead(members)).toBeNull();
  });

  it('but not where something else stands first', async () => {
    for (const row of [{ kind: 'group' }, { is_private: true }, { ticker_symbol: 'PEPE' }]) {
      await open(row);
      document.querySelector('.page-bones')!.parentElement!.remove();
      delete (window as PageStartWindow).__pageShape;
    }
    answer('community_post_shares', [{ token_id: 9 }]);
    await open();
    expect(drawn).not.toHaveBeenCalled();
    expect(shape().querySelectorAll('.bskel-feed-card')).toHaveLength(2);
  });

  it('and asks the way the app does', () => {
    expect(PAGE_CODE['communities-one']).toMatchObject({ posts: 'drawn', data: ['feed?page=1&limit=20&sortBy=createdAt&sortOrder=desc&category={id}&status=all'] });
  });
});
