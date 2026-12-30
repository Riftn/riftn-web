import type { YearSlide } from './year';

/** How long a page stays in a video, in seconds. Two bars of its song. */
export const FILM_PAGE = 4.8;
/** A story takes a minute. */
export const FILM_MOST = 12;

/** Whether this browser can write a video at all. */
export const canFilm = () => typeof VideoEncoder !== 'undefined';

export const filmLength = (pages: number) => {
  const s = Math.round(pages * FILM_PAGE);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const BEST: YearSlide['type'][] = ['hours', 'people', 'reach', 'hosted', 'post', 'kind', 'likers', 'streak'];
/** What is chosen before they touch anything: the opening, the page they came from, a few good ones and the closing card. */
export function firstPicks(slides: YearSlide[], page: number): number[] {
  const find = (type: YearSlide['type']) => slides.findIndex(s => s.type === type);
  const ends = [find('cover'), find('card'), page].filter(i => i >= 0);
  const picks = new Set(ends);
  for (const i of BEST.map(find)) if (i >= 0 && picks.size < 5) picks.add(i);
  return [...picks].sort((a, b) => a - b);
}

/** Tapped: in at the end, or out again. */
export const togglePick = (picks: number[], i: number) => (picks.includes(i) ? picks.filter(p => p !== i) : picks.length < FILM_MOST ? [...picks, i] : picks);
