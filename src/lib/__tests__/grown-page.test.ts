import { expect, it } from 'vitest';
import { grownPage } from '@/lib/grown-page';

it.each([10, 12])('reads every post once, in order, from pages of %i', (limit) => {
  const posts: number[] = [];
  for (let page = 1; page <= 8; page += 1) {
    const asked = grownPage(page, limit);
    const from = (asked.page - 1) * asked.limit;
    posts.push(...Array.from({ length: asked.limit }, (_, i) => from + i));
  }
  expect(posts).toEqual(posts.map((_, i) => i));
  expect(posts).toHaveLength(limit * 14);
});
