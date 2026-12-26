import { z } from 'zod/v3';
import { withSoundWindow } from '../src/lib/sound-window.ts';
import { CDN, api, inArea, query, success, text, tool } from './account-mcp-kit.js';
import { only } from './account-mcp-shape.js';

/** Songs people may use under a post, a video or a moment. */

const SOURCES = [[/(^|\.)audius\.co$/, 'audius'], [/(^|\.)wikimedia\.org$/, 'commons'], [new RegExp(`^${new URL(CDN).hostname.replaceAll('.', '\\.')}$`), 'riftn']];
const sourceOf = value => { const u = new URL(value); return u.protocol === 'https:' && !u.port && !u.username && SOURCES.find(([host]) => host.test(u.hostname))?.[1]; };
export const song = z.object({
  title: text(200), artist: z.string().trim().max(200).default(''), song_url: z.string().url().max(2000).refine(sourceOf, 'Use a song_url from dehub_sounds.'),
  start_seconds: z.number().min(0).max(1800).default(0), end_seconds: z.number().min(1).max(3600).optional(),
}).strict().optional().describe('A song from dehub_sounds. start_seconds and end_seconds pick the part that plays.');

const part = s => withSoundWindow(s.song_url, s.start_seconds || s.end_seconds ? { start: s.start_seconds, end: s.end_seconds } : null, credit(s.song_url));
const credit = url => { const source = sourceOf(url), saved = new URLSearchParams(new URL(url).hash.slice(1)); return source === 'riftn' ? null : { source, page: saved.get('page') ?? undefined, license: saved.get('lic') ?? undefined, licenseUrl: saved.get('licUrl') ?? undefined }; };
/** The song as a post carries it, on a line of its own under the text. */
export const songTag = s => {
  const url = part(s), path = url.startsWith(CDN) ? url.slice(CDN.length) : url;
  return `\n[soundtrack:0:${encodeURIComponent(s.title)}:${encodeURIComponent(s.artist)}:${path.replaceAll(']', '%5D')}]`;
};
/** The song as a moment carries it. */
export const momentSong = s => JSON.stringify({ title: s.title, artist: s.artist, audioUrl: s.song_url.split('#')[0], startMs: Math.round(s.start_seconds * 1000), source: sourceOf(s.song_url) });

inArea('media');
tool('dehub_sounds', 'Find a song for a post or moment', 'Search free songs, or see what is popular. Pass a song from the answer as `song` when making a post, video or moment. `audius` has artists\' songs, `commons` has older and classical music.', {
  search: text(100).optional(), source: z.enum(['audius', 'commons']).default('audius'), offset: z.number().int().min(0).max(1000).default(0),
}, null, async (a, ctx) => {
  const { tracks = [], nextOffset } = await api({ ...ctx, token: '' }, `/sounds?${query({ q: a.search, source: a.source, offset: a.offset })}`);
  return success(only({ songs: tracks.map(t => only({ title: t.title, artist: t.artist, seconds: t.duration, song_url: withSoundWindow(t.streamUrl, null, { source: t.source, page: t.pageUrl, license: t.license, licenseUrl: t.licenseUrl }), license: t.license })), next_offset: nextOffset }));
}, { read: true, others: true });
