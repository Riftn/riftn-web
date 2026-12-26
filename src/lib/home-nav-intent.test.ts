import { afterEach, expect, it } from 'vitest';
import { disarmHomeNavIntent, resolveHomeNavIntent } from './home-nav-intent';

afterEach(() => { disarmHomeNavIntent(); delete document.documentElement.dataset.theme; });

it('returns to the top first and refreshes on the next press', () => {
  expect(resolveHomeNavIntent(true)).toBe('scrollToTop');
  expect(resolveHomeNavIntent(true)).toBe('refresh');
});

it('refreshes on the first press in Scroller', () => {
  document.documentElement.dataset.theme = 'scroller';
  expect(resolveHomeNavIntent(false)).toBe('navigate');
  expect(resolveHomeNavIntent(true)).toBe('refresh');
});
