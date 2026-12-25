import type { Vector3 } from 'three';
import { music } from './music';
import { winter } from './season';

/** What the ears need to know, every frame. right: which way that is, across the ground. crowd: how many people stand close. pace: metres a second under your own feet. */
export type Heard = { eye: Vector3; right: [x: number, z: number]; crowd: number; pace: number };

type Session = { type: string };
const session = () => (navigator as Navigator & { audioSession?: Session }).audioSession;
const apple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * An evening in the square, worked out on the spot: wind in the trees,
 * crickets, people talking among themselves, your own steps, the bell in the
 * tower and the thud of fireworks. No recordings, so nothing to download, and
 * it stays well under whoever is speaking.
 */
export function evening() {
  // An older iPhone would stop the music someone is playing in another app, and an evening breeze is not worth that.
  if (typeof AudioContext === 'undefined' || (apple() && !session())) return null;
  const air = new AudioContext(), rate = air.sampleRate, stop = new AbortController(), on = { signal: stop.signal };
  const all = air.createGain(), cap = air.createDynamicsCompressor(), room = air.createConvolver(), wet = air.createGain(); all.gain.value = 0; all.connect(cap).connect(air.destination); wet.gain.value = 0.5; room.connect(wet).connect(all);
  let quiet = false, voice = false, ready = false, stride = 0, foot = 1, hour = -1;
  const level = () => { all.gain.setTargetAtTime(quiet || !ready ? 0 : voice ? 0.14 : 0.5, air.currentTime, 0.5); const at = session(); if (at) at.type = voice ? 'auto' : 'ambient'; };
  const wake = () => { if (document.hidden || quiet) void air.suspend(); else void air.resume().catch(() => undefined); };
  addEventListener('pointerdown', wake, on); addEventListener('keydown', wake, on); document.addEventListener('visibilitychange', wake, on);

  const made = (seconds: number, fill: (data: Float32Array) => void, sides = 1) => { const buffer = air.createBuffer(sides, Math.round(seconds * rate), rate); for (let i = 0; i < sides; i++) fill(buffer.getChannelData(i)); return buffer; };
  const hiss = made(3, data => { for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; });
  // Stone walls on one side and trees on the others: a short, dull echo.
  room.buffer = made(1.9, data => { let low = 0; for (let i = 0; i < data.length; i++) { const a = i / data.length; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * a); data[i] = low * (1 - a) ** 3.2 * (i < rate * 0.018 ? 0 : 1); } }, 2);
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => { const node = air.createBiquadFilter(); node.type = type; node.frequency.value = frequency; node.Q.value = q; return node; };
  const loop = (buffer: AudioBuffer, speed = 1) => { const node = air.createBufferSource(); node.buffer = buffer; node.loop = true; node.playbackRate.value = speed; node.start(0, Math.random() * buffer.duration); return node; };
  const gain = (value: number) => { const node = air.createGain(); node.gain.value = value; return node; };
  const wave = (rate_: number, depth: number, into: AudioParam) => { const node = air.createOscillator(); node.frequency.value = rate_; node.connect(gain(depth)).connect(into); node.start(); };

  // Wind: a low breath that comes and goes, and the leaves above it.
  for (const [type, tone, much, slow, speed] of [['lowpass', 320, 0.05, 0.061, 0.5], ['bandpass', 3600, 0.011, 0.087, 1]] as const) { const breath = gain(much); wave(slow, much * 0.5, breath.gain); wave(slow * 2.7, much * 0.25, breath.gain); loop(hiss, speed).connect(filter(type, tone)).connect(breath).connect(all); }
  // Two crickets in the grass, out of step with each other.
  if (!winter) for (const [tone, beat, side] of [[4350, 0.83, -0.7], [4820, 1.07, 0.8]]) {
    const chirps = made(beat * 6, data => { for (let i = 0; i < data.length; i++) { const t = i / rate, turn = Math.floor(t / beat), a = t % beat, pulse = a % 0.032 / 0.032; if (turn !== 4 && a < 0.128) data[i] = Math.sin(t * tone * Math.PI * 2) * Math.sin(pulse * Math.PI) ** 2 * (0.4 + a * 4); } });
    const pan = air.createStereoPanner(); pan.pan.value = side; loop(chirps).connect(gain(0.008)).connect(pan).connect(all);
  }
  // People talking, too many at once to catch a word.
  const talk = gain(0); talk.connect(all); talk.connect(gain(0.6)).connect(room);
  const babble = new OfflineAudioContext(2, rate * 9, rate);
  for (let v = 0; v < 16; v++) {
    const low = v % 2 ? 105 + Math.random() * 35 : 185 + Math.random() * 50, throat = babble.createOscillator(), mouth = babble.createGain(), side = babble.createStereoPanner(); throat.type = 'sawtooth'; mouth.gain.value = 0; side.pan.value = Math.random() * 1.6 - 0.8;
    const shapes = [500, 1400].map((tone, i) => { const node = babble.createBiquadFilter(); node.type = 'bandpass'; node.frequency.value = tone; node.Q.value = i ? 5 : 3.5; throat.connect(node).connect(mouth); return node; });
    for (let t = Math.random() * 1.5; t < 8.4;) {
      const syllables = 4 + Math.floor(Math.random() * 11), tune = low * (0.94 + Math.random() * 0.2);
      for (let s = 0; s < syllables && t < 8.4; s++) {
        const long = 0.11 + Math.random() * 0.13; throat.frequency.setTargetAtTime(tune * (1.12 - s / syllables * 0.25 + Math.random() * 0.08), t, 0.04);
        shapes[0].frequency.setTargetAtTime(320 + Math.random() * 480, t, 0.03); shapes[1].frequency.setTargetAtTime(950 + Math.random() * 1300, t, 0.03);
        mouth.gain.setTargetAtTime(0.5 + Math.random() * 0.5, t, 0.02); mouth.gain.setTargetAtTime(0.03, t + long * 0.65, 0.025); t += long;
      }
      mouth.gain.setTargetAtTime(0, t, 0.05); t += 0.4 + Math.random() * 2.2;
    }
    mouth.connect(side).connect(babble.destination); throat.start();
  }
  void babble.startRendering().then(buffer => { if (stop.signal.aborted) return; const dull = filter('lowpass', 1700); loop(buffer).connect(dull); loop(buffer, 0.93).connect(dull); dull.connect(talk); ready = true; level(); }).catch(() => undefined);

  /** A short knock of noise: how long, how loud, what is left of it. */
  const knock = (at: number, long: number, loud: number, shape: AudioNode[], out: AudioNode[]) => {
    const node = air.createBufferSource(), fade = gain(0); node.buffer = hiss; fade.gain.setValueAtTime(loud, at); fade.gain.exponentialRampToValueAtTime(0.0004, at + long);
    [node, ...shape, fade].reduce((from, to) => { from.connect(to); return to; }); out.forEach(to => fade.connect(to)); node.start(at, Math.random() * 1.5, long + 0.05);
  };
  const strike = (at: number, loud: number) => {
    for (const [ratio, much, long] of [[0.5, 0.5, 7], [1, 1, 5], [1.19, 0.55, 3.8], [1.5, 0.35, 3], [2, 0.6, 2.6], [2.52, 0.25, 1.6], [3.01, 0.2, 1.2], [4.17, 0.14, 0.7]]) {
      const tone = air.createOscillator(), fade = gain(0); tone.frequency.value = 220 * ratio; fade.gain.setValueAtTime(0, at); fade.gain.linearRampToValueAtTime(loud * much, at + 0.006); fade.gain.exponentialRampToValueAtTime(0.0002, at + long);
      tone.connect(fade); fade.connect(all); fade.connect(room); tone.start(at); tone.stop(at + long + 0.05);
    }
  };
  const tune = music(air, all, room, hiss);
  let ear: Heard | null = null; const live = () => ready && !quiet && air.state === 'running';
  level(); wake();
  return {
    quiet(yes: boolean) { quiet = yes; level(); wake(); },
    /** Somebody is speaking to you, so the evening steps back. */
    voice(yes: boolean) { if (yes !== voice) { voice = yes; level(); } },
    /** A shell that opens there, so many seconds from now. The thud takes its time to reach you. */
    shell(x: number, y: number, z: number, crackles: boolean, after: number) {
      if (!live() || !ear) return;
      const dx = x - ear.eye.x, dz = z - ear.eye.z, away = Math.hypot(dx, y, dz), at = air.currentTime + after + away / 343, side = air.createStereoPanner(), near = Math.min(1, 45 / away); side.pan.value = Math.max(-0.8, Math.min(0.8, (dx * ear.right[0] + dz * ear.right[1]) / away)); side.connect(all); side.connect(room);
      const thud = filter('lowpass', 420); thud.frequency.setValueAtTime(420, at); thud.frequency.exponentialRampToValueAtTime(70, at + 0.7); knock(at, 1.6, 4.2 * near, [thud], [side]);
      if (crackles) for (let i = 0; i < 26; i++) knock(at + 0.75 + Math.random() * 1.3, 0.03, 0.16 * near * Math.random() ** 2, [filter('highpass', 2600)], [side]);
    },
    /** The tune of the light show, so many seconds in, or null while there is none. It keeps quiet when somebody speaks. */
    show(into: number | null, which: number) { tune.play(live() && !voice ? into : null, which); },
    step(now: Heard, dt: number, clock: number) {
      ear = now; const quarter = Math.floor(clock / 900_000); if (hour < 0) hour = quarter;
      if (quarter !== hour) { hour = quarter; if (live()) { const strikes = quarter % 4 ? 1 : (new Date(clock).getHours() + 11) % 12 + 1; for (let i = 0; i < strikes; i++) strike(air.currentTime + 0.1 + i * 2.1, 0.05); } }
      if (!live()) return;
      talk.gain.setTargetAtTime(0.075 * (1 - Math.exp(-now.crowd / 14)), air.currentTime, 0.6);
      stride += now.pace > 0.4 ? now.pace * dt : 0;
      if (stride > (now.pace > 2 ? 1.15 : 0.72)) { stride = 0; foot = -foot; const at = air.currentTime, loud = now.pace > 2 ? 0.14 : 0.08;
        // Snow gives way with a crunch, and once more as the foot comes off it.
        if (winter) { for (const [after, long, much] of [[0, 0.13, 1], [0.05, 0.09, 0.7], [0.17, 0.1, 0.45]]) knock(at + after, long, loud * much * 0.9, [filter('bandpass', 1500 + Math.random() * 900 + foot * 120, 0.8), filter('highpass', 700)], [all]); knock(at, 0.09, loud * 3, [filter('lowpass', 160)], [all]); return; }
        knock(at, 0.07, loud, [filter('bandpass', 1250 + Math.random() * 500 + foot * 90, 1.1)], [all]); knock(at, 0.1, loud * 6, [filter('lowpass', 130)], [all]); }
    },
    dispose() { stop.abort(); const at = session(); if (at) at.type = 'auto'; void air.close().catch(() => undefined); },
  };
}
