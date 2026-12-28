import { afterEach, describe, expect, it, vi } from 'vitest';
import type Hls from 'hls.js';
import { dropPiecesAhead, fetchPiecesAhead, withPiecesAhead } from './pieces-ahead';

vi.mock('./early-picture', () => ({ wantsEarly: () => false, feedEarly: () => undefined }));

const piece = (kind: string, n: number) => ({ start: n * 2, duration: 2, url: `${kind}${n}`, initSegment: { url: `${kind}-init` } });
const hls = {
  latestLevelDetails: { edge: 6, fragments: [0, 1, 2].map((n) => piece('v', n)) },
  audioTrack: 0,
  audioTracks: [{ details: { edge: 6, fragments: [0, 1, 2].map((n) => piece('a', n)) } }],
} as unknown as Hls;

const usual = vi.fn();
const Loader = () => {
  class Plain {
    stats = { loading: { start: 0, first: 0, end: 0 }, loaded: 0, total: 0 };
    context: unknown = null;
    load(...args: unknown[]) { usual(...args); }
    abort() { /* nothing running */ }
    destroy() { /* nothing held */ }
  }
  const { fLoader } = withPiecesAhead({ DefaultConfig: { loader: Plain } } as unknown as typeof Hls, {}) as { fLoader: new (c: object) => Plain };
  return new fLoader({});
};

function network() {
  const asked: { url: string; signal: AbortSignal; answer: (ok?: boolean) => void }[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, { signal }: { signal: AbortSignal }) => new Promise((resolve) => {
    asked.push({ url, signal, answer: (ok = true) => resolve({ ok, status: ok ? 200 : 404, arrayBuffer: async () => new ArrayBuffer(8) }) });
  })));
  return asked;
}

describe('pieces fetched ahead', () => {
  afterEach(() => {
    dropPiecesAhead();
    usual.mockClear();
    vi.unstubAllGlobals();
  });

  it('asks for picture, sound and both headers at once', () => {
    const asked = network();
    fetchPiecesAhead(hls, 3);
    expect(asked.map((a) => a.url)).toEqual(['v-init', 'v1', 'a-init', 'a1']);
    // Again for the same spot: nothing new.
    fetchPiecesAhead(hls, 3.5);
    expect(asked).toHaveLength(4);
  });

  it('gives up on the last spot when the pointer moves on', () => {
    const asked = network();
    fetchPiecesAhead(hls, 3);
    fetchPiecesAhead(hls, 1);
    const cut = asked.filter((a) => a.signal.aborted).map((a) => a.url);
    expect(cut).toEqual(['v1', 'a1']);
  });

  it('hands hls.js the download that is already running', async () => {
    const asked = network();
    fetchPiecesAhead(hls, 3);
    const onSuccess = vi.fn();
    Loader().load({ url: 'v1', frag: {} } as never, {} as never, { onSuccess } as never);
    asked.find((a) => a.url === 'v1')!.answer();
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
    expect(onSuccess.mock.calls[0][0].data.byteLength).toBe(8);
    expect(usual).not.toHaveBeenCalled();
  });

  it('falls back to the usual loader, for a piece it has not got or could not get', async () => {
    const asked = network();
    Loader().load({ url: 'v2', frag: {} } as never, {} as never, {} as never);
    expect(usual).toHaveBeenCalledTimes(1);
    fetchPiecesAhead(hls, 3);
    Loader().load({ url: 'v1', frag: {} } as never, {} as never, {} as never);
    asked.find((a) => a.url === 'v1')!.answer(false);
    await vi.waitFor(() => expect(usual).toHaveBeenCalledTimes(2));
  });
});
