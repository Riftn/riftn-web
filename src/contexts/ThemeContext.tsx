import i18next from 'i18next';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { scrollerAccent } from '@/lib/scroller-colors';
import { IMMERSIVE_LIGHT, LIGHT_PAIRS, SCROLLER_LIGHT, isLightChoice } from '@/lib/theme-light';
import { loadThemeCss } from '@/lib/theme-css';
import { isSwitchingTheme, switchBehindCurtain } from '@/lib/theme-curtain';
import { badgeLightArtworkCss } from '@/lib/badge-light-artwork';
import { THEME_COLOR, themeTintAccent } from '@/lib/theme-color';
import { useSyncedPreference } from '@/contexts/UserPreferencesContext';
import { defaultTheme, saveTheme, startingTheme } from '@/lib/default-theme';
import { HALLOWEEN_THEME, isHalloweenDay, msUntilLocalMidnight, readHalloweenOptOut, writeHalloweenOptOut } from '@/lib/halloween-override';

const DIM_LIGHTS_STORAGE_KEY = 'dehub.dimLights';
const DIM_STRENGTH_STORAGE_KEY = 'dehub.dimStrength';
const THEME_HUES_STORAGE_KEY = 'dehub.themeHues';
const BRAND_COLORS_STORAGE_KEY = 'dehub.brandColors';

// Dim overlay opacity range mapped from the 0–100 strength slider.
const DIM_MIN_OPACITY = 0.12;
const DIM_MAX_OPACITY = 0.72;
const DEFAULT_DIM_STRENGTH = 50;

// Built-in theme colour each customisable theme ships with. A value of 0–359
// is a hue; negative values are special modes (see THEME_COLOR). Cosmic ships
// as White to preserve its classic white/grey nebula look.
export const DEFAULT_THEME_HUES: Record<string, number> = {
  glass: 185,
  cosmic: THEME_COLOR.WHITE,
  hazy: 260,
  swarms: 200,
  lavalamp: 20,
};

/** Normalise a stored theme-colour value: hues wrap to 0–359, sentinels pass through. */
function normaliseThemeColor(value: number): number {
  if (value < 0) return Math.round(value);
  return ((Math.round(value) % 360) + 360) % 360;
}

/**
 * System Light is System's layout in daylight colours. It is stored as its own
 * choice ('system-light') but runs as System everywhere: `theme` reads
 * 'system' so every System layout rule and check applies unchanged, and
 * <html data-system-tone="light"> switches the palette (styles/system-light.css).
 */
export const SYSTEM_LIGHT = 'system-light';
/**
 * Colourful is System with colour turned up: every category, voice room and
 * the bottom bar get their own colours (styles/colourful.css). Like System
 * Light it runs as System everywhere; <html data-colourful> adds the colour.
 */
export const COLOURFUL = 'colourful';
export { SCROLLER_LIGHT, isLightChoice, LIGHT_PAIRS };
export function effectiveTheme(choice: string): string {
  if (choice === IMMERSIVE_LIGHT) return 'immersive';
  if (choice === SCROLLER_LIGHT) return 'scroller';
  return choice === SYSTEM_LIGHT || choice === COLOURFUL ? 'system' : choice;
}
/** The stylesheet chunk a choice needs (Colourful's sits on top of System). */
export function themeCssKey(choice: string): string {
  return choice === COLOURFUL ? COLOURFUL : effectiveTheme(choice);
}
function stampTheme(choice: string) {
  const root = document.documentElement;
  root.dataset.theme = effectiveTheme(choice);
  if (choice === COLOURFUL) root.dataset.colourful = '';
  else delete root.dataset.colourful;
  root.dataset.systemTone = choice === SYSTEM_LIGHT || choice === SCROLLER_LIGHT || choice === IMMERSIVE_LIGHT ? 'light' : 'dark';
  // `only` stops a browser's own dark mode repainting a light theme grey.
  root.style.colorScheme = isLightChoice(choice) ? 'only light' : 'dark';
}

/**
 * Live is a dark room in every theme. While a screen holds a dark surface
 * (useDarkSurface), a light choice runs as its dark twin: System Light as
 * System, Minimal Light as Minimal. Nothing is saved; the choice comes back
 * the moment the screen closes.
 */
const DARK_TWIN: Record<string, string> = Object.fromEntries(
  Object.entries(LIGHT_PAIRS).map(([dark, light]) => [light, dark]),
);

type ThemeContextValue = {
  /** The theme that styles the app (System Light reads as 'system'). */
  theme: string;
  /** What the person picked, e.g. 'system-light'. Use for pickers. */
  themeChoice: string;
  setTheme: (value: string) => void;
  dimLights: boolean;
  setDimLights: (value: boolean) => void;
  /** Dim intensity as a 0–100 slider value. */
  dimStrength: number;
  setDimStrength: (value: number) => void;
  /** Resolved hue per customisable theme (user override or default). */
  themeHues: Record<string, number>;
  /** Set a theme's hue override; pass null to reset to the default. */
  setThemeHue: (theme: string, hue: number | null) => void;
  /**
   * Prominent colours (hex) extracted from the user's profile picture, used by
   * the Brand theme-colour mode. Shared across all themes and persisted.
   */
  brandColors: string[];
  /** Replace the stored brand palette (up to 3 hex colours). */
  setBrandColors: (colors: string[]) => void;
  /** Run a light theme as its dark twin until the returned release is called. */
  holdDarkSurface?: () => () => void;
};

function readStoredBrandColors(): string[] {
  try {
    const raw = window.localStorage.getItem(BRAND_COLORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 3);
  } catch {
    return [];
  }
}

function readStoredHues(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(THEME_HUES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed ?? {})) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        out[key] = normaliseThemeColor(value);
      }
    }
    return out;
  } catch {
    return {};
  }
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/**
 * Settling the sign-in sends every look setting again. A new but equal object
 * here redraws the whole app, so the one already in use stays.
 */
const sameSetting = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

export function ThemeProvider({ children, preview }: { children: ReactNode; preview?: 'scroller' | 'immersive' }) {
  const [savedTheme, setThemeState] = useState<string>(() =>
    typeof window === 'undefined' ? 'system' : startingTheme());

  const [darkHolds, setDarkHolds] = useState(0);
  const holdDarkSurface = useCallback(() => {
    setDarkHolds((n) => n + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setDarkHolds((n) => n - 1);
    };
  }, []);
  // Halloween: Horror paints for everyone until local midnight, without
  // touching the saved choice. Re-checked at midnight and whenever the tab
  // comes back (background timers can be throttled past midnight).
  const [halloween, setHalloween] = useState<boolean>(() =>
    typeof window !== 'undefined' && isHalloweenDay() && !readHalloweenOptOut());
  useEffect(() => {
    if (!halloween) return;
    const recheck = () => {
      if (!isHalloweenDay() || readHalloweenOptOut()) setHalloween(false);
    };
    const timer = window.setTimeout(recheck, msUntilLocalMidnight());
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [halloween]);
  const [pickedHere, setPickedHere] = useState(false);
  const baseTheme = (!pickedHere && preview) || (halloween ? HALLOWEEN_THEME : savedTheme);

  // What paints the app: the chosen look, or its dark twin while a live room is open.
  const theme = darkHolds > 0 ? DARK_TWIN[baseTheme] ?? baseTheme : baseTheme;

  const [dimLights, setDimLightsState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try { return window.localStorage.getItem(DIM_LIGHTS_STORAGE_KEY) === '1'; } catch { return false; }
  });

  const [dimStrength, setDimStrengthState] = useState<number>(() => {
    if (typeof window === 'undefined') return DEFAULT_DIM_STRENGTH;
    try {
      const stored = Number(window.localStorage.getItem(DIM_STRENGTH_STORAGE_KEY));
      return Number.isFinite(stored) && stored > 0 ? Math.min(100, stored) : DEFAULT_DIM_STRENGTH;
    } catch {
      return DEFAULT_DIM_STRENGTH;
    }
  });

  const [hueOverrides, setHueOverrides] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    return readStoredHues();
  });

  const [brandColors, setBrandColorsState] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    return readStoredBrandColors();
  });

  // ---- Per-user sync bridges ------------------------------------------------
  // Each `apply` reconciles an inbound synced value onto local state + the local
  // localStorage key (instant paint). Each setter calls `push*` to persist the
  // change to the signed-in account. See UserPreferencesContext.
  //
  // All five are registered with `resetOnLogout`: the look belongs to the
  // account, so signing out drops back to the default theme (no dim, no
  // hue/brand overrides) and signing back in restores the saved look.
  const applyTheme = useCallback((v: unknown) => {
    const saved = typeof v === 'string' && v ? (v === 'christmas' ? 'winter' : v) : null;
    setThemeState(saved ?? defaultTheme());
    saveTheme(saved);
  }, []);
  const { push: pushTheme } = useSyncedPreference<string | null>('theme', savedTheme, applyTheme, null, { resetOnLogout: true });

  const applyDimLights = useCallback((v: unknown) => {
    const val = v === true || v === '1' || v === 1;
    setDimLightsState(val);
    try { window.localStorage.setItem(DIM_LIGHTS_STORAGE_KEY, val ? '1' : '0'); } catch { /* ignore */ }
  }, []);
  const { push: pushDimLights } = useSyncedPreference('dimLights', dimLights, applyDimLights, false, { resetOnLogout: true });

  const applyDimStrength = useCallback((v: unknown) => {
    const n = Number(v);
    const val = Number.isFinite(n) && n > 0 ? Math.min(100, Math.max(0, Math.round(n))) : DEFAULT_DIM_STRENGTH;
    setDimStrengthState(val);
    try { window.localStorage.setItem(DIM_STRENGTH_STORAGE_KEY, String(val)); } catch { /* ignore */ }
  }, []);
  const { push: pushDimStrength } = useSyncedPreference('dimStrength', dimStrength, applyDimStrength, DEFAULT_DIM_STRENGTH, { resetOnLogout: true });

  const applyThemeHues = useCallback((v: unknown) => {
    const out: Record<string, number> = {};
    if (v && typeof v === 'object') {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        if (typeof val === 'number' && Number.isFinite(val)) out[k] = normaliseThemeColor(val);
      }
    }
    setHueOverrides(prev => (sameSetting(prev, out) ? prev : out));
    try { window.localStorage.setItem(THEME_HUES_STORAGE_KEY, JSON.stringify(out)); } catch { /* ignore */ }
  }, []);
  const { push: pushThemeHues } = useSyncedPreference('themeHues', hueOverrides, applyThemeHues, {}, { resetOnLogout: true });

  const applyBrandColors = useCallback((v: unknown) => {
    const clean = Array.isArray(v)
      ? v.filter((c): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 3)
      : [];
    setBrandColorsState(prev => (sameSetting(prev, clean) ? prev : clean));
    try { window.localStorage.setItem(BRAND_COLORS_STORAGE_KEY, JSON.stringify(clean)); } catch { /* ignore */ }
  }, []);
  const { push: pushBrandColors } = useSyncedPreference('brandColors', brandColors, applyBrandColors, [], { resetOnLogout: true });

  const shownTheme = useRef(theme);
  shownTheme.current = theme;
  const setTheme = useCallback((value: string) => {
    // A pick during Halloween means they want their own look back today.
    if (isHalloweenDay()) writeHalloweenOptOut();
    const change = () => { setPickedHere(true); setHalloween(false); setThemeState(value); };
    if (value === shownTheme.current && !isSwitchingTheme()) change();
    else void switchBehindCurtain(i18next.t('copy.dc380888c4e2', { defaultValue: 'Loading' }), () => loadThemeCss(themeCssKey(value)), change);
    saveTheme(value);
    pushTheme(value);
  }, [pushTheme]);

  const setThemeHue = useCallback((themeName: string, hue: number | null) => {
    setHueOverrides((prev) => {
      const next = { ...prev };
      if (hue === null) {
        delete next[themeName];
      } else {
        next[themeName] = normaliseThemeColor(hue);
      }
      try {
        window.localStorage.setItem(THEME_HUES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota / private-mode errors
      }
      pushThemeHues(next);
      return next;
    });
  }, [pushThemeHues]);

  const setBrandColors = useCallback((colors: string[]) => {
    const clean = colors.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 3);
    setBrandColorsState(clean);
    try {
      window.localStorage.setItem(BRAND_COLORS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota / private-mode errors
    }
    pushBrandColors(clean);
  }, [pushBrandColors]);

  const setDimLights = useCallback((value: boolean) => {
    setDimLightsState(value);
    try {
      window.localStorage.setItem(DIM_LIGHTS_STORAGE_KEY, value ? '1' : '0');
    } catch {
      // ignore quota / private-mode errors
    }
    pushDimLights(value);
  }, [pushDimLights]);

  const setDimStrength = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    setDimStrengthState(clamped);
    try {
      window.localStorage.setItem(DIM_STRENGTH_STORAGE_KEY, String(clamped));
    } catch {
      // ignore quota / private-mode errors
    }
    pushDimStrength(clamped);
  }, [pushDimStrength]);

  useLayoutEffect(() => {
    // Commit the chrome before painting consumers of the new theme.
    // War / Osaka / Jungle chrome is a separate CSS chunk (src/lib/theme-css.ts):
    // fetch it before stamping data-theme, or the switch paints the default
    // chrome for a beat. The token guards against a slow fetch landing after a
    // later switch.
    let cancelled = false;
    const pending = loadThemeCss(themeCssKey(theme));
    if (!pending) {
      stampTheme(theme);
      return;
    }
    const apply = () => {
      if (!cancelled) stampTheme(theme);
    };
    pending.then(apply, apply);
    return () => {
      cancelled = true;
    };
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.dimLights = dimLights ? 'true' : 'false';
  }, [dimLights]);

  useEffect(() => {
    const opacity = DIM_MIN_OPACITY + (DIM_MAX_OPACITY - DIM_MIN_OPACITY) * (dimStrength / 100);
    document.documentElement.style.setProperty('--dim-lights-opacity', opacity.toFixed(3));
  }, [dimStrength]);

  const themeHues = useMemo(() => ({ ...DEFAULT_THEME_HUES, ...hueOverrides }), [hueOverrides]);

  // Glass on the customisable themes is tinted with the picked Theme Color
  // (glass-surfaces.css). Every other theme keeps the fixed tint its sheet sets.
  // Labels on the accent take black or white from its brightness
  // (--scroller-on-accent), so every pick, black and white included, reads.
  const scroller = useMemo(() => effectiveTheme(theme) === 'scroller'
    ? scrollerAccent(themeHues.scroller, theme === SCROLLER_LIGHT)
    : null, [theme, themeHues.scroller]);
  useLayoutEffect(() => {
    if (!scroller) return;
    const root = document.documentElement.style;
    root.setProperty('--scroller-color', scroller.hex);
    root.setProperty('--scroller-hsl', scroller.hsl);
    root.setProperty('--scroller-on-accent', scroller.ink);
    root.setProperty('--scroller-on-accent-hsl', scroller.ink === '#000000' ? '0 0% 0%' : '0 0% 100%');
    if (scroller.mono) document.documentElement.dataset.scrollerMono = '';
    return () => {
      root.removeProperty('--scroller-color');
      root.removeProperty('--scroller-hsl');
      root.removeProperty('--scroller-on-accent');
      root.removeProperty('--scroller-on-accent-hsl');
      delete document.documentElement.dataset.scrollerMono;
    };
  }, [scroller]);

  const tintValue = theme in DEFAULT_THEME_HUES ? themeHues[theme] ?? DEFAULT_THEME_HUES[theme] : null;
  useEffect(() => {
    const root = document.documentElement.style;
    if (tintValue === null) root.removeProperty('--tint-accent');
    else root.setProperty('--tint-accent', theme === 'glass' && tintValue >= 0
      ? `hsl(${tintValue} 100% 45%)`
      : themeTintAccent(tintValue, brandColors));
  }, [theme, tintValue, brandColors]);

  // Memoized: ThemeProvider wraps the whole app and its consumers include the
  // feed and every themed component — a fresh value literal re-renders them all.
  const value = useMemo(
    () => ({ theme: effectiveTheme(theme), themeChoice: theme, setTheme, dimLights, setDimLights, dimStrength, setDimStrength, themeHues, setThemeHue, brandColors, setBrandColors, holdDarkSurface }),
    [theme, setTheme, dimLights, setDimLights, dimStrength, setDimStrength, themeHues, setThemeHue, brandColors, setBrandColors, holdDarkSurface],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

/** Isolated theme preview; gallery switches never save account preferences. */
export function ThemePreviewProvider({ children, initialTheme = 'system' }: { children: ReactNode; initialTheme?: string }) {
  const [theme, setTheme] = useState(initialTheme);

  useLayoutEffect(() => {
    let cancelled = false;
    const pending = loadThemeCss(themeCssKey(theme));
    const apply = () => {
      if (!cancelled) stampTheme(theme);
    };
    if (pending) pending.then(apply, apply);
    else apply();
    return () => { cancelled = true; };
  }, [theme]);

  const value = useMemo<ThemeContextValue>(() => ({
    theme: effectiveTheme(theme),
    themeChoice: theme,
    setTheme,
    dimLights: false,
    setDimLights: () => undefined,
    dimStrength: DEFAULT_DIM_STRENGTH,
    setDimStrength: () => undefined,
    themeHues: { ...DEFAULT_THEME_HUES },
    setThemeHue: () => undefined,
    brandColors: [],
    setBrandColors: () => undefined,
  }), [theme]);

  return <ThemeContext.Provider value={value}><style data-badge-light-artwork>{badgeLightArtworkCss}</style>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    // Safe fallback so components don't crash if provider is missing.
    return {
      theme: 'system',
      themeChoice: 'system',
      setTheme: () => {},
      dimLights: false,
      setDimLights: () => {},
      dimStrength: DEFAULT_DIM_STRENGTH,
      setDimStrength: () => {},
      themeHues: { ...DEFAULT_THEME_HUES },
      setThemeHue: () => {},
      brandColors: [],
      setBrandColors: () => {},
    } as ThemeContextValue;
  }
  return ctx;
}

/**
 * Keep this screen dark in every theme while it is mounted and `active`: a
 * light choice runs as its dark twin (see DARK_TWIN), so the page, its sheets
 * and its portals all paint exactly as they do in the dark theme.
 */
export function useDarkSurface(active = true) {
  const hold = useContext(ThemeContext)?.holdDarkSurface;
  useLayoutEffect(() => {
    if (!active || !hold) return;
    return hold();
  }, [active, hold]);
}
