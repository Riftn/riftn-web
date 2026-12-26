import { describe, expect, it } from 'vitest';
import { localInputValue, reminderChoices, reminderWhen } from './reminder-times';

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const keys = (now: Date) => reminderChoices(now).map((choice) => choice.key);

describe('reminder times', () => {
  it('offers local times, all still to come', () => {
    const now = at(23, 10); // a Wednesday
    expect(reminderChoices(now)).toEqual([
      { key: 'hour', at: at(23, 11) },
      { key: 'evening', at: at(23, 18) },
      { key: 'tomorrow', at: at(24, 9) },
      { key: 'week', at: at(28, 9) },
    ]);
  });

  it('leaves out a choice that is over or says the same as another', () => {
    expect(keys(at(23, 17))).toEqual(['hour', 'tomorrow', 'week']);
    expect(keys(at(27, 10))).toEqual(['hour', 'evening', 'tomorrow']);
    expect(reminderChoices(at(28, 10)).at(-1)).toEqual({ key: 'week', at: new Date(2027, 0, 4, 9) });
  });

  it('says today, tomorrow or the date', () => {
    const now = at(23, 23);
    expect(reminderWhen(at(23, 23, 30), 'en-GB', now)).toBe('23:30');
    expect(reminderWhen(at(24, 0, 5), 'en-GB', now)).toBe('tomorrow 0:05');
    expect(reminderWhen(at(28, 9), 'en-GB', now)).toMatch(/^Mon.*28 Dec 9:00$/);
    expect(reminderWhen(at(24, 9), 'not a language', now)).toContain('9');
  });

  it('fills a local date and time input', () => {
    expect(localInputValue(at(3, 7, 5))).toBe('2026-12-03T07:05');
  });
});
