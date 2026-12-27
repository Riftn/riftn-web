import { describe, expect, it } from 'vitest';
import { titleCaret, titleWithEmoji } from './emoji-target';

describe('titleWithEmoji', () => {
  it('puts the emoji at the caret', () => {
    titleCaret.current = 5;
    expect(titleWithEmoji('Merry Christmas', '🎄')).toEqual({ text: 'Merry🎄 Christmas', caret: 7 });
  });
  it('clamps a stale caret to the end', () => {
    titleCaret.current = 99;
    expect(titleWithEmoji('Hi', '🎄')).toEqual({ text: 'Hi🎄', caret: 4 });
  });
  it('refuses past the title limit', () => {
    titleCaret.current = 0;
    expect(titleWithEmoji('x'.repeat(139), '🎄')).toBeNull();
  });
});
