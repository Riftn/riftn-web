import { translateCopy as _translateCopy } from '@/i18n/copy';

const CDN_BASE = 'https://dehubcdn.ams3.cdn.digitaloceanspaces.com/';
const TAG = /\[soundtrack:(\d+):([^:]*):([^:\]]*):?([^\]]*)\]/;

const decodeField = (value: string) => {
  try { return decodeURIComponent(value); } catch { return value; }
};

export function parseSoundtrackTag(description?: string | null): { soundtrackUrl?: string; soundtrackTitle?: string; soundtrackCreator?: string } {
  const match = description?.match(TAG);
  if (!match) return {};
  const path = match[4]?.trim();
  let url: URL;
  try {
    url = new URL(path || `feed-audio/${match[1]}-audio.mp3`, CDN_BASE);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return {};
  } catch { return {}; }
  return {
    soundtrackUrl: url.href,
    soundtrackTitle: decodeField(match[2]) || _translateCopy('copy.46124e023603', { defaultValue: 'Sound' }),
    soundtrackCreator: decodeField(match[3]),
  };
}

/** The words a post was written with, without its song tag ([soundtrack:…]). */
export function stripSoundtrackTag(text: string): string {
  // The API cuts long descriptions short, often inside the tag's song link,
  // so an unclosed tag at the end goes too.
  return text.replace(/\[soundtrack:[^\]]*(?:\]|$)/g, '').trim();
}

export function buildSoundtrackTag(sound: { tokenId: string; title: string; creator: string; url?: string }): string {
  const path = sound.url?.startsWith(CDN_BASE) ? sound.url.slice(CDN_BASE.length) : sound.url;
  // Encode delimiters in metadata, leaving the optional URL as a single tail field.
  return `[soundtrack:${sound.tokenId}:${encodeURIComponent(sound.title)}:${encodeURIComponent(sound.creator)}${path ? `:${path.replace(/\]/g, '%5D')}` : ''}]`;
}

/** A post's song as the composer attaches it, for "use this sound". */
export function soundFromPost(url: string, title: string, creator?: string): { url: string; title: string; creator: string; tokenId: string; source: 'audius' | 'commons' | 'riftn' } {
  const src = /#.*\bsrc=(audius|commons)\b/.exec(url)?.[1] as 'audius' | 'commons' | undefined;
  const tokenId = src ? '0' : /feed-audio\/(\d+)-audio\./.exec(url)?.[1] ?? '0';
  return { url, title, creator: creator ?? '', tokenId, source: src ?? 'riftn' };
}
