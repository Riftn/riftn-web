import { afterEach, describe, expect, it, vi } from 'vitest';
import { postLookupStatus } from '../../CLOUDFLARE_WORKER_SEO.js';

describe('crawler post visibility', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each([
    [403, { error: 'This content is from a private account. Follow the creator to view.' }, 'private'],
    [403, { error: 'Access denied' }, 'unknown'],
    [429, {}, 'unknown'],
    [503, {}, 'unknown'],
    [404, { processing: true }, 'processing'],
    [404, {}, 'missing'],
    [200, { result: { tokenId: 123 } }, 'found'],
  ] as const)('classifies %i %j as %s', async (status, body, expected) => {
    vi.stubGlobal('fetch', async () => ({ status, ok: status === 200, json: async () => body }));
    expect(await postLookupStatus('123')).toBe(expected);
  });
});
