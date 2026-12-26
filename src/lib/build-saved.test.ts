import { expect, it } from 'vitest';
import { savedRequestsForSection } from './build-saved';

it('applies the current filters and sort to saved rows in just the selected section', () => {
  const rows = ['open', 'in_progress', 'declined', 'completed', 'shipped', 'planned', 'open', 'open']
    .map((status, i) => ({ status, id: String(i), votes: i, category: i === 6 ? 'bug' : 'other' }));
  const ids = rows.slice(0, -1).map(row => row.id);
  const visible = (section: Parameters<typeof savedRequestsForSection>[2]) =>
    savedRequestsForSection(rows, ids, section, row => row.category === 'other',
      matches => matches.sort((a, b) => b.votes - a.votes)).map(row => row.id);
  expect(visible('requests')).toEqual(['5', '0']);
  expect(visible('shipping')).toEqual(['1']);
  expect(visible('declined')).toEqual(['2']);
  expect(visible('shipped')).toEqual(['4', '3']);
  ids.splice(1, 1);
  expect(visible('shipping')).toEqual([]);
});
