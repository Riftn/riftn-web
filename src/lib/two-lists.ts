interface PagedRows<T> {
  /** Newest first, as far as they are read. */
  rows: T[];
  /** Whether there are older rows still to read. */
  more: boolean;
}

/**
 * Two lists that are each read a page at a time, as one list, newest first.
 *
 * A list that has more to read says nothing yet about the days before its last
 * row. Rows of the other list from those days wait until it got there: shown
 * early, its next page would land between rows somebody is already reading and
 * push them away. `next` is the list those rows wait for.
 */
export function joinNewest<A, B>(
  first: PagedRows<A>,
  second: PagedRows<B>,
  at: (row: A | B) => number,
): { rows: Array<A | B>; next: 'first' | 'second' | null } {
  const reach = ({ rows, more }: PagedRows<A | B>) => (more && rows.length ? at(rows[rows.length - 1]) : -Infinity);
  const [a, b] = [reach(first), reach(second)];
  const from = Math.max(a, b);
  const rows = [...first.rows, ...second.rows].filter((row) => at(row) >= from).sort((x, y) => at(y) - at(x));
  if (!first.more && !second.more) return { rows, next: null };
  return { rows, next: second.more && (!first.more || b > a) ? 'second' : 'first' };
}
