import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { defaultTheme, festiveInviteDue, markWinterNoticeSeen, savePickedTheme, saveTheme, startingTheme, winterNoticeDue } from '@/lib/default-theme';

const WALLET = '0xabc';
const account = (prefs: object) => {
  localStorage.setItem('dehub.prefs.lastWallet', WALLET);
  localStorage.setItem('dehub.prefs::' + WALLET, JSON.stringify(prefs));
};

/** Runs the inline head script from index.html against the same storage. */
function headScriptTheme(): string {
  const html = readFileSync('index.html', 'utf8');
  const start = html.indexOf("var t = localStorage.getItem('dehub.theme');");
  const end = html.indexOf("if (t === 'christmas')", start);
  expect(start).toBeGreaterThan(0);
  const t = new Function(html.slice(start, end) + 'return t;')() as string;
  return t === 'christmas' ? 'winter' : t;
}

describe('default theme', () => {
  beforeEach(() => localStorage.clear());

  it.each([
    ['a new visitor', null, null, 'winter', false],
    ["an old visitor's unpicked System", 'system', null, 'winter', true],
    ['an account that never picked', 'system', { dimLights: true }, 'winter', true],
    ['an account that picked System', 'system', { theme: 'system' }, 'system', false],
    ['a picked theme', 'hazy', null, 'hazy', false],
    ['System Light', 'system-light', null, 'system-light', false],
    ['picked Winter', 'winter', null, 'winter', false],
    ['the old Christmas name', 'christmas', null, 'winter', false],
  ])('%s', (_name, saved, prefs, expected, notice) => {
    if (saved) localStorage.setItem('dehub.theme', saved);
    if (prefs) account(prefs);
    expect(headScriptTheme()).toBe(expected);
    expect(startingTheme()).toBe(expected);
    expect(winterNoticeDue()).toBe(notice);
    // The next load agrees.
    expect(headScriptTheme()).toBe(expected);
    expect(startingTheme()).toBe(expected);
  });

  it('stays off once turned off, signed out included', () => {
    startingTheme();
    savePickedTheme('system');
    expect(winterNoticeDue()).toBe(false);
    saveTheme(null); // sign-out, and every signed-out load
    expect(defaultTheme()).toBe('system');
    expect(headScriptTheme()).toBe('system');
    expect(startingTheme()).toBe('system');
  });

  it('tells a new visitor only once they are signed in', () => {
    startingTheme();
    expect(winterNoticeDue()).toBe(false);
    expect(winterNoticeDue(true)).toBe(true);
    markWinterNoticeSeen();
    expect(winterNoticeDue(true)).toBe(false);
  });

  it('shows the notice once', () => {
    localStorage.setItem('dehub.theme', 'system');
    startingTheme();
    expect(winterNoticeDue()).toBe(true);
    markWinterNoticeSeen();
    expect(winterNoticeDue()).toBe(false);
    expect(startingTheme()).toBe('winter');
  });

  describe('the festive invite', () => {
    const CHRISTMAS = new Date(2026, 11, 25);

    it('asks someone on a theme they picked, once', () => {
      localStorage.setItem('dehub.theme', 'hazy');
      expect(festiveInviteDue(startingTheme(), CHRISTMAS)).toBe(true);
      markWinterNoticeSeen();
      expect(festiveInviteDue(startingTheme(), CHRISTMAS)).toBe(false);
    });

    it('never asks someone on Winter, picked or default', () => {
      expect(festiveInviteDue(startingTheme(), CHRISTMAS)).toBe(false);
      savePickedTheme('winter');
      expect(festiveInviteDue(startingTheme(), CHRISTMAS)).toBe(false);
    });

    it('never asks someone who turned Winter off', () => {
      startingTheme();
      markWinterNoticeSeen();
      savePickedTheme('system');
      expect(festiveInviteDue(startingTheme(), CHRISTMAS)).toBe(false);
    });

    it('stops after Christmas', () => {
      localStorage.setItem('dehub.theme', 'hazy');
      expect(festiveInviteDue(startingTheme(), new Date(2027, 0, 7))).toBe(false);
    });
  });
});
