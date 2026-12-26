import { beforeEach, describe, expect, it } from 'vitest';
import { noteAutoOriginalTap, resetAutoOriginalStreak, setAutoTranslateEnabled } from '@/lib/auto-translate-setting';

describe('auto-translate off nudge', () => {
  beforeEach(() => {
    localStorage.clear();
    setAutoTranslateEnabled(true);
    resetAutoOriginalStreak();
  });

  it('offers the switch on the second post in a row', () => {
    expect(noteAutoOriginalTap(1_000_000)).toBe(false);
    expect(noteAutoOriginalTap(1_005_000)).toBe(true);
  });

  it('counts a title and body reverting together as one tap', () => {
    expect(noteAutoOriginalTap(1_000_000)).toBe(false);
    expect(noteAutoOriginalTap(1_000_100)).toBe(false);
  });

  it('a manual Translate breaks the streak', () => {
    noteAutoOriginalTap(1_000_000);
    resetAutoOriginalStreak();
    expect(noteAutoOriginalTap(1_005_000)).toBe(false);
  });

  it('shows at most once a day', () => {
    noteAutoOriginalTap(1_000_000);
    expect(noteAutoOriginalTap(1_005_000)).toBe(true);
    noteAutoOriginalTap(1_010_000);
    expect(noteAutoOriginalTap(1_015_000)).toBe(false);
  });

  it('stays quiet when auto-translate is already off', () => {
    setAutoTranslateEnabled(false);
    noteAutoOriginalTap(1_000_000);
    expect(noteAutoOriginalTap(1_005_000)).toBe(false);
  });
});
