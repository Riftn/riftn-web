import { growingPage } from './growing-page';

/** Rows in the first two pages of a search; the ones after them are bigger. */
const SEARCH_PAGE_SIZE = 15;

/** Whole post cards are heavy to draw, tiles and people are not. */
export const MOST_CARDS = 30;
export const MOST_TILES = 60;

/** Page `n` (from 1) of a search or a topic, `most` rows at the end. */
export const searchPage = (n: number, most: number) => growingPage(n, SEARCH_PAGE_SIZE, most);

/**
 * Lays the pages of a list one below the other, each ordered by itself. A list
 * ordered as a whole weaves the rows of a new page in between the ones on
 * screen, which pushes away the post somebody is reading. A row that comes back
 * on a later page keeps its first place.
 */
export function layPages<T>(pages: readonly T[][], keysOf: (row: T) => string[], order: (rows: T[]) => T[]): T[] {
  const seen = new Set<string>();
  return pages.flatMap((page) => {
    const fresh = page.filter((row) => {
      const keys = keysOf(row);
      if (keys.some((key) => seen.has(key))) return false;
      keys.forEach((key) => seen.add(key));
      return true;
    });
    return order(fresh);
  });
}
