import { afterEach, expect, it, vi } from 'vitest';
import { isNewYear, lessMotion, stillByDevice } from '@/lib/new-year';
import { isNewYearNight, newYearSunrise } from '@/lib/new-year-sunrise';

afterEach(() => {
  document.documentElement.className = '';
  vi.unstubAllGlobals();
});

it('follows the computer until the person uses the Animations switch', () => {
  const { classList } = document.documentElement;
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(lessMotion()).toBe(true);
  classList.add('motion-chosen');
  expect(lessMotion()).toBe(false);
  classList.replace('motion-chosen', 'reduce-motion');
  expect(lessMotion()).toBe(true);
});

it('keeps fireworks off through New Year and in future years', () => {
  expect(isNewYear()).toBe(false);
  expect(isNewYear(new Date(2026, 11, 31))).toBe(false);
  expect(isNewYear(new Date(2027, 0, 1))).toBe(false);
  expect(isNewYear(new Date(2027, 0, 2, 23, 59))).toBe(false);
  expect(isNewYear(new Date(2028, 0, 1))).toBe(false);
});

it('keeps the sky full from midnight until sunrise', () => {
  const london = newYearSunrise('Europe/London');
  expect(isNewYearNight(new Date(2026, 11, 31, 23, 59, 59), london)).toBe(false);
  expect(isNewYearNight(new Date(2027, 0, 1, 0, 0, 0), london)).toBe(true);
  expect(isNewYearNight(new Date(2027, 0, 1, 7, 59), london)).toBe(true);
  expect(isNewYearNight(new Date(2027, 0, 1, 8, 0), london)).toBe(false);
  expect(isNewYearNight(new Date(2027, 0, 2, 3, 0), london)).toBe(false);
});

it('knows sunrise by time zone, old zone names too', () => {
  const hours = (zone: string) => newYearSunrise(zone) / 60;
  expect(hours('America/New_York')).toBe(7.5);
  expect(hours('Australia/Sydney')).toBe(6);
  expect(hours('Asia/Calcutta')).toBe(hours('Asia/Kolkata'));
  expect(hours('Atlantic/Reykjavik')).toBe(11.5);
  expect(hours('UTC')).toBe(7);
});

it('offers motion only where the device is what holds the show still', () => {
  const { classList } = document.documentElement;
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(stillByDevice()).toBe(true);
  classList.add('reduce-motion');
  expect(stillByDevice()).toBe(false);
  classList.replace('reduce-motion', 'motion-chosen');
  expect(stillByDevice()).toBe(false);
});
