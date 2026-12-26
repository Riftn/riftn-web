/**
 * Back from another site
 * ======================
 * Whoever presses Back to Riftn gets the page as they left it, at once: the
 * browser keeps it whole for some minutes, as long as the page may be reused
 * (`Cache-Control: no-cache` in CLOUDFLARE_WORKER_SEO.js; `no-store` forbids
 * it, and the whole site loaded again). For the app it is like a phone that was
 * locked for a while.
 *
 * It loads again where "as they left it" would be wrong:
 *  - our own code left for a sign-in or a payment: the button still turns;
 *  - somebody signed in, out or over, or changed settings, in another tab.
 */
const SETTINGS = ['dehub.prefs.lastWallet', 'dhb_kids_mode', 'user-preferred-language'];
/** Where the browser doesn't say who left: a press on a button may take this long to leave. */
const PRESS_MS = 30_000;

/** What the page was drawn for. */
function drawnFor(): string {
  try {
    const kept = SETTINGS.map(key => localStorage.getItem(key));
    // The key itself is renewed now and then, which changes nothing on the page.
    return JSON.stringify([!!localStorage.getItem('dehub_token'), ...kept, localStorage.getItem('dehub.prefs::' + kept[0])]);
  } catch {
    return '';
  }
}

interface LeavingEvent extends Event {
  userInitiated: boolean;
  downloadRequest: string | null;
  destination: { sameDocument: boolean };
}

export function installReturnGuard(reload: () => void = () => window.location.reload()): void {
  const { navigation } = window as unknown as { navigation?: EventTarget };
  let ourCodeLeft = false;
  let button = 0;
  let left = '';
  navigation?.addEventListener('navigate', (event) => {
    const { destination, downloadRequest, userInitiated } = event as LeavingEvent;
    if (!destination.sameDocument && downloadRequest === null) ourCodeLeft = !userInitiated;
  });
  if (!navigation) {
    document.addEventListener('click', (event) => {
      button = event.target instanceof Element && event.target.closest('a[href]') ? 0 : Date.now();
    }, { capture: true, passive: true });
  }
  window.addEventListener('pagehide', () => {
    if (!navigation) ourCodeLeft = Date.now() - button < PRESS_MS;
    left = drawnFor();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && (ourCodeLeft || drawnFor() !== left)) reload();
  });
}
