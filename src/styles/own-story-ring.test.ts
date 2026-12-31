import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'stories.css'), 'utf8');

it('your own picture without a story has no ring', () => {
  expect(css).toContain("[data-story-tile]:is([data-own-face], ");
});

it('your own watched story keeps a faint ring, everyone else loses theirs', () => {
  expect(css).toContain("[data-seen='true']:not([data-kind='me'])) [data-st-avatar] { padding: 0; border-width: 0; }");
  expect(css).toContain("[data-kind='me'][data-seen='true'] [data-st-avatar] { border-color: var(--st-ring-seen); }");
  expect(css.match(/--st-ring-seen: /g)).toHaveLength(2);
});
