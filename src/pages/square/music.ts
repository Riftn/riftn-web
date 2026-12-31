import { BEAT } from './beat';
import { carols, syne, type Bar } from './carols';
import { festive } from './season';
import { part as written, queue } from './songs';

/** Four beats to a bar, four bars to every part of the show. */
const BAR = BEAT * 4, BARS = 20;
/** The chords, a bar each, as steps from the A below middle C: a deep note, and four above it. */
const CHORDS = [[-24, 0, 3, 7, 10], [-28, -4, 0, 3, 7], [-21, -5, 3, 7, 10], [-26, -2, 2, 5, 10]], HOME = [-21, -5, 3, 7, 14];
const pitch = (step: number) => 220 * 2 ** (step / 12);

/**
 * Which bars to start now, each of them once, a moment before it sounds. Asked
 * on every frame. It starts anew after a jump: another show, or a page that slept.
 */
export function bars() {
  const AHEAD = 0.35; let next = -1;
  return (into: number | null) => {
    if (into === null) { const over = next >= 0; next = -1; return { fresh: false, over, list: [] }; }
    const fresh = next < 0 || into > (next + 1) * BAR || into < (next - 1) * BAR - AHEAD - 0.1, list: number[] = [];
    if (fresh) next = into < 0.5 ? 0 : Math.ceil(into / BAR);
    while (next < BARS && next * BAR < into + AHEAD) list.push(next++);
    return { fresh, over: false, list };
  };
}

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
  const strings = (chord: number[], at: number, loud: number, bright: number, long = BAR) => {
    const shape = fade(at, long * 0.22, loud, long - 0.1, long * 0.5), dull = air.createBiquadFilter(); dull.type = 'lowpass'; dull.Q.value = 0.4; dull.frequency.setValueAtTime(bright * 0.6, at); dull.frequency.linearRampToValueAtTime(bright, at + long * 0.7); dull.connect(shape).connect(all);
    chord.slice(1).forEach((step, i) => { for (const off of [-9, 8]) tone('sawtooth', step, at, long * 1.5 + 0.1, aside((i % 2 ? 0.5 : -0.5) * Math.sign(off), dull), off + i); });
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
  /** A handful of little bells on a strap, shaken once. */
  const jingle = (at: number, loud: number) => { brush(at, loud * 0.5, 0.25); for (const [step, side] of [[53.2, 0.3], [56.1, -0.2], [59.7, 0.1]]) { const shape = fade(at, 0.002, loud * 0.16, 0.004, 0.13); shape.connect(aside(side, all)); tone('sine', step, at, 0.16, shape); } };
  /** One bar of a carol. What comes before its first bar is its last line, as a music box would play it. */
  const sung = (tune: Bar[], n: number, at: number) => {
    const first = BARS - tune.length, before = n < first, { notes, chords } = tune[before ? tune.length - first + n : n - first], part = Math.floor(n / 4), last = n === BARS - 1, when = (beats: number) => at + beats * BEAT;
    if (before) { for (const { step, at: beat, long } of notes) bell(step + 12, when(beat), 0.07 + 0.012 * long, beat % 2 ? 0.25 : -0.25); if (n) [0, 1, 2, 3].forEach(i => jingle(when(i), 0.02 + n * 0.012)); if (n === first - 1) { deep(chords[1][0] + 12, when(2), BEAT * 1.8, 0.05); for (let i = 0; i < 8; i++) brush(when(2 + i / 4), 0.01 + i * 0.012, 0); } return; }
    chords.forEach((chord, half) => {
      if (half && last) return;
      const long = BEAT * (last ? 4 : 2), up = chord.slice(1); strings(chord, when(half * 2), [0.03, 0.034, 0.04, 0.046, 0.06][part], [900, 1100, 1300, 1500, 2200][part], long);
      deep(chord[0], when(half * 2), BEAT * 1.1, 0.085); deep(chord[0] + 7, when(half * 2 + 1), BEAT * 0.8, 0.05);
      if (!last) for (let i = 0; i < 4; i++) pluck(up[(i * 2 + half) % up.length] + (part > 2 && i % 2 ? 12 : 0), when(half * 2 + i / 2), part === 2 ? 0.05 : 0.035, i % 2 ? 0.55 : -0.55);
    });
    for (const { step, at: beat, long } of notes) {
      const now = when(beat), ends = last && beat + long >= 4; pluck(step, now, 0.15, -0.1); bell(step + 12, now, 0.05 + 0.02 * Math.min(2, long), 0.15);
      // Brass joins for the second half, and an octave more at the end.
      if (part > 1) { const shape = fade(now, 0.03, part > 3 ? 0.045 : 0.03, long * BEAT * 0.8, ends ? 1.6 : 0.12), dull = air.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.setValueAtTime(700, now); dull.frequency.linearRampToValueAtTime(2300, now + 0.08); dull.connect(shape).connect(all); for (const off of part > 3 ? [0, 12] : [0]) for (const by of [-6, 6]) tone('sawtooth', step + off - 12, now, long * BEAT + (ends ? 1.7 : 0.15), dull, by); }
      if (ends) { drum(now, 0.42); chords[1].slice(1).forEach((up, i) => bell(up + 24, now + i * 0.08, 0.09, i * 0.4 - 0.5)); }
    }
    if (!last) for (let i = 0; i < 8; i++) { jingle(when(i / 2), i % 2 ? 0.03 : 0.055); if (part !== 2 && i % 4 === 0) drum(when(i / 2), 0.2); if (part !== 2 && i % 4 === 2) brush(when(i / 2), 0.06, -0.2); }
  };
  const clap = (at: number, loud: number) => { const node = air.createBufferSource(), body = air.createBiquadFilter(), shape = fade(at, 0.002, loud, 0.015, 0.14); node.buffer = hiss; body.type = 'bandpass'; body.frequency.value = 1700; body.Q.value = 0.8; node.connect(body).connect(shape).connect(all); node.start(at, Math.random() * 2, 0.2); };
  /** One bar of what the music stand plays. */
  const groove = (n: number, at: number, party: boolean) => {
    const { chord, tune, drums, bass, bells, last } = written(n, party), up = chord.slice(1), when = (beats: number) => at + beats * BEAT;
    strings(chord, at, 0.034, drums > 1 ? 1500 : 1000);
    if (bass) for (const [beat, high, long] of [[0, 12, 0.7], [0.75, 12, 0.3], [1.5, 24, 0.35], [2.5, 12, 0.6], [3.5, 19, 0.35]]) deep(chord[0] + high, when(beat), BEAT * long, 0.075);
    if (drums) for (let i = 0; i < 4; i++) { if (drums > 1 || i % 2 === 0) drum(when(i), 0.26); if (drums > 1 && i % 2) clap(when(i), 0.11); brush(when(i + 0.5), 0.045, 0.2); if (drums > 1) brush(when(i + 0.75), 0.016, -0.25); }
    if (last && drums) for (let i = 0; i < 6; i++) clap(when(2.5 + i / 4), 0.025 + i * 0.012);
    // Short chords between the beats, and the tune on top.
    for (const beat of drums ? [0.5, 1.25, 2.5, 3.25] : [0, 2]) up.forEach((step, i) => pluck(step + (i ? 0 : 12), when(beat), 0.034, i % 2 ? 0.5 : -0.5));
    for (const { at: beat, step } of tune) { pluck(step, when(beat), 0.12, 0.1); bell(step + 12, when(beat), 0.022, -0.15); }
    if (bells) [0, 1.5, 3].forEach((beat, i) => bell(up[(i + n) % up.length] + 24, when(beat), 0.045, (i - 1) * 0.5));
  };
  /** The last minute of the year: it winds up, bar by bar, and holds its breath for the last ten seconds. left: bars until midnight. */
  const winding = (left: number, at: number) => {
    const chord = written(left % 4 ? 80 : 81, true).chord, part = Math.max(0, 1 - left / 26), when = (beats: number) => at + beats * BEAT;
    strings(chord, at, 0.03 + 0.03 * part, 700 + 2400 * part);
    if (left > 4) { for (let i = 0; i < 4; i++) drum(when(i), 0.2 + 0.08 * part); for (let i = 0; i < 16; i++) if (left < 13 || i % 2 === 0) pluck(chord[1 + (i * 3 + left) % (chord.length - 1)] + (left < 13 ? 12 : 0), when(i / 4), 0.045 + 0.05 * part, i % 2 ? 0.4 : -0.4); deep(chord[0] + 12, at, BAR, 0.08); }
    // A roll that gets louder and quicker right up to the stroke.
    const hits = left > 13 ? 4 : left > 4 ? 8 : 16; for (let i = 0; i < hits; i++) clap(when(i * 4 / hits), (0.02 + 0.05 * part) * (0.7 + 0.3 * i / hits));
    if (left <= 4) { const node = air.createBufferSource(), wind = air.createBiquadFilter(), shape = air.createGain(); node.buffer = hiss; node.loop = true; wind.type = 'bandpass'; wind.Q.value = 2.5; wind.frequency.setValueAtTime(500 * 2 ** (4 - left), at); wind.frequency.exponentialRampToValueAtTime(500 * 2 ** (5 - left), at + BAR); shape.gain.setValueAtTime(0.03 * (5 - left), at); shape.gain.linearRampToValueAtTime(left > 1 ? 0.03 * (6 - left) : 0.0001, at + BAR); node.connect(wind).connect(shape).connect(all); node.start(at); node.stop(at + BAR); }
  };
  const ready = queue(), due = bars(); let carol: Bar[] | null = null;
  return {
    /** What the stand plays, called over and over. now: seconds by the clock, or null for silence. rest: how many of them until the new year, and whether it is New Year. */
    stand(now: number | null, rest: number, party: boolean) {
      const here = air.currentTime, { fresh, over, list } = ready(now);
      if (over) all.gain.setTargetAtTime(0, here, 0.35);
      if (fresh) { all.gain.cancelScheduledValues(here); all.gain.setTargetAtTime(1, here, 0.4); }
      for (const n of list) { const wait = n * BAR - now!, left = Math.round((rest - wait) / BAR), at = here + Math.max(0, wait); if (left > 0 && left <= 26) winding(left, at); else groove(n, at, party); }
    },
    /** Called over and over. into: seconds into the show, or null when there is none to hear. show: which one it is, as each has another carol, or less than nought for midnight on New Year's Eve. */
    play(into: number | null, show = 0) {
      const now = air.currentTime, { fresh, over, list } = due(into);
      if (over) all.gain.setTargetAtTime(0, now, 0.4);
      if (fresh) { carol = show < 0 ? syne : festive ? carols[show % carols.length] : null; all.gain.cancelScheduledValues(now); all.gain.setTargetAtTime(1, now, 0.05); }
      for (const n of list) { const at = Math.max(now, now + n * BAR - into!); if (carol) sung(carol, n, at); else bar(n, at); }
    },
  };
}
