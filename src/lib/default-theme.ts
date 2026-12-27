/**
 * Winter Drops is the look for everyone who has not picked a theme.
 *
 * `dehub.theme` holds a theme only when somebody picked it (here or on their
 * account); no value means "the default". `dehub.defaultTheme` is this
 * device's default: 'winter', or 'system' once someone turned Winter off or
 * picked System. It outlives sign-out, which clears every other look.
 *
 * Before this, not picking was also saved as 'system'. The first load without
 * `dehub.defaultTheme` clears that old value, unless the signed-in account
 * itself chose System. The inline head script in index.html mirrors
 * `startingTheme`; keep them in sync.
 */
import { isChristmasDecorSeason } from '@/lib/christmas-decor';

export const THEME_KEY = 'dehub.theme';
export const DEFAULT_THEME_KEY = 'dehub.defaultTheme';
const NOTICE_KEY = 'dehub.winterNotice';
const FIRST_VISIT = 'first-visit';

function read(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked or full: the look lasts for this page only.
  }
}

export function defaultTheme(): 'winter' | 'system' {
  return read(DEFAULT_THEME_KEY) === 'system' ? 'system' : 'winter';
}

/** The account last used here chose System itself (UserPreferencesContext's mirror). */
function accountChoseSystem(): boolean {
  try {
    const prefs = JSON.parse(read('dehub.prefs::' + read('dehub.prefs.lastWallet')) || '{}');
    return prefs?.theme === 'system';
  } catch {
    return false;
  }
}

/** The theme to open with. Runs the one-time clean-up described above. */
export function startingTheme(): string {
  let saved = read(THEME_KEY);
  if (read(DEFAULT_THEME_KEY) === null) {
    // Every device that opened Riftn before had a theme saved. No theme means
    // a first visit, and "a new look" says nothing to someone who never saw
    // the old one: they hear about it once they are signed in.
    if (saved === null && read(NOTICE_KEY) === null) write(NOTICE_KEY, FIRST_VISIT);
    if (saved === 'system' && !accountChoseSystem()) {
      saved = null;
      write(THEME_KEY, null);
    }
    write(DEFAULT_THEME_KEY, 'winter');
  }
  // Old name for Winter.
  if (saved === 'christmas') return 'winter';
  return saved || defaultTheme();
}

/** Save a theme from the account, or null to go back to the default. */
export function saveTheme(value: string | null) {
  write(THEME_KEY, value);
}

/** Save a theme the person just picked on this device. */
export function savePickedTheme(value: string) {
  write(THEME_KEY, value);
  if (value === 'system' || value === 'winter') write(DEFAULT_THEME_KEY, value);
}

/** True until the toast about the Winter Drops default has shown to someone who did not pick it. */
export function winterNoticeDue(signedIn = false): boolean {
  const notice = read(NOTICE_KEY);
  return !read(THEME_KEY) && read(DEFAULT_THEME_KEY) === 'winter' &&
    (notice === null || (signedIn && notice === FIRST_VISIT));
}
/**
 * True until someone who picked another theme has been asked to get festive,
 * while it is Christmas. One mark covers both toasts, so whoever turned Winter
 * off is never asked to put it back on.
 */
export function festiveInviteDue(theme: string, now?: Date): boolean {
  return theme !== 'winter' && isChristmasDecorSeason(now) && [null, FIRST_VISIT].includes(read(NOTICE_KEY));
}
export function markWinterNoticeSeen() {
  write(NOTICE_KEY, '1');
}
