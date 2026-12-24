import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../server/resvg.js', () => ({ resvgReady: async () => {} }));
vi.mock('@resvg/resvg-wasm', () => ({ Resvg: class {} }));
import { handleYearShareImage } from '../../server/year-share-image.js';

const address = `0x${'a'.repeat(40)}`;
const png = () => new Response('riftn', { headers: { 'Content-Type': 'image/png' } });
const env = { ASSETS: { fetch: async () => png() } };
const ctx = { waitUntil: () => {} };
const drawn = () => new Response('ada', { headers: { 'Content-Type': 'image/png', 'X-DeHub-Drawn': String(Date.now()), 'X-DeHub-Share-Card': 'year-v4' } });
const remove = vi.fn(async () => true);
const ask = (account: unknown) => handleYearShareImage(new Request('https://riftn.com/_og/year/v4/ada/2026.png'), env, ctx, 'ada', '2026', async () => account, undefined);

describe('the link picture of a year', () => {
  beforeEach(() => {
    remove.mockClear();
    vi.stubGlobal('caches', { default: { match: async () => drawn(), put: async () => {}, delete: remove } });
  });

  it.each([
    ['nobody switched it on', { address, username: 'ada' }],
    ['another year is on', { address, username: 'ada', sharedYears: [2025] }],
    ['the account cannot be read', null],
  ])('is only the Riftn card when %s, even with a drawn one stored', async (_, account) => {
    const answer = await ask(account);
    expect(await answer.text()).toBe('riftn');
    expect(answer.headers.get('Cache-Control')).toBe('no-store');
    expect(remove).toHaveBeenCalled();
  });

  it('is theirs once they switched it on, and is not kept long by anyone', async () => {
    const answer = await ask({ address, username: 'ada', sharedYears: [2026] });
    expect(await answer.text()).toBe('ada');
    expect(answer.headers.get('Cache-Control')).toBe('public, max-age=60');
  });
});
