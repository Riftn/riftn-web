import { expect, it } from 'vitest';
import { covers, dayPlan, londonMinutes, lunches, minutesNow } from './day';

it('keeps London time, summer and winter', () => {
  expect(londonMinutes(Date.parse('2026-12-24T11:30:00Z'))).toBe(690);
  expect(londonMinutes(Date.parse('2026-07-01T11:30:00Z'))).toBe(750);
  expect(minutesNow('?hq=1&at=12:10')).toBe(730);
});

it('gives everyone half an hour between eleven and one, and sends you to someone who is there', () => {
  const eaten = lunches.map(() => 0);
  for (let minute = 0; minute < 1440; minute++) {
    const plan = dayPlan(minute);
    plan.forEach(({ lunch }, who) => {
      if (!lunch) return;
      eaten[who]++;
      expect(minute).toBeGreaterThanOrEqual(660); expect(minute).toBeLessThan(780);
      for (const other of covers[who]) expect(plan[other].lunch).toBe(false);
    });
  }
  expect(eaten).toEqual(lunches.map(start => start === null ? 0 : 30));
});

it('has Kai light one after his food and every few hours, and nobody else', () => {
  expect(dayPlan(735)[2]).toEqual({ lunch: true, smoke: false });
  expect(dayPlan(745)[2]).toEqual({ lunch: true, smoke: true });
  expect(dayPlan(902)[2]).toEqual({ lunch: false, smoke: true });
  expect(dayPlan(950)[2].smoke).toBe(false);
  for (let minute = 0; minute < 1440; minute++) expect(dayPlan(minute).filter(({ smoke }, who) => smoke && who !== 2)).toEqual([]);
});
