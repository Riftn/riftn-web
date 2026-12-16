/**
 * Where the Riftn TV app (Android TV, Google TV, Fire TV) is downloaded from.
 *
 * The APK is a release file on the public RiftnApps/tv repo on git.riftn.com.
 * Riftn Git has no `latest/download` address, so the URL names the release;
 * move it when a new TV build is published. The short link is what people type into
 * the Downloader app with a remote: the edge worker 302s it to TV_APK_URL.
 * Keep TV_APK_URL in step with TV_APK_URL in CLOUDFLARE_WORKER_SEO.js.
 */
export const TV_APK_URL = 'https://git.riftn.com/RiftnApps/tv/releases/download/v0.4.8-test.69/riftn-tv.apk';
export const TV_SHORT_LINK = 'riftn.com/tvapk';
export const TV_APP_PAGE = '/tv-app';
