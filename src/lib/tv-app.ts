/**
 * Where the Riftn TV app (Android TV, Google TV, Fire TV) is downloaded from.
 *
 * The APK is a GitHub release asset on Riftn/riftn-tv; `latest/download`
 * always resolves to the newest build. The short link is what people type into
 * the Downloader app with a remote: the edge worker 302s it to TV_APK_URL.
 * Keep TV_APK_URL in step with TV_APK_URL in CLOUDFLARE_WORKER_SEO.js.
 */
export const TV_APK_URL = 'https://github.com/Riftn/riftn-tv/releases/latest/download/riftn-tv.apk';
export const TV_SHORT_LINK = 'riftn.com/tvapk';
export const TV_APP_PAGE = '/tv-app';
