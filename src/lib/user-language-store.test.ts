import { expect, it } from 'vitest';
import { hasSquareAppLanguage } from './user-language-store';

it('keeps the language passed by the app only for embedded Square visits', () => {
  const page = { pathname: '/square', search: '?app=1&hl=tr' };
  expect(hasSquareAppLanguage(page, true)).toBe(true);
  expect(hasSquareAppLanguage(page, false)).toBe(false);
  expect(hasSquareAppLanguage({ ...page, pathname: '/build' }, true)).toBe(false);
  expect(hasSquareAppLanguage({ ...page, search: '?app=1' }, true)).toBe(false);
});
