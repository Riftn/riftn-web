/**
 * Riftn desktop app downloads
 * ===========================
 * The Windows, Mac and Linux apps are built from desktop/ by
 * .github/workflows/desktop-app.yml and published as GitHub releases on this
 * repo. `releases/latest/download/<name>` always serves the newest build, so
 * the names below must match the workflow's "Collect" step exactly.
 *
 * @module lib/desktop-app
 */

export const DESKTOP_RELEASE_REPO = 'Riftn/riftn-web';
export const DESKTOP_RELEASE_API = `https://api.github.com/repos/${DESKTOP_RELEASE_REPO}/releases/latest`;
const LATEST = `https://github.com/${DESKTOP_RELEASE_REPO}/releases/latest/download`;

export const DESKTOP_FILES = {
  windows: 'Riftn-Setup-x64.exe',
  windowsMsi: 'Riftn-x64.msi',
  mac: 'Riftn-mac-universal.dmg',
  linux: 'Riftn-x86_64.AppImage',
  linuxDeb: 'Riftn-amd64.deb',
} as const;

export type DesktopFile = keyof typeof DESKTOP_FILES;

export function desktopDownloadUrl(file: DesktopFile): string {
  return `${LATEST}/${DESKTOP_FILES[file]}`;
}

export const ANDROID_APK_URL = 'https://github.com/Riftn/riftn-mobile/releases/latest/download/dehub.apk';
export const ANDROID_RELEASE_API = 'https://api.github.com/repos/Riftn/riftn-mobile/releases/latest';
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=io.dehub.mobile';
export const APP_STORE_URL = 'https://apps.apple.com/app/id6770382811';
