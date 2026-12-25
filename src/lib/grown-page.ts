/**
 * The first two pages of a grid stay small so it opens fast; every page after
 * them is twice the size, so tiles arrive faster than a flick passes them.
 * Page 3 of 10 becomes page 2 of 20, which starts exactly where page 2 of 10
 * ended: nothing is skipped or sent twice.
 */
export function grownPage(page: number, limit: number): { page: number; limit: number } {
  return page <= 2 ? { page, limit } : { page: page - 1, limit: limit * 2 };
}
