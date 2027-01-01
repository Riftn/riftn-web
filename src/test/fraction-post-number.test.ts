import { expect, it } from 'vitest';
import { fractionPostNumber, sharedTitles } from '../lib/fraction-post-number';

it('distinguishes posts with the same title using their original token IDs', () => {
  expect(fractionPostNumber('Sunset', 42)).toBe('#42');
  expect(fractionPostNumber('Sunset', '9007199254740993')).toBe('#9007199254740993');
});

it('leaves the existing untitled fallback as the only label', () => {
  for (const title of [null, undefined, '', '  \t ']) {
    expect(fractionPostNumber(title, '42')).toBeNull();
  }
});

it('does not repeat an ID already in the title or match a longer ID', () => {
  for (const title of ['42', ' #42 ', 'Post #42', 'Sunset (＃42)', 'Sunset # 42']) {
    expect(fractionPostNumber(title, '42')).toBeNull();
  }
  expect(fractionPostNumber('Sunset #420', '42')).toBe('#42');
});

it('does not display missing or malformed IDs', () => {
  for (const id of ['', ' ', 'unknown', '42/1', NaN]) {
    expect(fractionPostNumber('Sunset', id)).toBeNull();
  }
});

it('asks for a number only when two different posts share a title', () => {
  const row = (post_title: string | null, token_id: string) => ({ post_title, token_id });
  const shared = sharedTitles([row('Sunset', '1'), row(' Sunset ', '2'), row('Dawn', '3'), row('Dawn', '3'), row(null, '4'), row('', '5')]);
  expect([...shared]).toEqual(['Sunset']);
});
