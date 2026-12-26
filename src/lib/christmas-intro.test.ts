import { beforeEach, describe, expect, it } from 'vitest';
import {
  christmasIntroPlan,
  christmasIntroSeenHere,
  christmasIntroSeenOnAccount,
  claimChristmasIntro, holdChristmasIntroForNewVisitor,
  isChristmasDay,
  isDecember,
} from './christmas-intro';

describe('Christmas intro on the local calendar', () => {
  it('shows the Christmas logo for the whole local 25th only', () => {
    expect(isChristmasDay(new Date(2026, 11, 24, 23, 59, 59, 999))).toBe(false);
    expect(isChristmasDay(new Date(2026, 11, 25))).toBe(true);
    expect(isChristmasDay(new Date(2026, 11, 25, 23, 59, 59, 999))).toBe(true);
    expect(isChristmasDay(new Date(2026, 11, 26))).toBe(false);
    expect(isChristmasDay(new Date(2026, 10, 25))).toBe(false);
    expect(isChristmasDay(new Date(2027, 11, 25))).toBe(true);
  });

  it('keeps the countdown on the spiral until Christmas Eve', () => {
    expect(christmasIntroPlan(new Date(2026, 11, 23, 23, 59))).toEqual({ scene: 'golden-spiral', countdown: true });
  });

  it('flies only on the 24th, from midnight through the end of the day', () => {
    for (const hour of [0, 23]) {
      expect(christmasIntroPlan(new Date(2026, 11, 24, hour))).toEqual({ scene: 'midnight-flyby', countdown: true });
    }
  });

  it('returns to the spiral with the holiday greeting from Christmas Day', () => {
    for (const day of [25, 31]) {
      expect(christmasIntroPlan(new Date(2026, 11, day))).toEqual({ scene: 'golden-spiral', countdown: false });
    }
  });

  it('keeps the intro out of November and January', () => {
    expect(isDecember(new Date(2026, 10, 24))).toBe(false);
    expect(isDecember(new Date(2027, 0, 1))).toBe(false);
  });
});

describe('Christmas intro once per person', () => {
  const dec = new Date(2026, 11, 16, 10);
  beforeEach(() => { window.localStorage.clear(); });

  it('plays on the first load only, marking the device the moment it starts', () => {
    expect(claimChristmasIntro(dec)).toBe(true);
    expect(window.localStorage.getItem('riftn.xmasIntroSeen')).toBe('2026');
    expect(claimChristmasIntro(dec)).toBe(false);
    expect(claimChristmasIntro(new Date(2026, 11, 20))).toBe(false);
  });

  it('leaves a new signed-out visitor alone on the first load, then plays on the next', () => {
    const day = new Date(2026, 11, 22);
    expect(holdChristmasIntroForNewVisitor(day)).toBe(true);
    expect(holdChristmasIntroForNewVisitor(day)).toBe(false);
    expect(claimChristmasIntro(day)).toBe(true);
    window.localStorage.clear();
    window.localStorage.setItem('dehub_wallet', '0xabc');
    expect(holdChristmasIntroForNewVisitor(day)).toBe(false);
  });

  it('skips on a new device when the account has seen it this season', () => {
    expect(claimChristmasIntro(dec, { xmasIntroSeen: '2026' })).toBe(false);
    expect(christmasIntroSeenHere(dec)).toBe(true);
  });

  it('plays again next December', () => {
    expect(claimChristmasIntro(dec)).toBe(true);
    expect(christmasIntroSeenOnAccount({ xmasIntroSeen: '2026' }, new Date(2027, 11, 2))).toBe(false);
    expect(claimChristmasIntro(new Date(2027, 11, 2), { xmasIntroSeen: '2026' })).toBe(true);
  });

  it('counts a play under the old once-a-day marker this December', () => {
    window.localStorage.setItem('riftn.christmasIntro.lastShown', '2026-12-15');
    expect(claimChristmasIntro(dec)).toBe(false);
  });

  it('never plays outside December', () => {
    expect(claimChristmasIntro(new Date(2026, 10, 30))).toBe(false);
  });
});
