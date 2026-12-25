import { beforeEach, describe, expect, it } from 'vitest';
import { SAVED_GIFS_MAX, readSavedGifs, sanitiseSavedGifs, writeSavedGifs } from './saved-gifs';

const gif = (n: number) => `https://media.giphy.com/media/${n}/200w.gif`;

describe('saved GIFs', () => {
  beforeEach(() => { writeSavedGifs([]); });

  it('keeps the order and drops repeats', () => {
    expect(writeSavedGifs([gif(2), gif(1), gif(2)])).toEqual([gif(2), gif(1)]);
    expect(readSavedGifs()).toEqual([gif(2), gif(1)]);
  });

  it('drops anything that is not a web address', () => {
    expect(sanitiseSavedGifs(['javascript:alert(1)', 'http://a.b/c.gif', 3, null, gif(1)])).toEqual([gif(1)]);
    expect(sanitiseSavedGifs('nope')).toEqual([]);
  });

  it('stops at the limit', () => {
    expect(sanitiseSavedGifs(Array.from({ length: SAVED_GIFS_MAX + 5 }, (_, n) => gif(n)))).toHaveLength(SAVED_GIFS_MAX);
  });
});
