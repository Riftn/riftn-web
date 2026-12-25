import { describe, expect, it } from 'vitest';
import { createShareSoundWatch } from './share-sound-watch';

const play = (watch: ReturnType<typeof createShareSoundWatch>, from: number, to: number, level: number) => {
  let lost = 0;
  for (let now = from; now <= to; now += 1000) if (watch.tick(level, now)) lost += 1;
  return lost;
};

describe('share sound watch', () => {
  it('reports sound that stops as the creator changes tab, once', () => {
    const watch = createShareSoundWatch();
    expect(play(watch, 0, 9000, 0.4)).toBe(0);
    watch.moved(9500);
    expect(play(watch, 10_000, 30_000, 0)).toBe(1);
  });

  it('reports it again only after sound has come back', () => {
    const watch = createShareSoundWatch();
    play(watch, 0, 9000, 0.4);
    watch.moved(9500);
    play(watch, 10_000, 20_000, 0);
    play(watch, 21_000, 30_000, 0.4);
    watch.moved(30_500);
    expect(play(watch, 31_000, 40_000, 0)).toBe(1);
  });

  it('leaves a pause between songs alone', () => {
    const watch = createShareSoundWatch();
    watch.moved(1000);
    play(watch, 0, 20_000, 0.4);
    expect(play(watch, 21_000, 40_000, 0)).toBe(0);
  });

  it('says nothing about a share that never made a sound', () => {
    const watch = createShareSoundWatch();
    watch.moved(500);
    expect(play(watch, 0, 20_000, 0)).toBe(0);
  });
});
