/**
 * Links that leave Riftn. Big sites everyone knows open straight away; any
 * other address goes through the "You're leaving Riftn" sheet first.
 * SafetyGate listens for the taps, this file only decides.
 */
const within = (host: string, list: readonly string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));

const OURS = ['riftn.com', 'dehub.io', 'dehub.net', 'therift.chat', 'lastchadstanding.com'];
const OUR_MEDIA = /^dehub[a-z0-9-]*\.[a-z0-9]+\.(?:cdn\.)?digitaloceanspaces\.com$/;

/** Places people know, where nobody else can put up a page that looks like the site itself. */
const KNOWN = [
  'youtube.com', 'youtu.be', 'x.com', 'twitter.com', 'instagram.com', 'tiktok.com', 'facebook.com', 'reddit.com', 'linkedin.com', 'twitch.tv', 'kick.com',
  'bsky.app', 'threads.net', 'threads.com', 'farcaster.xyz', 'wa.me', 'whatsapp.com', 'spotify.com', 'soundcloud.com', 'audius.co', 'wikipedia.org', 'justwatch.com',
  'apps.apple.com', 'music.apple.com', 'testflight.apple.com', 'play.google.com', 'support.google.com', 'apps.microsoft.com', 'f-droid.org',
  'etherscan.io', 'basescan.org', 'bscscan.com', 'polygonscan.com', 'arbiscan.io', 'solscan.io', 'opensea.io', 'coingecko.com', 'coinmarketcap.com',
  'dexscreener.com', 'polymarket.com', 'metamask.io', 'stripe.com', 'creativecommons.org', 'schema.org',
];
const SHORT = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'v.gd', 'ow.ly', 'cutt.ly', 'rb.gy', 'shorturl.at', 't.ly', 'rebrand.ly', 'buff.ly', 'tiny.cc', 's.id', 'lnkd.in', 'adf.ly', 'bl.ink'];
/** Our own channels and the share screen, on sites where anyone else can have a page too. By exact name: "riftn_support" is not us. */
const OUR_PAGES = [
  /^https:\/\/t\.me\/share\/url\?/i,
  /^https:\/\/t\.me\/(?:riftn_com|dehub_(?:vietnam|indonesia|hindi|dhb|dach|china|turkish|arabic))\/?$/i,
  /^https:\/\/discord\.gg\/dehub\/?$/i,
  /^https:\/\/github\.com\/(?:riftn|maldoteth)\//i,
];
const PROGRAMS = /\.(?:apk|apks|xapk|aab|ipa|exe|msi|msix|bat|cmd|com|scr|pif|vbs|ps1|jar|dmg|pkg|app|deb|rpm|appimage|sh|run|hta|lnk|iso|img)$/i;
const DOWNLOADS = /\.(?:zip|rar|7z|tar|gz|tgz|bz2|xz|cab|docm|xlsm|pptm)$/i;

/** The address of an ordinary web link that is not ours, or null. */
export function outsideUrl(href: string | null | undefined): URL | null {
  if (!href || !/^https?:\/\//i.test(href)) return null;
  try {
    const url = new URL(href);
    const host = url.hostname.toLowerCase();
    if (typeof window !== 'undefined' && host === window.location.hostname) return null;
    return within(host, OURS) || OUR_MEDIA.test(host) ? null : url;
  } catch {
    return null;
  }
}

export const isProgramLink = (url: URL) => PROGRAMS.test(url.pathname);
export const isDownloadLink = (url: URL) => isProgramLink(url) || DOWNLOADS.test(url.pathname);
export const isShortLink = (url: URL) => within(url.hostname.toLowerCase(), SHORT);
/** Letters from another alphabet can copy a known name ("аpple.com"). */
export const hasLookalikeLetters = (url: URL) => url.hostname.split('.').some((part) => part.startsWith('xn--'));

export function opensStraightAway(url: URL): boolean {
  if (url.username || url.password || isDownloadLink(url)) return false;
  return within(url.hostname.toLowerCase(), KNOWN) || OUR_PAGES.some((p) => p.test(url.href));
}

// ── Sites this person chose to always open ──────────────────────────────

const REMEMBER_KEY = 'riftn.openSites';
const bare = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, '');

function remembered(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(REMEMBER_KEY) || '[]');
    return Array.isArray(list) ? list.filter((h) => typeof h === 'string') : [];
  } catch {
    return [];
  }
}
export const isRememberedSite = (url: URL) => remembered().includes(bare(url));
export function rememberSite(url: URL): void {
  try {
    localStorage.setItem(REMEMBER_KEY, JSON.stringify([bare(url), ...remembered().filter((h) => h !== bare(url))].slice(0, 200)));
  } catch { /* Private mode: asks again next time. */ }
}

// ── Asking ──────────────────────────────────────────────────────────────

let asker: ((url: URL) => void) | null = null;
export function setLinkAsker(fn: typeof asker): void { asker = fn; }

export const openNow = (url: URL | string) => { window.open(String(url), '_blank', 'noopener,noreferrer'); };

/** window.open for an address somebody else wrote. */
export function openOutside(href: string): void {
  const url = outsideUrl(href);
  if (!url || !asker || opensStraightAway(url)) openNow(href);
  else asker(url);
}
