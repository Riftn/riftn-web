/**
 * Page `n` (from 1) of a list whose later pages are bigger: the first two are
 * `size` rows, then each doubles up to `most` (`size` times 2, 4, 8...).
 *
 * The first paint stays light, and whoever scrolls on is reading a long list:
 * one hard flick covers more rows than a small page holds, so it would wait at
 * the end for several of them in turn. Each page starts where the last ended.
 */
export function growingPage(n: number, size: number, most: number): { page: number; limit: number } {
  let limit = size;
  let start = 0;
  for (let i = 2; i <= n; i += 1) {
    start += limit;
    if (i > 2) limit = Math.min(limit * 2, most);
  }
  return { page: start / limit + 1, limit };
}
