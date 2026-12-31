/**
 * Database questions that don't queue for the sign-in.
 *
 * supabase-js looks up the saved session before every request, and takes the
 * browser's lock for it (navigator.locks, so two tabs never renew a sign-in at
 * once). The browser hands that lock over in a task of its own, one asker after
 * the other. While a phone starts the app every one of those tasks stands
 * behind the drawing, so four questions asked together left 1 to 2 seconds
 * later, one by one.
 *
 * Only changing the session needs the lock. A saved session that is good for a
 * while yet, or none at all, is read straight away; while this tab is changing
 * it, or when it is about to run out, the library does it as before. Whoever
 * does need the lock shares one turn with the others who are waiting for it.
 */
import { navigatorLock, type LockFunc, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { PreviewAuthStorage } from './previewAuthStorage';

/** The library renews a session that has less than this left (its EXPIRY_MARGIN_MS). */
const RUNS_OUT_MS = 90_000;
/** What puts another session in place. */
const CHANGES = [
  'setSession', 'refreshSession', 'signOut', 'signUp', 'signInAnonymously', 'signInWithPassword', 'signInWithIdToken',
  'signInWithWeb3', 'exchangeCodeForSession', 'verifyOtp', 'updateUser',
] as const;

/** Longer than a sign-in is ever renewed for: past it the holder is a tab the phone froze with the lock in hand. */
export const LOCK_WAIT_MS = 10_000;

/** The browser's lock, taken over from a frozen tab. Without that every sign-in in this browser waits for good. */
async function lockOrTakeOver(name: string, run: () => Promise<void>): Promise<void> {
  let inside = false;
  try {
    await navigatorLock(name, LOCK_WAIT_MS, () => { inside = true; return run(); });
  } catch (error) {
    // The browser's own refusal is a DOMException; the library's carries the flag.
    const e = error as { name?: string; isAcquireTimeout?: boolean } | null;
    if (!e?.isAcquireTimeout && e?.name !== 'AbortError') throw error;
    // Another tab took it over from this one, which is awake after all and goes on.
    if (inside) return;
    await navigator.locks.request(name, { steal: true }, run);
  }
}

let waiting: { run: () => Promise<void>; fail: (reason: unknown) => void }[] = [];

/** The library's own lock, taken once for everybody in this tab who waits for it. They still go one by one. */
export const sharedLock: LockFunc = (name, timeout, run) => {
  if (!globalThis.navigator?.locks) return run();
  // Now or never: the timer that renews the session in time.
  if (timeout >= 0) return navigatorLock(name, timeout, run);
  return new Promise((resolve, fail) => {
    waiting.push({ run: () => run().then(resolve, fail), fail });
    if (waiting.length > 1) return;
    lockOrTakeOver(name, async () => {
      // The first stays in the list until it is done, so nobody asks for a second lock meanwhile.
      for (; waiting.length; waiting.shift()) await waiting[0].run();
    }).catch((reason) => {
      const left = waiting;
      waiting = [];
      left.forEach((one) => one.fail(reason));
    });
  });
};

function isGood(value: unknown): value is Session {
  const session = value as Session | null;
  return typeof session === 'object' && !!session?.access_token && !!session.refresh_token
    && !!session.expires_at && session.expires_at * 1000 - Date.now() > RUNS_OUT_MS;
}

export function readSessionQuickly({ auth }: Pick<SupabaseClient, 'auth'>, storage: PreviewAuthStorage | undefined): void {
  if (!storage || !auth) return;
  let changing = 0;
  for (const name of CHANGES) {
    const change = auth[name].bind(auth) as (...args: unknown[]) => Promise<unknown>;
    (auth as unknown as Record<string, typeof change>)[name] = (...args) => {
      changing++;
      return change(...args).finally(() => { changing--; });
    };
  }
  const inTurn = auth.getSession.bind(auth);
  const key = (auth as unknown as { storageKey: string }).storageKey;
  auth.getSession = async () => {
    // A sign-in that comes back in the address is taken in first.
    await auth.initialize();
    if (!changing) {
      try {
        const saved = await storage.getItem(key);
        const session: unknown = saved === null ? null : JSON.parse(saved);
        if (session === null) return { data: { session: null }, error: null };
        if (isGood(session)) return { data: { session }, error: null };
      } catch { /* the library knows what to do with it */ }
    }
    return inTurn();
  };
}
