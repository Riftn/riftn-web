import { describe, expect, it } from 'vitest';
import { songPackets } from './year-film';
import { FILM_MOST, FILM_PAGE, filmLength, firstPicks, togglePick } from './year-film-picks';
import type { YearSlide } from './year';

const slides = ['cover', 'hours', 'clock', 'streak', 'people', 'tokens', 'reach', 'post', 'kind', 'card'].map(type => ({ type }) as YearSlide);
const types = (picks: number[]) => picks.map(i => slides[i].type);

describe('pages in a year video', () => {
  it('starts with the opening, a few good pages and the closing card, in the order of the year', () => {
    expect(types(firstPicks(slides, 0))).toEqual(['cover', 'hours', 'people', 'reach', 'card']);
  });
  it('always has the page they came from', () => {
    expect(types(firstPicks(slides, 2))).toEqual(['cover', 'hours', 'clock', 'people', 'card']);
  });
  it('works with a short year', () => {
    expect(firstPicks([{ type: 'cover' }] as YearSlide[], 0)).toEqual([0]);
  });
  it('plays in the order they were tapped', () => {
    let picks: number[] = [];
    for (const i of [4, 0, 9, 4, 4]) picks = togglePick(picks, i);
    expect(picks).toEqual([0, 9, 4]);
  });
  it('stays short enough for a story', () => {
    const full = Array.from({ length: FILM_MOST }, (_, i) => i);
    expect(togglePick(full, 40)).toBe(full);
    expect(FILM_MOST * FILM_PAGE).toBeLessThanOrEqual(60);
    expect([filmLength(5), filmLength(12)]).toEqual(['0:24', '0:58']);
  });
});

describe('the song under a year video', () => {
  it.each([1, 2, 5, 12])('is exactly as long as %i pages and stays inside the file', pages => {
    const packets = songPackets(pages);
    expect((packets.length * 1024) / 48000).toBeCloseTo(pages * FILM_PAGE, 6);
    expect(Math.max(...packets)).toBeLessThan(3669);
    expect(packets[0]).toBe(0);
  });
  it('runs on without a gap up to its own ending', () => {
    const packets = songPackets(2);
    const cut = packets.findIndex((p, i) => i > 0 && p !== packets[i - 1] + 1);
    expect(cut).toBe(2 * 225 - 75 + 1);
    // The ending repeats the song from the cut on, three packets early.
    expect(packets[cut]).toBe(2700 + 80 + 3 + 1);
  });
});
