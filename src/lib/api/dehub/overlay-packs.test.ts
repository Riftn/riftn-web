import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readCreatorPack, type CreatorPack } from '@/lib/live-overlay/fx/config';

const apiCall = vi.fn();
vi.mock('./core', () => ({ apiCall: (...a: unknown[]) => apiCall(...a), authedUpload: vi.fn(), UploadHttpError: class extends Error {} }));
import { browsePacks, isMissing, packVersions, readShared, sameLook, shareBody } from './overlay-packs';

const FONT = { id: 'f'.repeat(24), name: 'Mine', url: `https://media.riftn.com/overlay-files/${'a'.repeat(32)}.ttf`, license: 'own' };
const card = (over = {}) => ({ id: 'b'.repeat(24), name: 'Night', base: 'arena', version: 3, look: { accent: '#ff8800', power: 0.33333333 }, font: null, creator: { address: '0xA', username: 'mira' }, imports: 12, mine: false, ...over });

describe('shared looks', () => {
  beforeEach(() => apiCall.mockReset());

  it('remembers where a look came from, and which version it is', () => {
    const got = readShared(card())!;
    expect(got.pack.from).toEqual({ id: 'b'.repeat(24), v: 3 });
    expect(got.pack.base).toBe('arena');
    expect(got.imports).toBe(12);
  });

  it('keeps somebody else\'s look to what an overlay may do', () => {
    const got = readShared(card({ look: { accent: 'url(javascript:alert(1))', image: 'https://evil.example/x.png', power: 1e9, script: 'x' } }))!;
    expect(JSON.stringify(got.pack)).not.toMatch(/evil|javascript|script/);
    expect(got.pack.look.power ?? 0).toBeLessThanOrEqual(2);
    expect(readShared(card({ base: 'nope' }))).toBeNull();
    expect(readShared(card({ font: { ...FONT, url: 'https://evil.example/f.ttf' } }))!.font).toBeNull();
  });

  it('wears the typeface it came with, and sends its own by id', () => {
    const got = readShared(card({ font: FONT }))!;
    expect(got.pack.look.font).toBe(`own:${FONT.id}`);
    const body = shareBody(got.pack) as { font?: string; look: Record<string, unknown> };
    expect(body.font).toBe(FONT.id);
    expect(body.look.font).toBeUndefined();
  });

  it('is up to date after the trip, and not after a change', () => {
    const mine = readCreatorPack({ id: 'mine1', name: 'Night', base: 'arena', look: { accent: '#ff8800', power: 1 / 3 } }) as CreatorPack;
    const back = readShared(card({ look: { power: 0.3333, accent: '#ff8800' } }))!.pack;
    expect(sameLook(mine, back)).toBe(true);
    expect(sameLook({ ...mine, look: { ...mine.look, accent: '#ff8801' } }, back)).toBe(false);
  });

  it('skips a card it cannot read and carries on', async () => {
    apiCall.mockResolvedValue({ result: { items: [card(), null, { id: 3 }], nextCursor: 'n' } });
    const page = await browsePacks('new', '');
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBe('n');
  });

  it('only offers updates for looks that are still shared', async () => {
    apiCall.mockResolvedValue([{ id: 'a', version: 4, available: true }, { id: 'b', version: 9, available: false }]);
    expect([...(await packVersions(['a', 'b']))]).toEqual([['a', 4]]);
  });

  it('knows a server that has no gallery yet', () => {
    expect(isMissing({ httpStatus: 404 }) || isMissing({ status: 404 })).toBe(true);
    expect(isMissing(new Error('offline'))).toBe(false);
  });
});
