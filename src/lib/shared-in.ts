/**
 * What another app shared into the installed Riftn website (Android's share
 * menu, through `share_target` in public/manifest.json).
 *
 * The phone posts it to /app/share-in, where the service worker (public/sw.js)
 * keeps it in its own cache and opens /app/messages?sharedIn=1. The page reads
 * it from there, asks where it should go, and leaves it for that chat's
 * composer, which takes it once. A riftn.com/share link from another website
 * goes the same way, kept in the tab instead.
 */
export interface SharedIn {
  text: string;
  files: File[];
}

const CACHE = 'riftn-shared-in';
const META = '/share-in/meta';
const MAX_AGE_MS = 60 * 60_000;
export const SHARED_IN_PARAM = 'sharedIn';

interface Meta {
  at: number;
  title: string;
  text: string;
  url: string;
  files: { key: string; name: string; type: string }[];
}

export function isBareShareUrl(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text);
}

/** Android sends the page title and its link in whichever fields the other app filled in. */
export function sharedWords({ title = '', text = '', url = '' }: { title?: string; text?: string; url?: string }): string {
  const body = text.trim();
  const link = url.trim();
  const words = !link || body.includes(link) ? body : [body, link].filter(Boolean).join('\n');
  const head = title.trim();
  // A title only says something next to a bare link.
  if (head && isBareShareUrl(words)) return `${head}\n${words}`;
  return words || head;
}

/** What a riftn.com/share link carries, or null when it carries nothing to share. */
export function shareLinkWords(search: string): Pick<Meta, 'title' | 'text' | 'url'> | null {
  const params = new URLSearchParams(search);
  const read = (key: string, max: number) => Array.from((params.get(key) ?? '').trim()).slice(0, max).join('');
  const url = params.get('url')?.trim() ?? '';
  // Half an address leads nowhere, so a long one is left out, not cut.
  const link = { title: read('title', 200), text: read('text', 500), url: url.length <= 2000 && webAddress(url) ? url : '' };
  return link.url || link.text ? link : null;
}

/** A full http or https address. */
export function webAddress(value: string): boolean {
  try { return /^https?:$/.test(new URL(value).protocol); } catch { return false; }
}

/** Keeps a share link in this tab, so it is still there after signing in. */
export function keepShareLink(link: Pick<Meta, 'title' | 'text' | 'url'>): void {
  const meta: Meta = { ...link, at: Date.now(), files: [] };
  heldLink = meta;
  try { sessionStorage.setItem(CACHE, JSON.stringify(meta)); } catch { /* kept until the page reloads */ }
}

let heldLink: Meta | null = null;
function readShareLink(): Meta | null {
  try { return JSON.parse(sessionStorage.getItem(CACHE) ?? 'null') ?? heldLink; } catch { return heldLink; }
}

const fresh = (meta: Meta | null | undefined) => (meta && Date.now() - meta.at <= MAX_AGE_MS ? meta : null);

/** The waiting share, or null. It stays until `forgetSharedIn`, so signing in first does not lose it. */
export async function readSharedIn(): Promise<SharedIn | null> {
  const link = fresh(readShareLink());
  const fromLink = link && { text: sharedWords(link), files: [] };
  if (typeof caches === 'undefined') return fromLink;
  try {
    const cache = await caches.open(CACHE);
    const meta = fresh(await (await cache.match(META))?.json() as Meta | undefined);
    if (!meta || (link && link.at > meta.at)) return fromLink;
    const files: File[] = [];
    for (const entry of meta.files) {
      const blob = await (await cache.match(entry.key))?.blob();
      if (blob?.size) files.push(new File([blob], entry.name, { type: entry.type }));
    }
    const text = sharedWords(meta);
    return files.length || text ? { text, files } : null;
  } catch {
    return fromLink;
  }
}

export async function forgetSharedIn(): Promise<void> {
  heldLink = null;
  try { sessionStorage.removeItem(CACHE); } catch { /* nothing kept */ }
  try { await caches.delete(CACHE); } catch { /* nothing kept */ }
}

/** Group chats take photos and words. */
export const groupCanTake = (share: SharedIn) => share.files.every((f) => f.type.startsWith('image/'));

/** A document alone makes no post. */
export const postCanTake = (share: SharedIn) => !share.files.length || share.files.some((f) => /^(image|video|audio)\//.test(f.type));

export const dmShareKey = (address: string) => `dm:${address.toLowerCase()}`;
export const groupShareKey = (communityId: string) => `group:${communityId}`;
export const PUBLIC_SHARE_KEY = 'public';

let held: { key: string; share: SharedIn } | null = null;
const listeners = new Set<() => void>();

/** Leaves the share for one chat. It may already be open, so its composer is told. */
export function handOverShare(key: string, share: SharedIn): void {
  held = { key, share };
  listeners.forEach((listener) => listener());
}

/** The share left for this chat, once. */
export function takeShareFor(key: string | null | undefined): SharedIn | null {
  if (!key || held?.key !== key) return null;
  const { share } = held;
  held = null;
  return share;
}

export function onShareHandedOver(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
