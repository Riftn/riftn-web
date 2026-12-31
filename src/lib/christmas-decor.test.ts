import { beforeEach, describe, expect, it } from 'vitest';
import {
  christmasDecorShown,
  getChristmasDecor,
  isChristmasDecorSeason,
  setChristmasDecor,
} from './christmas-decor';

describe('Christmas decorations end date', () => {
  it('shows through the last minute of 30 December, local time', () => {
    expect(isChristmasDecorSeason(new Date(2026, 11, 17, 12))).toBe(true);
    expect(isChristmasDecorSeason(new Date(2026, 11, 30, 23, 59, 30))).toBe(true);
  });

  it('switches itself off from 31 December, with no setting change', () => {
    expect(isChristmasDecorSeason(new Date(2026, 11, 31, 0, 0, 0))).toBe(false);
    expect(isChristmasDecorSeason(new Date(2027, 11, 20))).toBe(false);
    expect(christmasDecorShown(true, new Date(2026, 11, 31))).toBe(false);
  });

  it('needs the switch on, even in season', () => {
    expect(christmasDecorShown(false, new Date(2026, 11, 24))).toBe(false);
    expect(christmasDecorShown(true, new Date(2026, 11, 24))).toBe(true);
  });
});

describe('Christmas decorations switch', () => {
  beforeEach(() => {
    setChristmasDecor(false);
    window.localStorage.clear();
  });

  it('is off by default and saved on this device when turned on', () => {
    expect(getChristmasDecor()).toBe(false);
    setChristmasDecor(true);
    expect(window.localStorage.getItem('riftn.christmasDecor')).toBe('true');
    setChristmasDecor(false);
    expect(window.localStorage.getItem('riftn.christmasDecor')).toBeNull();
  });
});
