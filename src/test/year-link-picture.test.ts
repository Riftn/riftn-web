import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../server/resvg.js', () => ({ resvgReady: async () => {} }));
vi.mock('@resvg/resvg-wasm', () => ({ Resvg: class {} }));
import { handleYearShareImage } from '../../server/year-share-image.js';

const address = `0x${'a'.repeat(40)}`;
const png = () => new Response('riftn', { headers: { 'Content-Type': 'image/png' } });
const env = { ASSETS: { fetch: async () => png() } };
const ctx = { waitUntil: () => {} };
const drawn = () => new Response('ada', { headers: { 'Content-Type': 'image/png', 'X-DeHub-Drawn': String(Date.now()), 'X-DeHub-Share-Card': 'year-v5' } });
const remove = vi.fn(async () => true);
const link = 'Kq7ZtB2mXw9RfHdN4s';
const kept: string[] = [];
const ask = (owner: unknown, account: unknown = { address, username: 'ada' }) =>
  handleYearShareImage(new Request(`https://riftn.com/_og/year/v6/${link}/2026.png`), env, ctx, link, '2026', async () => owner, async () => account, undefined);

describe('the link picture of a year', () => {
  beforeEach(() => {
    remove.mockClear();
    vi.stubGlobal('caches', { default: { match: async (r: Request) => { kept.push(r.url); return drawn(); }, put: async () => {}, delete: remove } });
  });

  it.each([
    ['the link is not shared, or is nobody\'s', null, undefined],
    ['the account cannot be read', { address, username: 'ada' }, null],
  ])('is only the Riftn card when %s, even with a drawn one stored', async (_, owner, account) => {
    const answer = await ask(owner, account);
    expect(await answer.text()).toBe('riftn');
    expect(answer.headers.get('Cache-Control')).toBe('no-store');
    expect(remove).toHaveBeenCalled();
  });

  it('is theirs once they switched it on, and is not kept long by anyone', async () => {
    const answer = await ask({ address, username: 'ada' });
    // Two links that differ only in capitals belong to two people.
    expect(kept.at(-1)).toContain(link);
    expect(await answer.text()).toBe('ada');
    expect(answer.headers.get('Cache-Control')).toBe('public, max-age=60');
  });
});
