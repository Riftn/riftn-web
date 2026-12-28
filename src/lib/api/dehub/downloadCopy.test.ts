import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestDownloadCopy } from './post-stats';

vi.mock('./core', () => ({ DEHUB_API_REQUEST_BASE: '', getAuthToken: () => null }));
vi.mock('@/lib/anon-view-id', () => ({ getAnonViewerId: () => 'viewer' }));

afterEach(() => { vi.unstubAllGlobals(); });

describe('creator ending on server copies', () => {
  const reply = (data: unknown) => ({ ok: true, json: async () => data });
  const copy = { status: true, state: 'ready', url: 'https://cdn.example/clip.mp4', bytes: 1250 };

  it('uses the device when a cached or queued copy predates the HD ending', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(reply(copy))
      .mockResolvedValueOnce(reply({ ...copy, state: 'building', endingVersion: 1 })));
    expect(await requestDownloadCopy(42)).toEqual({ kind: 'unavailable' });
    expect(await requestDownloadCopy(42)).toEqual({ kind: 'unavailable' });
  });

  it('waits for and saves the HD copy directly', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(reply({ status: true, state: 'building', endingVersion: 2 }))
      .mockResolvedValueOnce(reply({ ...copy, endingVersion: 2 })));
    expect(await requestDownloadCopy(42)).toEqual({ kind: 'building' });
    expect(await requestDownloadCopy(42)).toEqual({ kind: 'ready', url: copy.url, bytes: copy.bytes });
  });
});
