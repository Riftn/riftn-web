/**
 * Ask for an account from anywhere
 * ================================
 * A signed-out tap on something that needs an account always opens the sign-in
 * sheet. It never answers with a "please log in" message and nothing to press.
 *
 * Components can call openLoginModal from useAuth. Everything else (hooks,
 * contexts, plain helpers) calls this, and AfterSignIn, which is mounted on
 * every page, opens the same sheet. The button they pressed carries on by
 * itself once they are in (lib/after-sign-in), unless `then` or `path` says
 * what to do instead.
 */

export const ASK_SIGN_IN_EVENT = 'riftn:ask-sign-in';

export interface AskSignInOptions {
  /** Runs once they are signed in. */
  then?: () => void;
  /** Page to open once they are signed in. Survives a Google or Apple redirect. */
  path?: string;
}

export function askSignIn(options: AskSignInOptions = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<AskSignInOptions>(ASK_SIGN_IN_EVENT, { detail: options }));
}
