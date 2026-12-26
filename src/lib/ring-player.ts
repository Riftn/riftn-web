/**
 * Plays ringtones: the built-in ones and your own. Loaded only when one is
 * needed, so the plain Riftn ring costs the page nothing.
 */
import type { RingtoneState } from './ringtone-choice';
import { drawRingtone, RING_FADE_SECONDS, RINGTONE_RATE, type RingtoneId } from './ringtone-tones';

const DB_NAME = 'riftn-ringtone';
const STORE = 'clip';
const LEVEL = 0.6;
/** Longer sounds are too heavy to open whole on a phone. */
export const RING_SOURCE_MAX_SECONDS = 600;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Ringtone storage is busy'));
  });
}

/** Keep the ringing part on this device. Only the newest one is kept. */
export async function keepClip(id: string, clip: Blob): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.objectStore(STORE).put(clip, id);
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

async function readClip(id: string): Promise<Blob | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(id);
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

/** Bar heights 0-1 for the wave of a sound. */
export function soundPeaks(buffer: AudioBuffer, bars: number): number[] {
  const samples = buffer.getChannelData(0);
  const block = Math.max(1, Math.floor(samples.length / bars));
  // Every 16th sample is plenty for a bar and keeps long songs quick.
  const peaks = Array.from({ length: bars }, (_, bar) => {
    let peak = 0;
    for (let i = bar * block; i < (bar + 1) * block && i < samples.length; i += 16) peak = Math.max(peak, Math.abs(samples[i]));
    return peak;
  });
  const top = Math.max(...peaks);
  return peaks.map(peak => (top > 0 ? Math.max(0.08, peak / top) : 0.08));
}

/** The chosen part as a mono WAV file. */
export function cutClip(buffer: AudioBuffer, start: number, length: number): Blob {
  const rate = buffer.sampleRate;
  const first = Math.min(buffer.length, Math.round(start * rate));
  const count = Math.max(0, Math.min(buffer.length - first, Math.round(length * rate)));
  const view = new DataView(new ArrayBuffer(44 + count * 2));
  const text = (at: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, count * 2, true);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (const channel of channels) sum += channel[first + i];
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, sum / channels.length)) * 32767), true);
  }
  return new Blob([view.buffer], { type: 'audio/wav' });
}

/** Something that can ring: opened sound, or a link the browser streams. */
export type Ringable = { start: number; length: number; fadeIn: boolean } & ({ buffer: AudioBuffer } | { url: string });

const tones = new Map<RingtoneId, AudioBuffer>();
function toneBuffer(ctx: AudioContext, id: RingtoneId): AudioBuffer {
  let buffer = tones.get(id);
  if (!buffer) {
    const samples = drawRingtone(id);
    buffer = ctx.createBuffer(1, samples.length, RINGTONE_RATE);
    buffer.getChannelData(0).set(samples);
    tones.set(id, buffer);
  }
  return buffer;
}

export function toneRing(ctx: AudioContext, id: RingtoneId): Ringable {
  const buffer = toneBuffer(ctx, id);
  return { buffer, start: 0, length: buffer.duration, fadeIn: false };
}

/** What the saved choice plays; null when its sound is gone. */
export async function savedRing(ctx: AudioContext, saved: RingtoneState): Promise<Ringable | null> {
  if (saved.pick !== 'own') return toneRing(ctx, saved.pick);
  const own = saved.own;
  if (!own) return null;
  if (own.saved) {
    try {
      const clip = await readClip(own.id);
      if (clip) {
        const buffer = await ctx.decodeAudioData(await clip.arrayBuffer());
        return { buffer, start: 0, length: buffer.duration, fadeIn: own.fadeIn };
      }
    } catch { /* fall through to the link */ }
  }
  return own.url ? { url: own.url, start: own.start, length: own.length, fadeIn: own.fadeIn } : null;
}

/** Loop a ring until the returned function is called. `onFail` runs if it can't sound. */
export function loopRing(ctx: AudioContext, ring: Ringable, onFail: () => void): () => void {
  if ('buffer' in ring) {
    const out = ctx.createGain();
    const now = ctx.currentTime;
    if (ring.fadeIn) {
      out.gain.setValueAtTime(LEVEL * 0.05, now);
      out.gain.linearRampToValueAtTime(LEVEL, now + RING_FADE_SECONDS);
    } else out.gain.value = LEVEL;
    out.connect(ctx.destination);
    const source = ctx.createBufferSource();
    source.buffer = ring.buffer;
    source.loop = true;
    source.loopStart = ring.start;
    source.loopEnd = ring.start + ring.length;
    source.connect(out);
    source.start(0, ring.start);
    return () => {
      try { source.stop(); } catch { /* already stopped */ }
      out.disconnect();
    };
  }
  let stopped = false;
  const audio = new Audio();
  const began = Date.now();
  const volume = () => {
    audio.volume = ring.fadeIn ? Math.min(1, Math.max(0.05, (Date.now() - began) / (RING_FADE_SECONDS * 1000))) : 1;
  };
  const keepInside = () => {
    volume();
    if (audio.currentTime >= ring.start + ring.length || audio.currentTime < ring.start - 0.75) audio.currentTime = ring.start;
  };
  const again = () => { audio.currentTime = ring.start; void audio.play().catch(() => undefined); };
  const fail = () => { if (!stopped) onFail(); };
  volume();
  audio.addEventListener('loadedmetadata', keepInside);
  audio.addEventListener('timeupdate', keepInside);
  audio.addEventListener('ended', again);
  audio.addEventListener('error', fail, { once: true });
  audio.src = ring.url;
  void audio.play().catch(fail);
  return () => {
    stopped = true;
    audio.pause();
    audio.removeEventListener('ended', again);
    audio.removeAttribute('src');
    audio.load();
  };
}
