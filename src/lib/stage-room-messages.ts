/**
 * What arrives on a room's open live channels: reactions, the radio label,
 * subtitles and spoken translations. Anyone who can hear a Stage can also send
 * on them, so a reader here takes the shape it knows and drops the rest. One
 * odd message must never reach the screen, where it would close the room for
 * everybody in it.
 */
import type { StageCaptionMessage, StageCaptionTranslation } from '@/lib/stage-captions';
import type { StageDubAudio } from '@/lib/stage-dub';
import type { StageRadioLabel } from '@/lib/stage-radio';

const words = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const fields = (value: unknown): Record<string, unknown> =>
  (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});

export const STAGE_REACTIONS = [
  { id: 'heart', emoji: '❤️' },
  { id: 'fire', emoji: '🔥' },
  { id: 'clap', emoji: '👏' },
  { id: 'party', emoji: '🎉' },
  { id: 'rocket', emoji: '🚀' },
  { id: 'cold', emoji: '🥶' },
  { id: 'thumbsup', emoji: '👍' },
  { id: 'thumbsdown', emoji: '👎' },
  { id: 'poop', emoji: '💩' },
] as const;
const KNOWN_REACTIONS = new Set<string>(STAGE_REACTIONS.map((r) => r.emoji));

/** Reactions drawn at once. Past this they cover each other, and a slow phone can't keep up. */
export const MAX_FLOATING_REACTIONS = 60;

export function readReaction(payload: unknown): { emoji: string; wallet: string } | null {
  const sent = fields(payload);
  if (typeof sent.emoji !== 'string' || !KNOWN_REACTIONS.has(sent.emoji)) return null;
  return { emoji: sent.emoji, wallet: words(sent.wallet, 64) };
}

export function readRadioLabel(station: unknown): StageRadioLabel | null {
  const sent = fields(station);
  const name = words(sent.name, 120);
  if (!name) return null;
  const logo = words(sent.favicon, 2048);
  return {
    id: words(sent.id, 120),
    name,
    kind: sent.kind === 'track' ? 'track' : 'station',
    favicon: logo.startsWith('https://') ? logo : undefined,
    country: words(sent.country, 60),
    countrycode: words(sent.countrycode, 4),
    tags: words(sent.tags, 200),
    bitrate: typeof sent.bitrate === 'number' ? sent.bitrate : undefined,
  };
}

export function readCaption(payload: unknown): StageCaptionMessage | null {
  const sent = fields(payload);
  const id = words(sent.id, 80);
  const wallet = words(sent.wallet, 64).toLowerCase();
  if (!id || !wallet || typeof sent.text !== 'string') return null;
  return {
    id,
    wallet,
    name: words(sent.name, 60),
    text: sent.text.slice(0, 500),
    final: sent.final === true,
    kind: sent.kind === 'ai' ? 'ai' : 'speech',
    at: typeof sent.at === 'number' ? sent.at : 0,
  };
}

export function readCaptionTranslation(payload: unknown): StageCaptionTranslation | null {
  const sent = fields(payload);
  const id = words(sent.id, 80);
  const translations = Object.fromEntries(
    Object.entries(fields(sent.translations))
      .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0)
      .slice(0, 40)
      .map(([code, line]) => [code, line.slice(0, 1000)]),
  );
  return id && Object.keys(translations).length ? { id, translations } : null;
}

/** Someone reading in another language, and the paid block they hold for hearing it. */
export function readCaptionReader(entry: unknown): { lang: string; dub: string } | null {
  const sent = fields(entry);
  if (typeof sent.lang !== 'string' || !/^[a-z]{2}$/.test(sent.lang)) return null;
  return { lang: sent.lang, dub: words(sent.dub, 2048) };
}

/** 60 seconds of speech as base64 MP3 at 32 kbps, about twice the longest line. */
const MAX_CLIP_CHARS = 320_000;

export function readDubClip(payload: unknown): StageDubAudio | null {
  const sent = fields(payload);
  const id = words(sent.id, 80);
  const lang = words(sent.lang, 12);
  if (!id || !lang || typeof sent.audio !== 'string' || !sent.audio || sent.audio.length > MAX_CLIP_CHARS) return null;
  return { id, lang, audio: sent.audio };
}
