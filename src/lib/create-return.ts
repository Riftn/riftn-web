/**
 * Where a creation was waiting when its payment left the page. The payment
 * comes back to the buy page, whose receipt then links back here.
 */
const KEY = 'riftn.create-return';
const HOUR = 60 * 60_000;

/** Remember this page until the returned cleanup runs. A payment that leaves the site never runs it. */
export function keepCreateReturn(): () => void {
  try {
    const { pathname, search } = window.location;
    sessionStorage.setItem(KEY, JSON.stringify({ path: pathname + search, at: Date.now() }));
  } catch { /* private mode */ }
  return clearCreateReturn;
}

export function clearCreateReturn() {
  try { sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}

export function createReturn(): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    const fresh = typeof saved?.path === 'string' && /^\/(?!\/)/.test(saved.path) && Date.now() - saved.at < HOUR;
    return fresh ? saved.path : null;
  } catch { return null; }
}
