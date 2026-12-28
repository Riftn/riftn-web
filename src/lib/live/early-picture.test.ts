import { describe, expect, it } from 'vitest';
import type Hls from 'hls.js';
import type { Events, Fragment } from 'hls.js';
import { completeParts, feedEarly, showEarly, wantsEarly, watchTracks } from './early-picture';

const box = (name: string, size: number) => {
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, size);
  bytes.set([...name].map((c) => c.charCodeAt(0)), 4);
  return bytes;
};
const join = (...boxes: Uint8Array[]) => {
  const all = new Uint8Array(boxes.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of boxes) { all.set(b, at); at += b.length; }
  return all;
};

const EVENTS = { BUFFER_APPENDING: 'add', BUFFER_APPENDED: 'added', BUFFER_RESET: 'reset', MEDIA_DETACHED: 'detached', DESTROYING: 'bye' } as unknown as typeof Events;

let players = 0;
function player() {
  const handlers = new Map<string, (event: string, data?: unknown) => void>();
  const added: Uint8Array[] = [];
  const piece = { type: 'main', sn: 7, cc: 0, level: 0, url: `live${players++}/seg7` } as unknown as Fragment;
  const hls = {
    on: (event: string, handler: (event: string, data?: unknown) => void) => handlers.set(event, handler),
    trigger: (_: string, data: { data: Uint8Array }) => { added.push(data.data); },
    latestLevelDetails: { fragments: [piece] },
  } as unknown as Hls;
  watchTracks(hls, EVENTS);
  const emit = (event: string, data?: unknown) => handlers.get(event)!(event, data);
  return { hls, piece, added, emit };
}
const video = (currentTime: number, held: [number, number][] = []) => ({
  currentTime, buffered: { length: held.length, start: (i: number) => held[i][0], end: (i: number) => held[i][1] },
}) as unknown as HTMLVideoElement;

const PIECE = join(box('styp', 16), box('moof', 24), box('mdat', 100), box('moof', 24), box('mdat', 60));

describe('showing a piece while it downloads', () => {
  it('cuts out the parts that are all here', () => {
    expect(completeParts(PIECE.subarray(0, 100), 0)).toEqual({ parts: [], next: 0 });
    const first = completeParts(PIECE.subarray(0, 150), 0);
    expect(first.parts.map((p) => p.length)).toEqual([124]);
    expect(first.next).toBe(140);
    expect(completeParts(PIECE, first.next).parts.map((p) => p.length)).toEqual([84]);
  });

  it('adds each part once, as it lands', () => {
    const { hls, piece, added, emit } = player();
    emit('added', { type: 'video', frag: { cc: 0 } });
    showEarly(hls, video(20));
    expect(wantsEarly(piece)).toBe(true);
    const feed = feedEarly(piece)!;
    for (const here of [60, 141, 200, PIECE.length]) feed(PIECE.subarray(0, here));
    expect(added.map((p) => p.length)).toEqual([124, 84]);
  });

  it('leaves everyday loading alone', () => {
    const { hls, piece, emit } = player();
    emit('added', { type: 'video', frag: { cc: 0 } });
    expect(wantsEarly(piece)).toBe(false);
    showEarly(hls, video(20, [[18, 26]]));
    expect(wantsEarly(piece)).toBe(false);
  });

  it('waits for hls.js when the clock is not set for this run of video', () => {
    const { hls, piece, emit } = player();
    showEarly(hls, video(20));
    expect(wantsEarly(piece)).toBe(false);
    emit('added', { type: 'video', frag: { cc: 1 } });
    expect(wantsEarly(piece)).toBe(false);
  });

  it('stops for a newer jump and a closed player', () => {
    const { hls, piece, added, emit } = player();
    emit('added', { type: 'video', frag: { cc: 0 } });
    showEarly(hls, video(20));
    const feed = feedEarly(piece)!;
    showEarly(hls, video(5));
    feed(PIECE);
    expect(added).toEqual([]);
    emit('bye');
    expect(wantsEarly(piece)).toBe(false);
  });
});
