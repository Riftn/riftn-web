import { useSyncExternalStore } from 'react';

/**
 * Settings → Appearance: the phone bottom bar's colour ("theme", "gold" or
 * "badge", the colour of your badge tier)
 * and its middle button ("plus", "camera" or the Riftn mark). Both are personal choices, off
 * by default, saved per device. Gold is mirrored onto <html data-nav-gold>
 * so styles/nav-gold.css can dress the bar in every theme. The app keeps the
 * same choices under its own `navBarColour` / `navCentre` prefs, same keys.
 */

export type NavBarColour = 'theme' | 'gold' | 'badge';
export type NavCentre = 'plus' | 'camera' | 'riftn';

const COLOUR_KEY = 'riftn.nav.barColour';
const SHRINK_KEY = 'riftn.nav.shrink';
const FIVES_KEY = 'riftn.nav.fives';
const HOME_SWIPE_KEY = 'riftn.home.swipeCreate';
const CENTRE_KEY = 'riftn.nav.centre';

export const isNavBarColour = (v: unknown): v is NavBarColour => v === 'theme' || v === 'gold' || v === 'badge';
export const isNavCentre = (v: unknown): v is NavCentre => v === 'plus' || v === 'camera' || v === 'riftn';

function readKey(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function readColour(): NavBarColour {
  const v = typeof window === 'undefined' ? null : readKey(COLOUR_KEY);
  return isNavBarColour(v) ? v : 'theme';
}

function readCentre(): NavCentre | null {
  const v = typeof window === 'undefined' ? null : readKey(CENTRE_KEY);
  return isNavCentre(v) ? v : null;
}

let colour = readColour();
let centre = readCentre();
let shrink = readKey(SHRINK_KEY) === 'true';
let fives = readKey(FIVES_KEY) === 'true';
let swipeCreate = readKey(HOME_SWIPE_KEY) === 'true';

export function useHomeSwipeCreate() {
  return useSyncExternalStore(subscribe, () => swipeCreate, () => false);
}

export function setHomeSwipeCreate(next: boolean) {
  swipeCreate = next;
  save(HOME_SWIPE_KEY, String(next), 'false');
  emit();
}
const listeners = new Set<() => void>();

function mirror() {
  if (typeof document === 'undefined') return;
  // Gold and "My badge colour" share the dark bar; the badge one only swaps
  // its colour variables (components/app/NavBadgeTint).
  if (colour !== 'theme') document.documentElement.dataset.navGold = '';
  else delete document.documentElement.dataset.navGold;
}

mirror();

function save(key: string, value: string, fallback: string) {
  try {
    if (value === fallback) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

function emit() {
  for (const l of listeners) l();
}

export function setNavBarColour(next: NavBarColour) {
  if (next === colour) return;
  colour = next;
  save(COLOUR_KEY, next, 'theme');
  mirror();
  emit();
}

export function setNavCentre(next: NavCentre) {
  if (next === centre) return;
  centre = next;
  save(CENTRE_KEY, next, '');
  emit();
}

export function setNavShrink(next: boolean) {
  if (next === shrink) return;
  shrink = next;
  save(SHRINK_KEY, String(next), 'false');
  emit();
}

export function useNavShrink(): boolean {
  return useSyncExternalStore(subscribe, () => shrink, () => false);
}

/** A swipe on the bar moves on to the next five buttons instead of stopping anywhere. */
export function setNavFives(next: boolean) {
  if (next === fives) return;
  fives = next;
  save(FIVES_KEY, String(next), 'false');
  emit();
}

export function useNavFives(): boolean {
  return useSyncExternalStore(subscribe, () => fives, () => false);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== COLOUR_KEY && e.key !== CENTRE_KEY && e.key !== SHRINK_KEY && e.key !== FIVES_KEY && e.key !== HOME_SWIPE_KEY && e.key !== null) return;
    swipeCreate = readKey(HOME_SWIPE_KEY) === 'true';
    colour = readColour();
    centre = readCentre();
    shrink = readKey(SHRINK_KEY) === 'true';
    fives = readKey(FIVES_KEY) === 'true';
    mirror();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useNavBarColour(): NavBarColour {
  return useSyncExternalStore(subscribe, () => colour, () => 'theme' as NavBarColour);
}

export function useNavCentre(colourful = false): NavCentre {
  return useSyncExternalStore(subscribe, () => centre, () => null) ?? (colourful ? 'riftn' : 'plus');
}
