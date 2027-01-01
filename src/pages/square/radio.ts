import { observeDetachedPlayback } from '@/lib/tab-playback';
import type { RadioStation } from '@/lib/api/radio-browser';

/** What the set is doing: silent, fetching a station, playing one, or stuck with one that does not answer. */
export type Tuned = 'off' | 'tuning' | 'on' | 'broken';

/** How loud the stand is from so far away: full in front of it, a third after a few steps, a murmur across the square, and nothing past it. */
export const carries = (away: number) => away >= FAR ? 0 : Math.min(1, (FAR - away) / 6) / (1 + (Math.max(0, away - 3) / 4.5) ** 2);
/** A station is only fetched this close, and kept a little longer, so nobody at the edge hears it come and go. */
const FAR = 40, NEAR = 36;
/** How long a station gets to answer, in milliseconds. */
const PATIENCE = 12_000;

/** The stations a page may play: over a safe line, and a plain stream rather than a list of them. Each name once. */
export function playable(stations: readonly RadioStation[]) {
  const names = new Set<string>();
  return stations.filter(({ name, url, url_resolved }) => {
    const from = url_resolved || url, known = name.trim().toLowerCase();
    if (!from.startsWith('https://') || /\.(m3u8?|pls|asx)(\?|$)/i.test(from) || names.has(known)) return false;
    names.add(known); return true;
  });
}

/** Riftn Radio, coming out of the stand. The browser plays the stream by itself, so it costs next to nothing. */
export function wireless(air: AudioContext, out: AudioNode) {
  const dull = air.createBiquadFilter(), level = air.createGain(), side = air.createStereoPanner(), meter = air.createAnalyser(), bass = new Uint8Array(4);
  dull.type = 'lowpass'; level.gain.value = 0; meter.fftSize = 256; meter.smoothingTimeConstant = 0.3; dull.connect(level).connect(side).connect(out);
  let set: HTMLAudioElement | null = null, unwatch = () => {}, url = '', playing = '', state: Tuned = 'off', since = 0, held = false, mean = 0, tell: (state: Tuned) => void = () => {};
  const be = (next: Tuned) => { if (next !== state) { state = next; tell(next); } };
  const build = () => {
    const made = new Audio(); made.crossOrigin = 'anonymous'; made.preload = 'none';
    const from = air.createMediaElementSource(made); from.connect(dull); from.connect(meter);
    made.addEventListener('playing', () => { if (playing) be('on'); }); made.addEventListener('waiting', () => { if (playing && state === 'on') { since = performance.now(); be('tuning'); } });
    for (const event of ['error', 'ended']) made.addEventListener(event, () => { if (playing) be('broken'); });
    // Music somebody starts in another tab goes first, until they touch this one again.
    unwatch = observeDetachedPlayback(made, () => { held = true; off(); });
    return made;
  };
  const press = () => { void set?.play().catch((error: DOMException) => { if (error.name === 'NotAllowedError') since = Infinity; else if (playing && error.name !== 'AbortError') be('broken'); }); };
  // A live stream that waited is behind, so it is dropped rather than paused.
  const off = () => { if (playing && set) { playing = ''; set.pause(); set.removeAttribute('src'); set.load(); } be('off'); };
  return {
    /** Which station, or nothing for silence, and who wants to know how it goes. */
    tune(to: string, told: (state: Tuned) => void) { tell = told; if (to !== url) { url = to; held = false; } else if (to && state === 'broken') playing = ''; },
    /** Called on every frame. on: whether it may be heard. It answers how much of the air it fills. */
    step(away: number, aside: number, on: boolean) {
      const wanted = on && !!url && !held && away < (playing ? FAR : NEAR), now = performance.now();
      if (!wanted) { level.gain.setTargetAtTime(0, air.currentTime, 0.25); if (playing && (!url || held || away >= FAR || air.state !== 'running' || level.gain.value < 0.004)) off(); return 0; }
      if (playing !== url) { set ??= build(); playing = url; since = now; set.src = url; be('tuning'); press(); }
      if (state === 'tuning' && now - since > PATIENCE) be('broken');
      const loud = carries(away); level.gain.setTargetAtTime(loud, air.currentTime, 0.12); dull.frequency.setTargetAtTime(1800 + 16_000 * loud, air.currentTime, 0.2); side.pan.setTargetAtTime(aside, air.currentTime, 0.08);
      return state === 'on' ? loud : 0;
    },
    /** The thump of the music right now, from nought to one, or null while there is none. */
    thump() { if (state !== 'on') return null; meter.getByteFrequencyData(bass); const now = (bass[0] + bass[1] + bass[2]) / 765; mean += (now - mean) * 0.04; return Math.min(1, Math.max(0, (now - mean) * 5)); },
    /** Somebody touched the page: a browser that wanted that first may play now. */
    wake() { held = false; if (playing && set?.paused) { since = performance.now(); press(); } },
    /** The page went out of sight. */
    rest: off,
    dispose() { tell = () => {}; off(); unwatch(); },
  };
}
