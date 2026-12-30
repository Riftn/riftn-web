import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installReturnGuard } from './return-guard';

const go = (type: 'pagehide' | 'pageshow') => window.dispatchEvent(Object.assign(new Event(type), { persisted: true }));
const reload = vi.fn();
let navigation: EventTarget | undefined;

const leave = (userInitiated: boolean, sameDocument = false) => navigation!.dispatchEvent(
  Object.assign(new Event('navigate'), { userInitiated, downloadRequest: null, destination: { sameDocument } }));

const listeners: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  reload.mockClear();
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation(((type: string, fn: EventListener, options?: boolean) => {
      listeners.push([target, type, fn, options]);
      add(type, fn, options);
    }) as typeof target.addEventListener);
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const [target, type, fn, options] of listeners.splice(0)) target.removeEventListener(type, fn, options as boolean);
});

describe('coming back to the page as it was left', () => {
  describe.each(['with', 'without'])('in a browser %s the Navigation API', (kind) => {
    beforeEach(() => {
      navigation = kind === 'with' ? new EventTarget() : undefined;
      vi.stubGlobal('navigation', navigation);
      document.body.innerHTML = '<a href="https://example.com"><b>Link</b></a><button>Pay</button>';
      installReturnGuard(reload);
    });
    const press = (selector: string) => document.querySelector(selector)!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    it('keeps it after a link', () => {
      press('b');
      if (navigation) leave(true);
      go('pagehide');
      go('pageshow');
      expect(reload).not.toHaveBeenCalled();
    });

    it('keeps it when the reader went by themselves, long after the last button', () => {
      press('button');
      if (navigation) leave(false, true);
      vi.advanceTimersByTime(60_000);
      go('pagehide');
      go('pageshow');
      expect(reload).not.toHaveBeenCalled();
    });

    it('loads again when a button of ours left for a payment', () => {
      press('button');
      vi.advanceTimersByTime(4000);
      if (navigation) leave(false);
      go('pagehide');
      go('pageshow');
      expect(reload).toHaveBeenCalledOnce();
    });

    it.each([
      ['signed in', () => localStorage.setItem('dehub_token', 'x')],
      ['switched accounts', () => localStorage.setItem('dehub.prefs.lastWallet', '0x2')],
      ['picked another look', () => localStorage.setItem('dehub.prefs::0x1', '{"theme":"war"}')],
    ])('loads again when somebody %s elsewhere', (_, change) => {
      localStorage.setItem('dehub.prefs.lastWallet', '0x1');
      go('pagehide');
      change();
      go('pageshow');
      expect(reload).toHaveBeenCalledOnce();
    });

    it('does nothing on a normal load', () => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
      expect(reload).not.toHaveBeenCalled();
    });
  });
});
