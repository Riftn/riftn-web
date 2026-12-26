/** How a desk reaches your ears: how loud, from 0 to 1, and from which side. */
export type Heard = { near: number; wide: number; side: number };

/** What each computer sounds like. Juno's is the loud one: its fan runs like a small turbine. */
const computers = [
  { hum: 98, air: 420, loud: 0.075, key: 1 },
  { hum: 110, air: 520, loud: 0.062, key: 1.16 },
  { hum: 87, air: 380, loud: 0.072, key: 0.9 },
  { hum: 74, air: 620, loud: 0.17, key: 1.05, turbine: true },
  { hum: 104, air: 460, loud: 0.066, key: 0.82 },
  { hum: 92, air: 400, loud: 0.05, key: 0.88 },
];

const softly = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** How far a computer carries. The keys are only heard close by, the turbine from further away. */
export function hearing(from: { x: number; z: number; turn: number }, desk: { x: number; z: number }): Heard {
  const x = desk.x - from.x, z = desk.z - from.z, away = Math.hypot(x, z);
  // To your right is plus, and close up a sound is all around you.
  const right = away < 0.01 ? 0 : (x * Math.cos(from.turn) - z * Math.sin(from.turn)) / away;
  return { near: softly((4.2 - away) / 3) ** 1.5, wide: softly((7.6 - away) / 6) ** 1.5, side: right * 0.7 * Math.min(1, away / 2.5) };
}

/** Air moving through a case: noise with the top taken off, in a loop without a seam. */
function rushing(speaker: BaseAudioContext) {
  const rate = speaker.sampleRate, length = rate * 5, blend = rate / 2, buffer = speaker.createBuffer(1, length, rate), out = buffer.getChannelData(0), raw = new Float32Array(length + blend);
  let low = 0;
  for (let i = 0; i < raw.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.09; raw[i] = low * 2.6; }
  for (let i = 0; i < length; i++) { const t = Math.min(1, i / blend); out[i] = i < blend ? raw[i] * Math.sqrt(t) + raw[length + i] * Math.sqrt(1 - t) : raw[i]; }
  return buffer;
}

/** One key: a soft tick going down, the cap landing, and a fainter tick coming back up. */
function key(speaker: BaseAudioContext, deep: number) {
  const rate = speaker.sampleRate, length = Math.round(rate * 0.13), buffer = speaker.createBuffer(1, length, rate), out = buffer.getChannelData(0);
  const body = (190 + Math.random() * 50) * deep, back = 0.062 + Math.random() * 0.02;
  let tick = 0, last = 0;
  for (let i = 0; i < length; i++) {
    const t = i / rate, noise = Math.random() * 2 - 1;
    tick += (noise - tick) * 0.34; const bright = tick - last; last += (tick - last) * 0.12;
    const rise = Math.min(1, t / 0.0012), up = Math.max(0, t - back);
    out[i] = rise * (bright * 0.75 * Math.exp(-t * 260) + Math.sin(2 * Math.PI * body * t) * 0.34 * Math.exp(-t * 75) + tick * 0.2 * Math.exp(-t * 95)) + (t > back ? bright * 0.24 * Math.exp(-up * 330) : 0);
  }
  return buffer;
}

/** How a voice reaches you: full beside you, and still there from the far end of the room. */
export function voiceFrom(from: { x: number; z: number; turn: number }, spot: { x: number; z: number }) {
  const { side } = hearing(from, spot), away = Math.hypot(spot.x - from.x, spot.z - from.z);
  return { loud: 0.22 + 0.78 * softly((13 - away) / 11), side };
}
export type Voice = ReturnType<typeof voiceFrom>;

/** The computers and their keyboards, quiet until you walk up to them. */
export function deskSounds(speaker: BaseAudioContext, to: AudioNode) {
  const all = new GainNode(speaker, { gain: 1 }), air = rushing(speaker), keys = Array.from({ length: 9 }, (_, i) => key(speaker, i > 6 ? 0.62 : 1)), running: AudioScheduledSourceNode[] = [];
  all.connect(to);
  const desks = computers.map(({ hum, air: tone, loud, key: pitch, turbine }, i) => {
    const place = new StereoPannerNode(speaker), level = new GainNode(speaker, { gain: 0 }), taps = new GainNode(speaker, { gain: 0 }), roof = new BiquadFilterNode(speaker, { type: 'lowpass', frequency: turbine ? 1150 : 900, Q: 0.3 });
    const fan = new AudioBufferSourceNode(speaker, { buffer: air, loop: true, playbackRate: 0.86 + i * 0.07 }), shape = new BiquadFilterNode(speaker, { type: turbine ? 'bandpass' : 'lowpass', frequency: tone, Q: turbine ? 0.8 : 0.4 });
    fan.connect(shape).connect(roof); running.push(fan);
    // The motor under the air, and for the turbine the blades above it, always drifting a little.
    const drift = new OscillatorNode(speaker, { frequency: 0.09 + i * 0.013 }), bend = new GainNode(speaker, { gain: turbine ? 5 : 1.2 }); drift.connect(bend); running.push(drift);
    for (const [step, gain, type] of turbine ? [[1, 0.3, 'triangle'], [2.01, 0.22, 'sine'], [4.02, 0.12, 'sine'], [6.05, 0.045, 'sine']] as const : [[1, 0.16, 'triangle'], [2.01, 0.09, 'sine']] as const) {
      const wave = new OscillatorNode(speaker, { type, frequency: hum * step }), part = new GainNode(speaker, { gain });
      bend.connect(wave.detune); wave.connect(part).connect(roof); running.push(wave);
    }
    if (turbine) { const swell = new OscillatorNode(speaker, { frequency: 0.17 }), depth = new GainNode(speaker, { gain: 130 }); swell.connect(depth).connect(shape.frequency); running.push(swell); }
    roof.connect(level).connect(place).connect(all); taps.connect(place);
    return { place, level, taps, loud, pitch };
  });
  for (const each of running) if (each instanceof AudioBufferSourceNode) each.start(0, Math.random() * 4); else each.start();
  return {
    /** `quiet` makes room for voices and music. */
    from(heard: Heard[], quiet: number) {
      const now = speaker.currentTime;
      all.gain.setTargetAtTime(quiet, now, 0.18);
      desks.forEach(({ place, level, taps, loud }, i) => {
        const { near, wide, side } = heard[i];
        level.gain.setTargetAtTime(loud * (i === 3 ? wide : near), now, 0.12); taps.gain.setTargetAtTime(near * 0.42, now, 0.08); place.pan.setTargetAtTime(side, now, 0.1);
      });
    },
    /** A finger goes down on somebody's keyboard. */
    tap(who: number) {
      const { taps, pitch } = desks[who], force = 0.55 + Math.random() * 0.45;
      const source = new AudioBufferSourceNode(speaker, { buffer: keys[Math.floor(Math.random() * keys.length)], playbackRate: pitch * (0.94 + Math.random() * 0.12) });
      source.connect(new GainNode(speaker, { gain: force })).connect(taps); source.start();
    },
    stop() { all.gain.setTargetAtTime(0, speaker.currentTime, 0.06); running.forEach(each => each.stop(speaker.currentTime + 0.4)); },
  };
}
