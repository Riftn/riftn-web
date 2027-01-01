/**
 * What the overlay engine needs from a browser: pictures, typefaces, sounds,
 * words and a clock. Used by every web surface that draws a dressed overlay,
 * and by the broadcast painter.
 */
import i18n from 'i18next';
import { formatCount } from '@/lib/format-count';
import { buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { tokenLabel } from '@/lib/token-label';
import { RULE_SOUND_FILES } from './rules';
import { isCreatorMedia, isOverlayFont, isSheet, type OwnFont } from './fx/config';
import type { Host, Translate } from './fx/kit';
import { forgetWidths, ownFaceReady, ownFamily, sheetFacts, type FontId, type Picture, type Pictures, type SheetFacts } from './fx/pen';

const FONT_FILES: Partial<Record<FontId, string>> = {
  OverlayAnton: '/fonts/overlay/anton.woff2',
  OverlayMichroma: '/fonts/overlay/michroma.woff2',
  OverlayTiltNeon: '/fonts/overlay/tilt-neon.woff2',
  OverlayCinzel: '/fonts/overlay/cinzel.woff2',
  OverlayChakraPetch: '/fonts/overlay/chakra-petch.woff2',
  OverlayFrostSans: '/fonts/overlay/frost-sans.woff2',
  OverlayBarlowCondensed: '/fonts/overlay/barlow.woff2',
  OverlayDelaGothicOne: '/fonts/overlay/dela.woff2',
  OverlayTeko: '/fonts/overlay/teko.woff2',
  OverlayUnbounded: '/fonts/overlay/unbounded.woff2',
  OverlayDMSerifDisplay: '/fonts/overlay/dm-serif.woff2',
  OverlayPressStart: '/fonts/PressStart2P-Regular.ttf',
};
const asked = new Set<string>();

/** Load the typefaces an overlay uses, and only those. */
export function loadOverlayFonts(ids: Iterable<FontId>, own: Iterable<OwnFont> = []) {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return;
  for (const id of ids) {
    const file = FONT_FILES[id];
    if (!file || asked.has(id)) continue;
    asked.add(id);
    const face = new FontFace(id, `url(${file})`);
    document.fonts.add(face);
    face.load().then(forgetWidths, () => {
      // Tried again the next time it is asked for: a stream outlasts a bad connection.
      document.fonts.delete(face);
      asked.delete(id);
    });
  }
  for (const font of own) {
    if (asked.has(font.url) || !isOverlayFont(font.url)) continue;
    asked.add(font.url);
    const face = new FontFace(ownFamily(font.id), `url(${font.url})`);
    document.fonts.add(face);
    // Until it is here, and if it never comes, the look's own typeface stands in.
    face.load().then(() => ownFaceReady(font.id, capHeight(ownFamily(font.id))), () => {
      document.fonts.delete(face);
      asked.delete(font.url);
    });
  }
}

/** How tall a typeface's capitals are, in ems. */
function capHeight(family: string): number {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return 0;
  ctx.font = `400 200px "${family}"`;
  return (ctx.measureText('H').actualBoundingBoxAscent || 0) / 200;
}

const MAX_PICTURES = 48;
/** A sheet is a large picture once it is opened, so only a few are held. */
const MAX_SHEETS = 4;
const RETRY_MS = 20_000;

interface Entry {
  picture: Picture | null;
  failedAt: number;
  facts?: SheetFacts;
  stop: () => void;
}

/** Whether this browser plays a moving picture with its see-through parts by itself. Safari does not. */
const playsMoving = () => typeof ImageDecoder !== 'undefined';

/** Pictures by address, moving ones included. The oldest goes when there are too many. */
export class PictureStore implements Pictures {
  private entries = new Map<string, Entry>();
  private closed = false;

  /** `holds`: keep moving pictures on their first frame, for someone who asked for less motion. */
  constructor(private holds: () => boolean = prefersReduced) {}

  get(url: string, sheet?: string): Picture | null {
    if (sheet && !playsMoving() && isSheet(sheet) && this.takesSheet(sheet)) {
      const facts = sheetFacts(sheet)!;
      const whole = this.open(sheet);
      if (whole) {
        const frame = this.holds() ? 0 : Math.floor(performance.now() / facts.frameMs) % facts.frames;
        return { source: whole.source, width: facts.width, height: facts.height, sheet: { columns: facts.columns, rows: facts.rows, frame } };
      }
      // Nothing while it loads: the original would flash by as a still first.
      if (!this.entries.get(sheet)?.failedAt) return null;
    }
    return this.open(url);
  }

  private takesSheet(sheet: string): boolean {
    return this.entries.has(sheet) || [...this.entries.keys()].filter(isSheet).length < MAX_SHEETS;
  }

  private open(url: string): Picture | null {
    if (this.closed) return null;
    const hit = this.entries.get(url);
    if (hit && !(hit.failedAt && Date.now() - hit.failedAt > RETRY_MS)) return hit.picture;
    if (typeof Image === 'undefined') return null;
    if (!hit && this.entries.size >= MAX_PICTURES) {
      const oldest = this.entries.keys().next().value as string;
      this.entries.get(oldest)?.stop();
      this.entries.delete(oldest);
    }
    const entry: Entry = { picture: null, failedAt: 0, stop: () => undefined };
    this.entries.set(url, entry);
    const fail = () => {
      entry.picture = null;
      entry.failedAt = Date.now();
    };
    if (/\.webm$/i.test(url)) this.clip(url, entry, fail);
    else if (/\.(gif|webp)$/i.test(url) && isCreatorMedia(url) && typeof ImageDecoder !== 'undefined') void this.frames(url, entry).catch(() => this.still(url, entry, fail));
    else this.still(url, entry, fail);
    return null;
  }

  private still(url: string, entry: Entry, fail: () => void) {
    const image = new Image();
    // Without this a picture would taint the canvas the broadcast is read from.
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      const facts = sheetFacts(url);
      const right = !facts || !isSheet(url) || (image.naturalWidth === facts.width * facts.columns && image.naturalHeight === facts.height * facts.rows);
      if (image.naturalWidth > 0 && right) entry.picture = { source: image, width: image.naturalWidth, height: image.naturalHeight };
      else fail();
    };
    image.onerror = fail;
    image.src = url;
    entry.stop = () => {
      image.onload = image.onerror = null;
    };
  }

  private clip(url: string, entry: Entry, fail: () => void) {
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.onloadeddata = () => {
      if (video.videoWidth > 0) entry.picture = { source: video, width: video.videoWidth, height: video.videoHeight };
      if (!this.holds()) void video.play().catch(() => undefined);
    };
    video.onerror = fail;
    video.src = url;
    entry.stop = () => {
      video.onloadeddata = video.onerror = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }

  /** Animated GIF and WebP, one decoded frame held at a time. */
  private async frames(url: string, entry: Entry) {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) throw new Error('unavailable');
    const decoder = new ImageDecoder({ data: await res.arrayBuffer(), type: /\.gif$/i.test(url) ? 'image/gif' : 'image/webp' });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame: VideoFrame | null = null;
    let over = false;
    entry.stop = () => {
      over = true;
      if (timer) clearTimeout(timer);
      frame?.close();
      decoder.close();
      entry.picture = null;
    };
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
    const show = async (i: number) => {
      const { image } = await decoder.decode({ frameIndex: i });
      if (over) return image.close();
      frame?.close();
      frame = image;
      entry.picture = { source: image, width: image.displayWidth, height: image.displayHeight };
      if (count > 1 && !this.holds()) timer = setTimeout(() => void show((i + 1) % count).catch(() => undefined), Math.max(20, (image.duration ?? 100_000) / 1000));
    };
    await show(0);
  }

  close() {
    this.closed = true;
    this.entries.forEach((e) => e.stop());
    this.entries.clear();
  }
}

/** Play an overlay's sound: one of the built-in ones, or a file the creator uploaded. */
export function playOverlaySound(name: string, volume: number) {
  const src = RULE_SOUND_FILES[name] ?? (isCreatorMedia(name) ? name : null);
  if (!src || !(volume > 0) || typeof Audio === 'undefined') return;
  const audio = new Audio(src);
  audio.volume = Math.min(1, volume);
  void audio.play().catch(() => undefined);
  // An uploaded file is checked for length before it is saved; this holds for any that was not.
  window.setTimeout(() => audio.pause(), 12_000);
}

export const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function webHost(options: { t?: Translate; pictures: Pictures; reduced?: () => boolean; play?: Host['play'] }): Host {
  return {
    t: options.t ?? ((key, o) => String(i18n.t(key, o as never))),
    count: formatCount,
    money: (n) => Math.round(n).toLocaleString(i18n.language || undefined),
    tokens: () => tokenLabel(),
    name: (user) => personName(user),
    avatarUrl: (user) => (user?.address ? buildAvatarUrl(user.address, user.avatarImageUrl) ?? null : null),
    pictures: options.pictures,
    reduced: options.reduced ?? prefersReduced,
    play: options.play,
  };
}

/** One clock for every canvas of an overlay: 30 frames a second, none while the page is hidden. */
export class FrameClock {
  private jobs = new Set<(now: number) => void>();
  private raf = 0;
  private last = -1e9;

  add(job: (now: number) => void): () => void {
    this.jobs.add(job);
    if (!this.raf) this.raf = requestAnimationFrame(this.run);
    return () => {
      this.jobs.delete(job);
      if (!this.jobs.size && this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    };
  }

  private run = () => {
    this.raf = this.jobs.size ? requestAnimationFrame(this.run) : 0;
    const now = performance.now();
    if (now - this.last < 31) return;
    this.last = now;
    this.jobs.forEach((job) => job(now));
  };
}
