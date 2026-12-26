import { beforeEach, expect, it } from 'vitest';
import { __resetKeepsOriginal, keepsOriginal, noteOriginalFlip } from './dm-original-hold';

beforeEach(() => { localStorage.clear(); __resetKeepsOriginal(); });

it('keeps one person’s originals after going back twice, until two are translated again', () => {
  expect(noteOriginalFlip('0xA', 'original')).toBeNull();
  // Flipping the same line forward in between does not start over.
  expect(noteOriginalFlip('0xA', 'translation')).toBeNull();
  expect(noteOriginalFlip('0xa', 'original')).toBe('held');
  expect(keepsOriginal('0xA')).toBe(true);
  expect(keepsOriginal('0xB')).toBe(false);

  __resetKeepsOriginal(); // a reload
  expect(keepsOriginal('0xA')).toBe(true);
  expect(noteOriginalFlip('0xA', 'translation')).toBeNull();
  expect(noteOriginalFlip('0xA', 'translation')).toBe('released');
  expect(keepsOriginal('0xA')).toBe(false);
});
