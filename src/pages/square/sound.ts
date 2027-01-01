import type { Vector3 } from 'three';
import type { Landed } from './gait';
import { gigs } from './gig';
import { music } from './music';
import { BUSKER, STAND } from './ground';
import { indoors, onMap, SET } from './indoors';
import { since, TOAST, until } from './newyear';
import { wireless } from './radio';
import { rushing } from './rushing';
import { winter } from './season';

/** What the ears need to know, every frame. right: which way that is, across the ground. crowd: how many people stand close. landed: the feet that have just come down, `me` whose of them are yours, and `at` where you are. */
export type Heard = { eye: Vector3; right: [x: number, z: number]; crowd: number; landed: Landed[]; me: number; at: { x: number; z: number } };
/** public/square/steps.mp3: eight steps on snow at a walk, eight at a run, and the same on wet stone, half a second each. */
const KINDS = 8, SLOT = 0.5;
/** How far away you still hear somebody walk, and how many of them at once. */
const EARSHOT = 9, STEPS = 8;
/** From how far away the busker can be heard at all. Beyond it his songs are not even fetched. */
const EARS = 34;
/** The radio in the Town Hall plays the same station as the one out here. */
const LOUNGE = { x: onMap(SET.x, SET.z)[0], z: onMap(SET.x, SET.z)[1] };

type Session = { type: string };
const session = () => (navigator as Navigator & { audioSession?: Session }).audioSession;
const finger = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const apple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * An evening in the square, worked out on the spot: wind in the trees,
 * crickets, people talking among themselves, your own steps, the bell in the
 * tower and the thud of fireworks. Only the steps are recordings, in one small
 * file. It stays well under whoever is speaking. `snowy` tells how much snow lies
 * somewhere, from nought to one.
 */
export function evening(snowy: (x: number, z: number) => number) {
  // An older iPhone would stop the music someone is playing in another app, and an evening breeze is not worth that.
  if (typeof AudioContext === 'undefined' || (apple() && !session())) return null;
  const air = new AudioContext(), rate = air.sampleRate, stop = new AbortController(), on = { signal: stop.signal };
  const all = air.createGain(), cap = air.createDynamicsCompressor(), room = air.createConvolver(), wet = air.createGain(); all.gain.value = 0; all.connect(cap).connect(air.destination); wet.gain.value = 0.5; room.connect(wet).connect(all);
  let quiet = false, voice = false, ready = false, hour = -1, told = 0;
  const level = () => { all.gain.setTargetAtTime(quiet || !ready ? 0 : voice ? 0.14 : 0.5, air.currentTime, 0.5); const at = session(); if (at) at.type = voice ? 'auto' : 'ambient'; };
  const wake = () => { if (document.hidden || quiet) { set.rest(); void air.suspend(); } else { set.wake(); void air.resume().catch(() => undefined); } };
  // A finger only counts as a touch once it lifts.
  for (const touch of ['pointerdown', 'pointerup', 'keydown']) addEventListener(touch, wake, on);
  document.addEventListener('visibilitychange', wake, on);

  const made = (seconds: number, fill: (data: Float32Array) => void, sides = 1) => { const buffer = air.createBuffer(sides, Math.round(seconds * rate), rate); for (let i = 0; i < sides; i++) fill(buffer.getChannelData(i)); return buffer; };
  const hiss = made(3, data => { for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; });
  // Stone walls on one side and trees on the others: a short, dull echo.
  room.buffer = made(1.9, data => { let low = 0; for (let i = 0; i < data.length; i++) { const a = i / data.length; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * a); data[i] = low * (1 - a) ** 3.2 * (i < rate * 0.018 ? 0 : 1); } }, 2);
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => { const node = air.createBiquadFilter(); node.type = type; node.frequency.value = frequency; node.Q.value = q; return node; };
  const loop = (buffer: AudioBuffer, speed = 1) => { const node = air.createBufferSource(); node.buffer = buffer; node.loop = true; node.playbackRate.value = speed; node.start(0, Math.random() * buffer.duration); return node; };
  const gain = (value: number) => { const node = air.createGain(); node.gain.value = value; return node; };
  const wave = (rate_: number, depth: number, into: AudioParam) => { const node = air.createOscillator(); node.frequency.value = rate_; node.connect(gain(depth)).connect(into); node.start(); };

  /** What is only heard out in the open. Little of it comes through the walls of the Town Hall. */
  const outside = gain(1); outside.connect(all); let inner = false;
  // Wind: a low breath that comes and goes, and the leaves above it.
  for (const [type, tone, much, slow, speed] of [['lowpass', 320, 0.05, 0.061, 0.5], ['bandpass', 3600, 0.011, 0.087, 1]] as const) { const breath = gain(much); wave(slow, much * 0.5, breath.gain); wave(slow * 2.7, much * 0.25, breath.gain); loop(hiss, speed).connect(filter(type, tone)).connect(breath).connect(outside); }
  // Two crickets in the grass, out of step with each other.
  if (!winter) for (const [tone, beat, side] of [[4350, 0.83, -0.7], [4820, 1.07, 0.8]]) {
    const chirps = made(beat * 6, data => { for (let i = 0; i < data.length; i++) { const t = i / rate, turn = Math.floor(t / beat), a = t % beat, pulse = a % 0.032 / 0.032; if (turn !== 4 && a < 0.128) data[i] = Math.sin(t * tone * Math.PI * 2) * Math.sin(pulse * Math.PI) ** 2 * (0.4 + a * 4); } });
    const pan = air.createStereoPanner(); pan.pan.value = side; loop(chirps).connect(gain(0.008)).connect(pan).connect(outside);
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
  let steps: AudioBuffer | null = null, starts = 0, others = 0, before = -1;
  void fetch('/square/steps.mp3', { signal: stop.signal }).then(file => file.arrayBuffer()).then(file => air.decodeAudioData(file)).then(buffer => {
    // Some browsers put a moment of silence in front of what they unpack.
    starts = Math.max(0, buffer.getChannelData(0).findIndex(value => Math.abs(value) > 0.01) / buffer.sampleRate - 0.003); steps = buffer;
  }).catch(() => undefined);
  /** One foot on the ground. Snow and stone are mixed by how much of each is under it. */
  const tread = ({ n, x, z, foot, run, last }: Landed, { me, at, right }: Heard) => {
    const mine = n === me, away = mine ? 0 : Math.hypot(x - at.x, z - at.z); if (!steps || away > EARSHOT || !mine && others >= STEPS) return;
    const snow = snowy(x, z), loud = (last ? 0.165 : run ? 0.375 : 0.285) * (0.85 + Math.random() * 0.3) * (mine ? 1 : 0.6 * (1 - away / EARSHOT) / (1 + (away / 2.5) ** 2)), side = air.createStereoPanner(), when = air.currentTime;
    side.pan.value = mine ? -0.14 * foot : Math.max(-0.8, Math.min(0.8, ((x - at.x) * right[0] + (z - at.z) * right[1]) / 5)); side.connect(all); side.connect(gain(0.22)).connect(room);
    for (const [ground, much] of [[0, snow], [2, 1 - snow]]) {
      if (much < 0.12) continue;
      let kind = Math.floor(Math.random() * KINDS); if (kind === before) kind = (kind + 1) % KINDS; before = kind;
      const node = air.createBufferSource(); node.buffer = steps; node.playbackRate.value = 0.94 + Math.random() * 0.1 + (n % 7) * 0.012; node.connect(gain(loud * Math.sqrt(much))).connect(side);
      if (!mine) { others++; node.onended = () => { others--; }; }
      node.start(when, starts + ((ground + (run ? 1 : 0)) * KINDS + kind) * SLOT, SLOT * 0.92);
    }
  };
  // The tune of the light show steps back for whoever stands at the radio.
  const stage = gain(1), hall = gain(1), tune = music(air, stage, hall, hiss), booth = music(air, all, room, hiss), set = wireless(air, all); stage.connect(all); hall.connect(room); let muted = false, party = false;
  /** How far to the side something is, from left to right, by the way you look. */
  const aside = ({ x, z }: { x: number; z: number }, { eye, right }: Heard) => { const dx = x - eye.x, dz = z - eye.z, away = Math.hypot(dx, dz) || 1; return Math.max(-0.75, Math.min(0.75, (dx * right[0] + dz * right[1]) / away * Math.min(1, away / 4))); };
  // The busker has a small amplifier of his own: loud in front of him, faint across the square, and nothing at all from the other side.
  const amp = air.createPanner(), far = gain(0), warmth = filter('lowpass', 9000); amp.panningModel = 'HRTF'; amp.distanceModel = 'inverse'; amp.refDistance = 3.5; amp.rolloffFactor = 1.5; amp.positionX.value = BUSKER.x; amp.positionY.value = 1.3; amp.positionZ.value = BUSKER.z;
  far.connect(warmth).connect(amp).connect(all); const songs = gigs(air, far, stop.signal), hears = (x: number, z: number) => Math.min(1, Math.max(0, (EARS - Math.hypot(x - BUSKER.x, z - BUSKER.z)) / 10));
  /** Where the ears are and which way they point. Older browsers only take it all at once. */
  const listen = ({ eye, right: [x, z] }: Heard) => {
    const { listener } = air, long = Math.hypot(x, z) || 1, now = air.currentTime;
    if (listener.positionX) { for (const [value, to] of [[listener.positionX, eye.x], [listener.positionY, eye.y], [listener.positionZ, eye.z], [listener.forwardX, z / long], [listener.forwardZ, -x / long]] as const) value.setTargetAtTime(to, now, 0.05); }
    else { listener.setPosition(eye.x, eye.y, eye.z); listener.setOrientation(z / long, 0, -x / long, 0, 1, 0); }
  };
  /** Recordings of the street performers, fetched the first time somebody is near enough to hear them. */
  const acts = new Map<string, Promise<AudioBuffer | null>>();
  const act = (name: string, x: number, y: number, z: number, into: number) => {
    if (!live() || !ear || Math.hypot(x - ear.eye.x, z - ear.eye.z) > 18) return;
    const asked = air.currentTime; let file = acts.get(name);
    if (!file) acts.set(name, file = fetch(`/square/acts/${name}.mp3`, { signal: stop.signal }).then(reply => reply.ok ? reply.arrayBuffer() : Promise.reject(reply.status)).then(data => air.decodeAudioData(data)).catch(() => null));
    void file.then(buffer => {
      const late = into + air.currentTime - asked; if (!buffer || late > buffer.duration - 0.2 || !live()) return;
      const node = air.createBufferSource(), from = air.createPanner(), echo = gain(0.16); node.buffer = buffer; from.panningModel = finger ? 'equalpower' : 'HRTF'; from.refDistance = 2.5; from.rolloffFactor = 1.8; from.positionX.value = x; from.positionY.value = y; from.positionZ.value = z;
      node.connect(from).connect(all); node.connect(echo).connect(room); node.start(air.currentTime + Math.max(0, -late), Math.max(0, late)); node.onended = () => { from.disconnect(); echo.disconnect(); };
    });
  };
  /** A small motor: a whine that goes up with the speed, and tyres on wet stone. */
  const motor = gain(0), whine = air.createOscillator(), second = air.createOscillator(), dull = filter('lowpass', 900), tyres = gain(0); whine.type = 'triangle'; second.type = 'sawtooth'; whine.frequency.value = 90; second.frequency.value = 181; whine.connect(dull); second.connect(gain(0.16)).connect(dull); dull.connect(motor).connect(all); whine.start(); second.start(); loop(hiss, 0.8).connect(filter('bandpass', 1100, 0.5)).connect(tyres).connect(all);
  const water = rushing(air, hiss, all); let ear: Heard | null = null; const live = () => ready && !quiet && air.state === 'running';
  level(); wake();
  return {
    quiet(yes: boolean) { quiet = yes; level(); wake(); },
    /** Somebody is speaking to you, so the evening steps back. */
    voice(yes: boolean) { if (yes !== voice) { voice = yes; level(); } },
    /** A shell that opens there, so many seconds from now. The thud takes its time to reach you. */
    shell(x: number, y: number, z: number, crackles: boolean, after: number, loud = 1) {
      if (!live() || !ear) return;
      const dx = x - ear.eye.x, dz = z - ear.eye.z, away = Math.hypot(dx, y, dz), at = air.currentTime + after + away / 343, side = air.createStereoPanner(), near = Math.min(1, 45 / away) * loud * (inner ? 0.2 : 1); side.pan.value = Math.max(-0.8, Math.min(0.8, (dx * ear.right[0] + dz * ear.right[1]) / away)); side.connect(all); side.connect(room);
      const thud = filter('lowpass', 420); thud.frequency.setValueAtTime(420, at); thud.frequency.exponentialRampToValueAtTime(70, at + 0.7); knock(at, 1.6, 4.2 * near, [thud], [side]);
      if (crackles) for (let i = 0; i < 26; i++) knock(at + 0.75 + Math.random() * 1.3, 0.03, 0.16 * near * Math.random() ** 2, [filter('highpass', 2600)], [side]);
    },
    /** The tune of the light show, so many seconds in, or null while there is none. It keeps quiet when somebody speaks. */
    show(into: number | null, which: number, clock: number) {
      const on = live() && !voice && !muted; tune.play(on ? into : null, which);
      // The turn of the year has music of its own, all over the square, and the radio is silent for it.
      party = until(clock) < 120 || since(clock) < TOAST; booth.stand(on && party && into === null ? clock / 1000 : null, until(clock));
      const close = ear ? hears(ear.eye.x, ear.eye.z) : 0, sings = on && into === null && !party; far.gain.setTargetAtTime(sings ? close : 0, air.currentTime, 0.3); songs.step(close > 0 && live() && !muted && !party, close > 0 && sings, clock);
    },
    /** The radio in the stand: which station, and who wants to know how it goes. */
    station: set.tune,
    /** The thump of what the stand plays, or null. */
    thump: set.thump,
    /** How wide the busker's mouth is open, or null when nobody hears him. */
    mouth: songs.mouth,
    act,
    /** The music stand alone, off or on. */
    music(yes: boolean) { muted = !yes; },
    step(now: Heard, clock: number) {
      ear = now; const quarter = Math.floor(clock / 900_000); if (hour < 0) hour = quarter;
      if (quarter !== hour) { hour = quarter; if (live()) { const now = new Date(clock), strikes = now.getMinutes() ? 1 : (now.getHours() + 11) % 12 + 1; for (let i = 0; i < strikes; i++) strike(air.currentTime + 0.1 + i * 2.1, 0.05); } }
      // The last ten seconds of the year, each with a thump you feel.
      const rest = Math.ceil(until(clock)); if (rest !== told) { told = rest; if (rest <= 10 && live()) { knock(air.currentTime, 0.7, 3.4, [filter('lowpass', 150)], [all, room]); strike(air.currentTime, 0.022); } }
      if (indoors(now.eye.z) !== inner) { inner = !inner; outside.gain.setTargetAtTime(inner ? 0.12 : 1, air.currentTime, 0.2); }
      const from = inner ? LOUNGE : STAND, near = set.step(Math.hypot(now.eye.x - from.x, now.eye.z - from.z), aside(from, now), live() && !muted && !party); for (const part of [stage, hall]) part.gain.setTargetAtTime(muted ? 0 : (1 - near) * (inner ? 0.2 : 1), air.currentTime, 0.3);
      if (!live()) return;
      talk.gain.setTargetAtTime(0.075 * (1 - Math.exp(-now.crowd / 14)), air.currentTime, 0.6);
      listen(now); water.step(now.eye, now.right);
      for (const one of now.landed) tread(one, now);
    },
    /** A scooter, at so many metres a second and so loud. */
    hum({ speed, loud }: { speed: number; loud: number }) {
      const now = air.currentTime, level = live() ? loud : 0; motor.gain.setTargetAtTime(0.035 * level, now, 0.12); tyres.gain.setTargetAtTime(0.05 * level * Math.min(1, speed / 7), now, 0.12);
      if (level) { whine.frequency.setTargetAtTime(90 + speed * 34, now, 0.1); second.frequency.setTargetAtTime(181 + speed * 68, now, 0.1); }
    },
    /** A coin goes into the fountain, so many seconds from now and so far from you. */
    plop(after: number, away: number) { if (live()) water.plop(after, away); },
    dispose() { stop.abort(); set.dispose(); const at = session(); if (at) at.type = 'auto'; void air.close().catch(() => undefined); },
  };
}
