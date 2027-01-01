import * as T from 'three';
import type { crowd } from './crowd';
import { WEARS } from './costume';
import { LEVEL } from './fountain';
import { ACTS, heading, type Act } from './ground';
import { HIGH, JAR, kit, TABLE, worn } from './kit';
import type { Lights } from './light';
import { DEAL, FLIGHT, GLOW, magic, type Tricks } from './magic';
import { LONG, rising } from './routines';

/**
 * The street performers: a magician, a living statue and a mime. What they do
 * follows the time of day, so everybody sees and hears the same thing at the
 * same moment and nothing about it is sent anywhere. Only tips are.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Move = Parameters<People['direct']>[1];
/** Starts a recording at a place, so many seconds in. Less than nothing is so long from now. */
export type Play = (name: string, x: number, y: number, z: number, into: number) => void;
/** Above every number the server can give somebody. */
export const FIRST = 71001;
const NUMBER: Record<Act, number> = { magician: FIRST, statue: FIRST + 1, mime: FIRST + 2 }, acts = Object.keys(NUMBER) as Act[];
/** Which of the crowd's bodies each of them has, how wide their hats are and where on the head they sit. */
const BODY: Record<Act, { body: number; crown: [number, number, number]; wide: number }> = { magician: { body: 19, crown: [0, 1.728, -0.012], wide: 0.98 }, statue: { body: 15, crown: [0, 1.732, -0.012], wide: 1.02 }, mime: { body: 1, crown: [0, 1.655, -0.035], wide: 0.8 } };

/** What they say. The recordings go by the same names, in public/square/acts. */
export const LINES: Record<string, string> = {
  m1: 'Good evening, good evening! Come closer. Closer! I only bite on Tuesdays.', m2: 'An ordinary pack of cards. Fifty-two of them. No strings, no wires, no rent.', m3: 'And now, a little light. It does whatever I tell it. Unlike my cat.',
  m4: 'My hat. Empty, as you can see. Empty, like my bank account. And yet...', m5: 'Doves! I was hoping for a pizza.', m6: 'For my last trick, I shall disappear. Ladies and gentlemen... goodbye!', m7: 'Over here! Did you miss me?', m8: 'Thank you! You have been wonderful.',
  n1: 'Gather round! No refunds, mostly because it is free.', n2: 'Pick a card. Any card. Too late, they have picked you.', n3: 'Hush now. It is shy.', n4: 'One tap for luck. Two taps for lunch.',
  t1: 'For me? You are too kind!', t2: 'Now that is what I call magic!', s1: 'Thank you, kind stranger.', s2: 'Ahh. My nose has been itching since Tuesday.', s3: 'Much obliged. Back to work.',
  b2: 'Nothing up my sleeve. Well. An arm.', b3: 'And now, fire! Do not try this at home. I did. I live in a caravan now.', b5: 'I asked for a rabbit. The rabbit asked for more money.', b6: 'No strings, no wires, and no insurance. Up I go!', b7: 'Lovely view. I left my oven on.', b8: 'You have been wonderful. So have I.',
  s4: 'I have stood here so long, pigeons send me post.', s5: 'Too kind. I was about to sneeze.', s6: 'My feet thank you. All two of them.',
};
/** How long somebody reads a line for. */
export const reading = (line: string) => Math.max(2.6, 1 + (LINES[line] ?? '').length * 0.062);

type Beat = [from: number, move: Move, ease?: number];
type Cue = [at: number, name: string];
/** One show, second by second. Every other one has other lines. */
export const SHOW = 92, CARDS = 14, ORB = 32, TAP = 54, DOVES = TAP + 1.6, GONE = 70, BACK = 73.5, STROLL = 77;
const BEATS: Beat[] = [[0, 'wave'], [3.2, 'talk'], [8, 'present'], [CARDS, 'cards'], [CARDS + DEAL, 'talk'], [ORB, 'orb'], [ORB + GLOW, 'present'], [TAP, 'tap', 0.4], [TAP + LONG.tap, 'present'], [61, 'talk'], [67, 'present'], [BACK, 'wave', 0.01], [STROLL, 'walk', 0.25], [80, 'talk'], [85, 'bow', 0.4], [85 + LONG.bow, 'hips']];
const CUES: Cue[] = [[0.6, 'm1'], [8.4, 'm2'], [CARDS, 'fx-cards'], [CARDS + 4.5, 'fx-cards'], [CARDS + DEAL + 0.4, 'm3'], [ORB, 'fx-orb'], [ORB + 5, 'fx-orb'], [ORB + 10, 'fx-orb'], [ORB + GLOW + 0.3, 'm4'], [DOVES, 'fx-doves'], [DOVES + 0.5, 'fx-ooh'], [TAP + 4.4, 'm5'], [61.4, 'm6'], [GONE, 'fx-poof'], [BACK, 'fx-poof'], [BACK + 0.8, 'm7'], [80, 'm8'], [85.4, 'fx-clap']];
const OTHER: Record<string, string> = { m1: 'n1', m2: 'n2', m3: 'n3', m4: 'n4' };
/** The other show: silk without end, fire, stars out of the hat, and he takes off. */
export const SILKS = CARDS, FIRE = ORB, STARS = DOVES, RISE = 66;
const PULLS = LONG.silks * 4;
const SECOND: Beat[] = [[0, 'wave'], [3.2, 'talk'], [8, 'present'], [SILKS, 'silks'], [SILKS + PULLS, 'talk'], [FIRE, 'orb'], [FIRE + GLOW, 'present'], [TAP, 'tap', 0.4], [TAP + LONG.tap, 'present'], [61, 'talk'], [RISE, 'lift', 0.5], [RISE + LONG.lift, 'talk'], [85, 'bow', 0.4], [85 + LONG.bow, 'hips']];
const CALLS: Cue[] = [[0.6, 'n1'], [8.4, 'b2'], [SILKS + 0.3, 'fx-cards'], [SILKS + 6.3, 'fx-cards'], [SILKS + PULLS + 0.4, 'b3'], [FIRE, 'fx-orb'], [FIRE + 5, 'fx-orb'], [FIRE + 10, 'fx-orb'], [FIRE + GLOW + 0.3, 'n4'], [STARS, 'fx-orb'], [STARS + 0.5, 'fx-ooh'], [TAP + 4.4, 'b5'], [61.2, 'b6'], [RISE + 1, 'fx-orb'], [RISE + 2.4, 'fx-ooh'], [77, 'b7'], [81.5, 'b8'], [85.4, 'fx-clap']];
/** Where he comes back, from where he stands. */
const ELSEWHERE: [number, number, number] = [3.1, 0, 2.1];
/** Everything the mime does in a round, long enough that hardly anybody sees the same thing twice. */
export const MIME: Beat[] = [[0, 'wall'], [16, 'rope'], [32, 'curtsy', 0.4], [36, 'ledge'], [52, 'juggle'], [61.6, 'curtsy', 0.4], [65.6, 'wind'], [77.6, 'balloon'], [97.6, 'flower'], [105.6, 'curtsy', 0.4], [109.6, 'lid'], [121.6, 'climb', 0.5], [133.6, 'curtsy', 0.4]], MIMED = 137.6;
/** Every so often the statue moves for nobody, so that people see he can, and stands another way from then on. */
export const STIR = 48, POSES = ['statue', 'thinker', 'archer', 'liberty', 'strong'] as const;
/** How the statue stands at a time of day, in seconds. Every third change he waves on the way. */
export function standing(now: number): { move: Move; at: number; ease: number } {
  const turn = Math.floor(now / STIR), t = now - turn * STIR;
  return turn % 3 === 0 && t < 3 ? { move: 'wave', at: t, ease: 0.9 } : { move: POSES[turn % POSES.length], at: 0, ease: 2.2 };
}

const beat = (beats: Beat[], t: number) => { let found = beats[0]; for (const one of beats) if (one[0] <= t) found = one; return { move: found[1], at: t - found[0], ease: found[2] ?? 0.6 }; };

/** What the magician does at a time of day, in seconds. where: how far he is from the stand to where he comes back, from nought to one. */
export function conjuring(now: number) {
  const round = Math.floor(now / SHOW), t = now - round * SHOW, second = round % 2 === 1, step = beat(second ? SECOND : BEATS, t), since = (from: number, long: number) => t >= from && t < from + long ? t - from : null;
  const nothing: Tricks = { cards: null, orb: null, tap: since(TAP, LONG.tap), doves: null, silks: null, fire: null, stars: null, lift: null };
  if (second) return { ...step, t, round, tricks: { ...nothing, silks: since(SILKS, PULLS + 0.6), fire: since(FIRE, GLOW), stars: since(STARS, 6), lift: since(RISE, LONG.lift) }, away: false, where: 0, cues: CALLS };
  const tricks: Tricks = { ...nothing, cards: since(CARDS, DEAL), orb: since(ORB, GLOW), doves: since(DOVES, FLIGHT) };
  return { ...step, t, round, tricks, away: t >= GONE && t < BACK, where: t < BACK ? 0 : t < STROLL ? 1 : Math.max(0, 1 - (t - STROLL) / 2.9), cues: CUES.map(([at, name]): Cue => [at, round % 4 ? OTHER[name] ?? name : name]) };
}
/** What the statue does, so many seconds after a tip: he creaks, waves, says thanks, bows, dances for a big one, and is a statue again. which: the how manieth tip, for another dance and another thank you. */
export function thanks(t: number, big: boolean, which = 0): { move: Move; at: number; ease: number } | null {
  const dance = big ? 6.5 : 0, steps = (['dance', 'robot', 'twist'] as const)[which % 3], hello = (['wave', 'cheer', 'laugh'] as const)[which % 3];
  if (t < 0.5) return { move: 'statue', at: 0, ease: 1 };
  if (t < 4.2) return { move: hello, at: t - 0.5, ease: 1.1 };
  if (t < 4.2 + dance) return { move: steps, at: t - 4.2, ease: 0.8 };
  if (t < 4.2 + dance + LONG.bow) return { move: 'bow', at: t - 4.2 - dance, ease: 0.6 };
  return null;
}

/** From how many tokens a tip is a big one, and how many coins fly for it: three for a single token, more for more. */
export const BIG = 500, handful = (amount: number) => Math.min(24, Math.round(3 + Math.log2(Math.max(1, amount)) * 1.1));

export function troupe(scene: T.Scene, people: People, light: Lights, high: { value: number }, twice: <O extends T.Object3D>(object: O) => O, fine: boolean) {
  const { time } = people.shared, show = magic(time as { value: number }, high), row = {} as Record<Act, number>;
  for (const act of acts) { const at = ACTS[act]; row[act] = people.cast(NUMBER[act], BODY[act].body, WEARS[act], [at.x, at.z, heading(at)], 1, HIGH[act]); }
  const clothes = worn({ magician: { row: row.magician, ...BODY.magician }, statue: { row: row.statue, ...BODY.statue }, mime: { row: row.mime, ...BODY.mime } }, people.shared, fine);
  scene.add(twice(kit(light, time as { value: number }, fine)), twice(clothes.mesh), twice(show.group));
  /** From where an act stands to where that is in the square. */
  const out = (act: Act, [x, y, z]: [number, number, number], into = new T.Vector3()) => { const { x: ax, z: az } = ACTS[act], a = heading(ACTS[act]), c = Math.cos(a), s = Math.sin(a); return into.set(ax + c * x + s * z, y, az - s * x + c * z); };
  const spots = Object.fromEntries(acts.map(act => [act, new T.Vector3()])) as Record<Act, T.Vector3>, spoken = new Map<Act, { line: string; at: number }>(), begun = new Set<string>();
  const mine = (act: Act) => people.people.get(NUMBER[act])!;
  let tipped: { at: number; big: boolean; line: string; which: number } | null = null, echo: { move: Move; at: number; long: number } | null = null, was = 0, tips = 0;
  const say = (act: Act, line: string, at: number) => { if (line in LINES) spoken.set(act, { line, at }); };
  const place = (at: [number, number, number]) => out('magician', [at[0], at[1] + HIGH.magician, at[2]]);

  /** Coins fly from one place into another, with their sound. */
  const pay = (from: { x: number; z: number }, hat: T.Vector3, amount: number, play?: Play) => { show.toss([from.x, 1.25, from.z], [hat.x, hat.y, hat.z], time.value as number, handful(amount)); play?.('fx-coin', hat.x, hat.y, hat.z, -0.75); };

  return {
    pay, /** What hats are made of, for others who wear one. */ cloth: clothes.mesh.material,
    /** now: the time of day in milliseconds. */
    step(now: number, play?: Play) {
      const s = now / 1000; if (Math.abs(s - was) > 2) echo = null; was = s;
      const act = conjuring(s), he = mine('magician'), from = out('magician', [0, 0, 0]), to = out('magician', ELSEWHERE), face = heading(ACTS.magician);
      he.x = he.toX = T.MathUtils.lerp(from.x, to.x, act.where); he.z = he.toZ = T.MathUtils.lerp(from.z, to.z, act.where); he.face = act.move === 'walk' ? Math.atan2(from.x - to.x, from.z - to.z) : face; he.hidden = act.away;
      if (act.move === 'walk' && act.where === 0) { act.move = 'hips'; act.ease = 0.4; }
      const off = Math.hypot(he.x - from.x, he.z - from.z), stage = HIGH.magician * (1 - T.MathUtils.smoothstep(off, 1.8, 2.15)) + (act.tricks.lift === null ? 0 : rising(act.tricks.lift)); he.part!.high = stage;
      people.direct(NUMBER.magician, act.move, act.at, act.ease); clothes.on.x = act.away ? 0 : 1; clothes.wand.value = act.move === 'tap' || act.move === 'present' && act.t < CARDS || act.tricks.lift !== null ? 1 : 0;
      spots.magician.set(he.x, stage + 1.6, he.z);

      if (tipped && !thanks(s - tipped.at, tipped.big, tipped.which)) tipped = null;
      const still = tipped ? thanks(s - tipped.at, tipped.big, tipped.which)! : standing(s);
      people.direct(NUMBER.statue, still.move, still.at, still.ease); out('statue', [0, HIGH.statue + 1.6, 0], spots.statue);

      if (echo && s - echo.at > echo.long) echo = null;
      const silent = echo && s >= echo.at ? { move: echo.move, at: s - echo.at, ease: 0.3 } : beat(MIME, s % MIMED); people.direct(NUMBER.mime, silent.move, silent.at, silent.ease); out('mime', [0, 1.5, 0], spots.mime);

      for (const [at, name] of act.cues) {
        const into = act.t - at, key = `${act.round}:${at}`; if (into < 0 || into > 9 || begun.has(key)) continue;
        begun.add(key); if (begun.size > 60) begun.delete(begun.values().next().value!);
        if (name in LINES) { if (into < reading(name)) say('magician', name, s - into); }
        // Smoke only shows to whoever is there from the start.
        if (name === 'fx-poof' && into < 1) show.puff(he.x, stage, he.z, time.value as number - into);
        const spot = name === 'fx-orb' ? place([0, 1.4, 0.4]) : name === 'fx-doves' ? place([0.4, 2, 0.7]) : spots.magician; play?.(name, spot.x, spot.y, spot.z, into);
      }
      show.step(time.value as number, act.tricks, place, TABLE, face);
    },
    /** Which line somebody is saying, for the bubble over their head. */
    says(n: number) { const act = acts.find(one => NUMBER[one] === n), one = act && spoken.get(act); return one && was >= one.at && was - one.at < reading(one.line) ? LINES[one.line] : ''; },
    /** Somebody close to the mime reacts, and she does the same. */
    copy(x: number, z: number, move: Move) { if (Math.hypot(x - ACTS.mime.x, z - ACTS.mime.z) < 6 && (!echo || was - echo.at > 1.5)) echo = { move, at: was + 0.45, long: 3.4 }; },
    /** Somebody at (x, z) throws coins into the fountain. spot picks a place in the water, and into hears where each lands and in how many seconds. */
    wish(from: { x: number; z: number }, amount: number, spot: () => [number, number], into: (at: [number, number], after: number) => void) {
      const many = amount < 2 ? 1 : handful(amount), throws = Math.min(5, many);
      for (let i = 0; i < throws; i++) { const at = spot(), after = 0.35 + i * 0.16; show.toss([from.x, 1.45, from.z], [at[0], LEVEL, at[1]], (time.value as number) + after, Math.ceil((many - i) / throws)); into(at, after + 0.85); }
    },
    /** Somebody at (x, z) has put tokens into a hat. */
    tip(act: string, from: { x: number; z: number } | null, amount: number, play?: Play) {
      if (!(act in ACTS)) return;
      const big = amount >= BIG, who = act as Act, hat = out(who, JAR[who]), start = from ?? out(who, [0, 0, 2.6]); tips++; pay(start, hat, amount, play);
      if (who === 'statue' && !tipped) { const line = `s${tips % 6 + 1}`; tipped = { at: was, big, line, which: tips }; play?.('fx-creak', spots.statue.x, spots.statue.y, spots.statue.z, 0); play?.(line, spots.statue.x, spots.statue.y, spots.statue.z, -1.6); say('statue', line, was + 1.6); }
      if (who === 'mime') echo = { move: tips % 2 ? 'curtsy' : 'cheer', at: was + 0.5, long: tips % 2 ? LONG.bow : 3 };
      if (who === 'magician' && !this.says(NUMBER.magician)) { const line = `t${tips % 2 + 1}`; play?.(line, spots.magician.x, spots.magician.y, spots.magician.z, -0.9); say('magician', line, was + 0.9); }
    },
  };
}
export type Troupe = ReturnType<typeof troupe>;
