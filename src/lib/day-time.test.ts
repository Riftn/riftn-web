import { beforeEach, describe, expect, it, vi } from 'vitest';

const i18n = vi.hoisted(() => ({ language: 'en' }));
vi.mock('i18next', () => ({ default: i18n }));
vi.mock('@/i18n/date-locale', () => ({
  formatMessageTime: (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`,
}));
import { dayAt, dayRange, weekDay } from './day-time';

const year = new Date().getFullYear();
const at = (day: number, hour: number) => new Date(year, 11, day, hour, 5);

describe('days with a time', () => {
  beforeEach(() => { i18n.language = 'en'; });

  it('names the day in words, and the year only when it is another one', () => {
    expect(weekDay(at(28, 19))).toMatch(/^\w{3}, Dec 28$/);
    expect(weekDay(at(28, 19), 'long')).toMatch(/^\w+day, December 28$/);
    expect(weekDay(new Date(year - 2, 11, 28))).toContain(String(year - 2));
  });

  it('follows the language picked in Riftn', () => {
    i18n.language = 'fr';
    expect(weekDay(at(28, 19))).toMatch(/28 déc\./);
  });

  it('writes the second day only when it is another day', () => {
    expect(dayRange(at(28, 19), at(28, 21))).toMatch(/Dec 28 · 19:05 – 21:05$/);
    expect(dayRange(at(28, 19), at(29, 2))).toMatch(/Dec 28 · 19:05 – \w{3}, Dec 29 · 2:05$/);
    expect(dayRange(at(28, 19), null)).toBe(dayAt(at(28, 19)));
  });

  it('stays empty for a broken date', () => {
    expect(dayRange('nope')).toBe('');
  });
});
