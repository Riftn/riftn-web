import { describe, expect, it } from 'vitest';
import { phoneTiles } from './phone-mix-seats';
import { layoutTiles } from '@/lib/livepeer/guest-mixer';

const mic = { readyState: 'live', kind: 'audio' } as MediaStreamTrack;
const cam = { readyState: 'live', kind: 'video' } as MediaStreamTrack;
const seat = { id: 'guest-seat', uid: 12, label: '@Nina', muted: false };
const remote = { uid: 12, audio: mic, video: cam };

describe('phone live output', () => {
  it('uses the desktop portrait layout and keeps both guest tracks', () => {
    const tiles = phoneTiles([seat], [remote]);
    expect(tiles[0]).toMatchObject({ id: seat.id, audio: mic, video: cam });
    expect(layoutTiles(1 + tiles.length, 540, 960)).toEqual([
      { x: 0, y: 0, w: 540, h: 478 }, { x: 0, y: 482, w: 540, h: 478 },
    ]);
  });

  it('removes guest sound on mute and restores it without dropping the camera', () => {
    expect(phoneTiles([{ ...seat, muted: true }], [remote])[0]).toMatchObject({ video: cam, audio: null });
    expect(phoneTiles([seat], [remote])[0].audio).toBe(mic);
  });

  it('never sends an unapproved publisher or keeps a removed guest', () => {
    expect(phoneTiles([seat], [{ ...remote, uid: 15 }])[0]).toMatchObject({ video: null, audio: null });
    expect(phoneTiles([], [remote])).toEqual([]);
  });

  it('leaves the mic in place when the guest turns off their camera', () => {
    const ended = { readyState: 'ended' } as MediaStreamTrack;
    expect(phoneTiles([seat], [{ ...remote, video: ended }])[0]).toMatchObject({ video: null, audio: mic });
  });
});
