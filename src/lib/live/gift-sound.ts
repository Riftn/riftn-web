/**
 * The sound of a tip gift, played with its animation on the viewer's own
 * device. Never mixed into a stream's video: that reaches viewers seconds
 * later and would be heard as an echo of this one.
 *
 * Files are /public/gift-show/sound/<gift>.mp3, one for each gift
 * from 1,000 up; the small ones are silent. The app plays the same files. While a tip message is read out, or the
 * sender's own recording plays, gifts drop to a murmur so the words are heard.
 */
import { onTipReading } from './tip-tts';

/** Bump when a file in public/gift-show/sound changes. */
const VERSION = 1;
export const giftSoundUrl = (key: string) => `/gift-show/sound/${key}.mp3?v=${VERSION}`;

/** What is left of a gift's sound under a tip message. */
const UNDER_SPEECH = 0.25;
/** A sound that is this late has missed its animation. */
const TOO_LATE_S = 1.2;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let speaking = false;
let armed = false;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

function audio(): AudioContext | null {
  if (ctx) return ctx;
  if (typeof AudioContext === 'undefined') return null;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = speaking ? UNDER_SPEECH : 1;
  master.connect(ctx.destination);
  return ctx;
}

onTipReading((on) => {
  speaking = on;
  if (ctx && master) master.gain.setTargetAtTime(on ? UNDER_SPEECH : 1, ctx.currentTime, on ? 0.06 : 0.25);
});

/** Browsers start sound only after a tap: the next one opens it for every gift that follows. */
export function armGiftSound(): void {
  if (armed || typeof document === 'undefined') return;
  armed = true;
  const open = () => {
    const ac = audio();
    if (!ac) return document.removeEventListener('pointerdown', open, true);
    void ac.resume().then(() => { if (ac.state === 'running') document.removeEventListener('pointerdown', open, true); }).catch(() => undefined);
  };
  document.addEventListener('pointerdown', open, true);
}

/** Fetch a gift's sound ahead of its animation. */
export function prepareGiftSound(key: string): Promise<AudioBuffer | null> {
  if (key === 'applesauce') return Promise.resolve(null);
  const ac = audio();
  if (!ac) return Promise.resolve(null);
  let buffer = buffers.get(key);
  if (!buffer) {
    buffer = fetch(giftSoundUrl(key))
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((bytes) => ac.decodeAudioData(bytes))
      // A dropped connection must not silence every later gift of this kind.
      .catch(() => { buffers.delete(key); return null; });
    buffers.set(key, buffer);
  }
  return buffer;
}

/**
 * Play a gift's sound from the moment its animation starts. `volume` is the
 * player's own, 0 to 1. Answers a stop for a gift that is cut short.
 */
export function playGiftSound(key: string, volume: number): () => void {
  if (key === 'applesauce') return () => undefined;
  const ac = audio();
  if (!ac || !master || !(volume > 0)) return () => undefined;
  const asked = performance.now();
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  void Promise.all([prepareGiftSound(key), ac.state === 'running' ? undefined : ac.resume().catch(() => undefined)]).then(([buffer]) => {
    const late = (performance.now() - asked) / 1000;
    if (!buffer || !master || stopped || ac.state !== 'running' || late > TOO_LATE_S) return;
    const level = ac.createGain();
    level.gain.value = Math.min(1, volume);
    level.connect(master);
    source = ac.createBufferSource();
    source.buffer = buffer;
    source.connect(level);
    source.onended = () => level.disconnect();
    // Joined where the animation already is, so the pop stays on the pop.
    source.start(0, late < 0.05 ? 0 : late);
  });
  return () => {
    stopped = true;
    try { source?.stop(); } catch { /* already over */ }
  };
}
