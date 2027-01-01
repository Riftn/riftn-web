/**
 * Which device is this?
 * =====================
 * The download page (riftn.com/download, also /apk) leads with the file that
 * runs on the visitor's device: a Windows laptop gets the .exe, never the
 * Android APK it can't open. Pure functions of the user agent so they are easy
 * to test; `detectPlatform()` reads the live navigator.
 *
 * @module lib/device-platform
 */

export type DevicePlatform = 'windows' | 'mac' | 'linux' | 'android' | 'ios';

export const DEVICE_PLATFORMS: readonly DevicePlatform[] = ['windows', 'mac', 'linux', 'android', 'ios'];

export const DESKTOP_PLATFORMS: ReadonlySet<DevicePlatform> = new Set(['windows', 'mac', 'linux']);

export function isDevicePlatform(v: unknown): v is DevicePlatform {
  return typeof v === 'string' && (DEVICE_PLATFORMS as readonly string[]).includes(v);
}

/**
 * Platform for a user agent. `touchPoints` tells an iPad (which reports itself
 * as a Mac) from a real Mac. ChromeOS runs Android apps from Google Play, so it
 * gets the Android view.
 */
export function platformFromUserAgent(ua: string, touchPoints = 0): DevicePlatform {
  if (/android|CrOS/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/macintosh|mac os x/i.test(ua)) return touchPoints > 1 ? 'ios' : 'mac';
  if (/windows/i.test(ua)) return 'windows';
  if (/linux|x11|freebsd|openbsd/i.test(ua)) return 'linux';
  return 'windows';
}

export function detectPlatform(): DevicePlatform {
  if (typeof navigator === 'undefined') return 'windows';
  return platformFromUserAgent(navigator.userAgent || '', navigator.maxTouchPoints || 0);
}

/**
 * `?for=` on the download page. Old links used `for=desktop` (the computer
 * view) and `for=android`; `desktop` now means "whichever computer this is".
 */
export function platformFromParam(param: string | null, detected: DevicePlatform): DevicePlatform | null {
  const p = (param || '').toLowerCase();
  if (isDevicePlatform(p)) return p;
  if (p === 'iphone' || p === 'ipad') return 'ios';
  if (p === 'macos' || p === 'osx') return 'mac';
  if (p === 'win') return 'windows';
  if (p === 'desktop') return DESKTOP_PLATFORMS.has(detected) ? detected : 'windows';
  return null;
}

/** Set by the Riftn desktop app on every riftn.com page it shows. */
export interface DesktopAppMarker {
  version: string;
  os: 'windows' | 'mac' | 'linux';
  /** OBS is installed here, and the app can open it (0.1.3 on). */
  obs?: boolean;
}

export function desktopAppMarker(): DesktopAppMarker | null {
  if (typeof window === 'undefined') return null;
  const m = (window as unknown as { __RIFTN_DESKTOP__?: DesktopAppMarker }).__RIFTN_DESKTOP__;
  return m && typeof m.version === 'string' ? m : null;
}

/**
 * Brings OBS up for somebody streaming with it. Only the desktop app can start
 * a program; in a browser this does nothing.
 */
export function openObs(): void {
  if (desktopAppMarker()?.obs) window.location.href = 'riftn-obs:open';
}
