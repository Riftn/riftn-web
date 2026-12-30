/**
 * Overlay open registry
 * =====================
 * Global count of currently-open modal overlays (bottom drawers, dialogs —
 * which are bottom sheets on mobile — side sheets, alert dialogs, the story
 * viewer) so page chrome can get out of the way while one is up. The sticky
 * feed nav pills sit at z-110 (they must top the in-feed post overlay) and the
 * mobile header at z-60, but overlay scrims are z-50 (dialog/sheet/alert) or
 * z-100 (drawer) — without this signal the chrome floats crisp above every
 * sheet's dimmed backdrop.
 *
 * `OverlayOpenTracker` is a render-nothing component that each overlay
 * primitive mounts INSIDE its portal, next to the scrim. Portal children only
 * exist while the overlay is open (Radix Presence), so the count is correct
 * for controlled and uncontrolled overlays alike, without relying on
 * onOpenChange (which never fires for programmatic `setOpen(true)`).
 */

import * as React from 'react';
import { settleAfterOverlayClose } from './scroll-freeze-watchdog';

let openOverlayCount = 0;
const listeners = new Set<() => void>();

function notifyListeners(changed: boolean) {
  wireBack();
  syncBackEntry();
  if (!changed) return;
  listeners.forEach((l) => l());
}

/** Calls back when the first sheet opens and when the last one closes. */
export function onOverlayChange(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

const hasOverlay = () => openOverlayCount > 0;

/** True while any registered overlay (drawer / dialog / sheet / …) is open. */
export function useAnyOverlayOpen(): boolean {
  return React.useSyncExternalStore(onOverlayChange, hasOverlay);
}

/** The same, for handlers that only need to know at the moment they run. */
export const isAnyOverlayOpen = hasOverlay;

/** Mount inside an overlay's portal (or open-only JSX) to register it. */
export function OverlayOpenTracker(): null {
  React.useEffect(() => {
    openOverlayCount++;
    notifyListeners(openOverlayCount === 1);
    return () => {
      openOverlayCount--;
      notifyListeners(openOverlayCount === 0);
      // Also covers uncontrolled dialogs and route unmounts, where the
      // drawer's onOpenChange callback never runs.
      settleAfterOverlayClose();
    };
  }, []);
  return null;
}

/*
 * Android Back closes the open sheet
 * ----------------------------------
 * On a phone, the system Back gesture is a browser history step. Overlays never
 * touched history, so Back with a sheet up ("Reacted by" from a notification,
 * a post's menu, a tip drawer) left the page — or the whole site, when the tab
 * was opened from a link — instead of closing the sheet.
 *
 * While any overlay is open on a touch screen, one extra history entry with the
 * same URL sits on top (react-router's `idx` is kept, so its own Back handling
 * is unaffected). Back pops that entry, and the topmost overlay is closed the
 * way Escape closes it (Radix and vaul both listen for it on the document, and
 * only the top layer answers). An overlay closed any other way removes the
 * entry again, unless a navigation from inside the sheet already replaced it.
 */
const SENTINEL = '__dehubOverlay';
let entryPushed = false;
/** The address the Back entry was pushed at (it copies the current URL). */
let entryHref = '';
let ignoreNextPop = false;
let backWired = false;

function touchScreen(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}

function onSentinel(): boolean {
  const state = window.history.state as Record<string, unknown> | null;
  return !!state && state[SENTINEL] === true;
}

function syncBackEntry() {
  if (typeof window === 'undefined') return;
  const want = openOverlayCount > 0 && touchScreen();
  if (want && !entryPushed) {
    window.history.pushState({ ...(window.history.state ?? {}), [SENTINEL]: true }, '');
    entryPushed = true;
    entryHref = window.location.href;
  } else if (!want && entryPushed) {
    entryPushed = false;
    if (onSentinel()) {
      ignoreNextPop = true;
      window.history.back();
    }
  }
}

function wireBack() {
  if (backWired || typeof window === 'undefined') return;
  backWired = true;
  window.addEventListener('popstate', () => {
    if (ignoreNextPop) {
      ignoreNextPop = false;
      settleViewers();
      return;
    }
    const top = viewers[viewers.length - 1];
    if (top && viewerDepth() < viewers.length) {
      // The same trap as below: a new address is a move forward, not Back.
      const stays = window.location.href !== viewerHref || top.current() === 'stays';
      // Done with at once: it is still on screen while it animates out.
      if (!stays) viewers.pop();
      settleViewers();
      return;
    }
    if (entryPushed && openOverlayCount > 0) {
      entryPushed = false;
      // Back off the entry lands on the same address it was pushed at. A
      // different address means something navigated forward on top of it
      // instead, such as the Google sign-in return clearing its token from the
      // address bar (location.hash = '') while "Signing you in" is up. That is
      // not Back: closing the sheet there cancelled the sign-in on every phone.
      // Keep the sheet and put a fresh entry on top of the new address.
      if (window.location.href !== entryHref) {
        syncBackEntry();
        return;
      }
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      // An overlay that refuses Escape (unsaved input) stays up: put the
      // entry back so the next Back is still caught.
      setTimeout(syncBackEntry, 0);
      return;
    }
    // Landed on an entry left behind by a sheet that navigated away: step past
    // it so Back never looks like it did nothing.
    if (openOverlayCount === 0 && onSentinel()) window.history.back();
    else settleViewers();
  });
}

/*
 * Android Back closes the full-screen viewer
 * ------------------------------------------
 * The same for a video, replay or photo opened full screen over a page: it had
 * no history entry either, so Back left the profile it was opened from. Kept
 * apart from the sheets above because a viewer is not an overlay to the page
 * chrome, and a sheet can open on top of one (or a photo on top of a sheet).
 * Each entry carries how many viewers are up at that point.
 */
const VIEWERS = '__riftnViewers';
type OnBack = () => void | 'stays';
const viewers: { current: OnBack }[] = [];
let viewerHref = '';

function viewerDepth(): number {
  const depth = (window.history.state as Record<string, unknown> | null)?.[VIEWERS];
  return typeof depth === 'number' ? depth : 0;
}

/** Brings the history entries in line with the viewers that are open. */
function settleViewers() {
  // A step back is still on its way: this runs again once it lands.
  if (ignoreNextPop) return;
  const depth = viewerDepth();
  if (viewers.length > depth) {
    window.history.pushState({ ...(window.history.state ?? {}), [VIEWERS]: viewers.length }, '');
    viewerHref = window.location.href;
  } else if (viewers.length < depth && !entryPushed) {
    ignoreNextPop = true;
    window.history.back();
  }
}

/**
 * While `open`, Back on a phone calls `onBack` instead of leaving the page.
 * `onBack` closes the viewer, or answers 'stays' when it only stepped back a
 * level inside it (comments, fullscreen).
 */
export function useBackCloses(open: boolean, onBack: OnBack) {
  const latest = React.useRef(onBack);
  latest.current = onBack;
  React.useEffect(() => {
    if (!open || !touchScreen()) return;
    wireBack();
    viewers.push(latest);
    queueMicrotask(settleViewers);
    return () => {
      const at = viewers.indexOf(latest);
      if (at >= 0) viewers.splice(at, 1);
      // After the tap that closed it, so a link followed from inside has
      // already moved on and its page is not stepped back from.
      queueMicrotask(settleViewers);
    };
  }, [open]);
}
