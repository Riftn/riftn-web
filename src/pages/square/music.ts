import { BEAT } from './beat';

/** Four beats to a bar, four bars to every part of the show. */
const BAR = BEAT * 4, BARS = 20;
/** The chords, a bar each, as steps from the A below middle C: a deep note, and four above it. */
const CHORDS = [[-24, 0, 3, 7, 10], [-28, -4, 0, 3, 7], [-21, -5, 3, 7, 10], [-26, -2, 2, 5, 10]], HOME = [-21, -5, 3, 7, 14];
const pitch = (step: number) => 220 * 2 ** (step / 12);

/**
 * The tune the light show moves to, played on the spot like every other sound of
 * the square. Whoever walks in halfway hears it from the next bar.
 */
export function music(air: BaseAudioContext, out: AudioNode, room: AudioNode, hiss: AudioBuffer) {
  const all = air.createGain(), echo = air.createGain(), late = air.createDelay(1), again = air.createGain(); all.gain.value = 0; all.connect(out); echo.gain.value = 0.32; all.connect(echo).connect(room);
  // Plucked notes come back three quarters of a beat later, softer every time.
  const sent = air.createGain(); late.delayTime.value = BEAT * 0.75; again.gain.value = 0.38; sent.connect(all); sent.connect(late).connect(again).connect(late); again.connect(all);
  const fade = (at: number, up: number, loud: number, hold: number, down: number) => { const node = air.createGain(); node.gain.setValueAtTime(0, at); node.gain.linearRampToValueAtTime(loud, at + up); node.gain.setValueAtTime(loud, at + Math.max(up, hold)); node.gain.exponentialRampToValueAtTime(0.0002, at + Math.max(up, hold) + down); return node; };
  const tone = (type: OscillatorType, step: number, at: number, long: number, to: AudioNode, off = 0) => { const node = air.createOscillator(); node.type = type; node.frequency.value = pitch(step); node.detune.value = off; node.connect(to); node.start(at); node.stop(at + long); return node; };
  const aside = (side: number, to: AudioNode) => { const node = air.createStereoPanner(); node.pan.value = side; node.connect(to); return node; };

  /** Strings: many slightly out of tune, that open up slowly. */
  const strings = (chord: number[], at: number, loud: number, bright: number) => {
    const shape = fade(at, 0.5, loud, BAR - 0.1, 1.1), dull = air.createBiquadFilter(); dull.type = 'lowpass'; dull.Q.value = 0.4; dull.frequency.setValueAtTime(bright * 0.6, at); dull.frequency.linearRampToValueAtTime(bright, at + BAR * 0.7); dull.connect(shape).connect(all);
    chord.slice(1).forEach((step, i) => { for (const off of [-9, 8]) tone('sawtooth', step, at, BAR + 1.2, aside((i % 2 ? 0.5 : -0.5) * Math.sign(off), dull), off + i); });
  };
  const deep = (step: number, at: number, long: number, loud: number) => { const shape = fade(at, 0.02, loud, long * 0.5, long * 0.6); const low = air.createGain(); low.gain.value = 0.45; low.connect(shape); shape.connect(all); tone('sine', step, at, long * 1.3, low); tone('triangle', step + 12, at, long * 1.3, shape, 3); };
  const pluck = (step: number, at: number, loud: number, side: number) => { const shape = fade(at, 0.005, loud, 0.01, 0.42); shape.connect(aside(side, sent)); tone('triangle', step, at, 0.5, shape); tone('sine', step + 12, at, 0.5, shape); };
  const bell = (step: number, at: number, loud: number, side: number) => { for (const [up, much, long] of [[0, 1, 2.8], [12.1, 0.4, 1.6], [19.2, 0.22, 0.9], [27.9, 0.08, 0.4]]) { const shape = fade(at, 0.004, loud * much, 0.005, long); shape.connect(aside(side, sent)); tone('sine', step + up, at, long + 0.1, shape); } };
  const drum = (at: number, loud: number) => { const shape = fade(at, 0.003, loud, 0.03, 0.26); shape.connect(all); const node = tone('sine', 0, at, 0.35, shape); node.frequency.setValueAtTime(130, at); node.frequency.exponentialRampToValueAtTime(44, at + 0.12); };
  const brush = (at: number, loud: number, side: number) => { const node = air.createBufferSource(), thin = air.createBiquadFilter(), shape = fade(at, 0.002, loud, 0.004, 0.05); node.buffer = hiss; thin.type = 'highpass'; thin.frequency.value = 6500; node.connect(thin).connect(shape).connect(aside(side, all)); node.start(at, Math.random() * 2, 0.09); };

  /** Everything that sounds in one bar. */
  const bar = (n: number, at: number) => {
    const part = Math.floor(n / 4), last = n === BARS - 1, chord = last ? HOME : CHORDS[n % 4], up = chord.slice(1), high = [...up, ...up.map(step => step + 12)], when = (beats: number) => at + beats * BEAT;
    strings(chord, at, [0.05, 0.044, 0.056, 0.046, 0.066][part], [700, 1100, 900, 1500, 2100][part]);
    if (part || n > 1) deep(chord[0], at, BAR, part === 2 ? 0.11 : 0.085);
    // One: a few notes that climb, as the light does.
    if (part === 0) for (let i = 0; i < 4 + n * 2; i++) pluck(high[Math.min(7, Math.floor(i * 8 / (4 + n * 2)))], when(i * 4 / (4 + n * 2)), 0.075 + n * 0.01, i % 2 ? 0.45 : -0.45);
    // Two: the bars jump on every beat, and so does this.
    if (part === 1 || part === 3) for (let i = 0; i < 4; i++) { drum(when(i), 0.24); brush(when(i + 0.5), 0.05, 0.2); deep(chord[0] + 12, when(i + 0.5), BEAT * 0.45, 0.055); }
    if (part === 1) [0, 0.75, 1.5, 2, 2.75, 3.5].forEach((beat, i) => pluck(up[(i * 3 + n) % 4] + (i % 3 ? 12 : 0), when(beat), 0.12, i % 2 ? 0.4 : -0.4));
    // Three: rings from the clock, a bell for each.
    if (part === 2) [0, 1.5, 3].forEach((beat, i) => bell(up[(3 - i + n) % 4] + 12, when(beat), 0.11, (i - 1) * 0.5));
    // Four: stones that turn over one by one.
    if (part === 3) for (let i = 0; i < 16; i++) { pluck(high[(i * 3 + n * 2) % 8], when(i / 4), i % 4 ? 0.065 : 0.105, Math.sin(i * 1.7) * 0.6); if (i % 4 === 3) brush(when(i / 4), 0.03, -0.3); }
    // Five: all of it swells, and comes home on gold.
    if (part === 4 && !last) { [0, 1, 2, 3].forEach(i => bell(up[i] + 12, when(i), 0.08, i % 2 ? 0.4 : -0.4)); if (n < BARS - 2) drum(at, 0.28); else for (let i = 0; i < 16; i++) brush(when(i / 4), 0.012 + i * 0.005, 0); }
    if (last) { drum(at, 0.42); [3, 7, 14, 19].forEach((step, i) => bell(step + 12, at + i * 0.09, 0.11, i * 0.4 - 0.6)); deep(-21, at, BAR * 1.3, 0.08); }
  };
  let next = -1;
  return {
    /** Called over and over. into: seconds into the show, or null when there is none to hear. */
    play(into: number | null) {
      const now = air.currentTime;
      if (into === null) { if (next >= 0) { next = -1; all.gain.setTargetAtTime(0, now, 0.4); } return; }
      if (next < 0 || into > (next + 1) * BAR || into < (next - 1) * BAR) { next = into < 0.5 ? 0 : Math.ceil(into / BAR); all.gain.cancelScheduledValues(now); all.gain.setTargetAtTime(1, now, 0.05); }
      while (next < BARS && next * BAR < into + 0.35) { bar(next, Math.max(now, now + next * BAR - into)); next++; }
    },
  };
}
