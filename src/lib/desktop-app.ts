/**
 * Riftn desktop app downloads
 * ===========================
 * The Windows, Mac and Linux apps are built from desktop/ by
 * .github/workflows/desktop-app.yml. The files are published as a release on
 * the public RiftnApps/web repo on git.riftn.com. Riftn Git has no
 * `latest/download` address, so DESKTOP_TAG names the release to link; move it
 * when a new build is published. The names below must match the workflow's
 * "Collect" step exactly.
 *
 * @module lib/desktop-app
 */

const RELEASES_HOST = 'https://git.riftn.com';
export const DESKTOP_RELEASE_REPO = 'RiftnApps/web';
export const DESKTOP_TAG = 'desktop-v0.1.1';
export const DESKTOP_RELEASE_API = `${RELEASES_HOST}/api/v1/repos/${DESKTOP_RELEASE_REPO}/releases/latest`;
const LATEST = `${RELEASES_HOST}/${DESKTOP_RELEASE_REPO}/releases/download/${DESKTOP_TAG}`;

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

export const ANDROID_APK_URL = `${RELEASES_HOST}/RiftnApps/mobile/releases/download/v1.21.0/dehub.apk`;
export const ANDROID_RELEASE_API = `${RELEASES_HOST}/api/v1/repos/RiftnApps/mobile/releases/latest`;
export const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=io.dehub.mobile';
export const APP_STORE_URL = 'https://apps.apple.com/app/id6770382811';
