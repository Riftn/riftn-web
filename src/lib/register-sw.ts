/**
 * Service worker registration
 * ===========================
 * Registers /sw.js in production only. Dev is skipped because a SW + Vite HMR
 * fight each other (stale module graph, hard reloads). Registration waits until
 * the page has loaded so it never competes with the boot feed fetch / first paint for
 * bandwidth on a slow connection.
 *
 * @module lib/register-sw
 */

/** The worker fetches a page of its own: not beside the code the app starts with. */
const AFTER_LOAD_MS = 2000;
/** Well after everything this visit needs itself. */
const KEEP_HOME_AFTER_MS = 6000;

export function registerServiceWorker(): void {
  if (typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  // Never register in dev — HMR and a caching SW don't coexist cleanly.
  if (!import.meta.env.PROD) return;

  const register = () => {
    window.setTimeout(() => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Registration failure is non-fatal — the app works exactly as before,
        // just without offline/instant-repeat caching.
      });
      window.setTimeout(() => void import('./keep-home-start').then(m => m.keepHomeStart()).catch(() => {}), KEEP_HOME_AFTER_MS);
    }, AFTER_LOAD_MS);
  };
  // The app's code comes after the first posts, and by then the page has often
  // loaded already: that event does not come twice.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
