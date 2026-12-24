import { expect, it } from 'vitest';
import { storedPostAspect, storedReplayAspect } from '@/lib/video-aspect';

const tall = { w: 720, h: 1280 };
const wide = { w: 1600, h: 900 };

it('lays a live card out in the shape of the last captured frame', () => {
  expect(storedPostAspect({ stream: { status: 'LIVE', frameSize: tall } })).toEqual({ storedAspect: 9 / 16, storedAspectShown: true });
  expect(storedPostAspect({ stream: { status: 'LIVE' } })).toEqual({ storedAspect: undefined, storedAspectShown: false });
});

it('uses the size of the replay once the live is over, not its last frame', () => {
  const stream = { status: 'ENDED', frameSize: tall, recording: { size: wide } };
  expect(storedReplayAspect(stream)).toBeCloseTo(16 / 9);
  expect(storedPostAspect({ stream }).storedAspectShown).toBe(true);
  // An older replay without a size: the last frame is only an estimate.
  expect(storedPostAspect({ stream: { status: 'ENDED', frameSize: tall, recording: { size: null } } })).toEqual({ storedAspect: 9 / 16, storedAspectShown: false });
});

it('leaves uploaded videos as they were', () => {
  expect(storedPostAspect({ videoInfo: { ...tall, v: 3 } })).toEqual({ storedAspect: 9 / 16, storedAspectShown: true });
  expect(storedPostAspect({ videoInfo: tall })).toEqual({ storedAspect: 9 / 16, storedAspectShown: false });
});
