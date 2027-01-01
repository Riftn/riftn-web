import * as T from 'three';
import type { crowd } from './crowd';
import { WEARS } from './costume';
import { LEVEL } from './fountain';
import { ACTS, heading, type Act } from './ground';
import { props, type Turn } from './juggler';
import { HIGH, JAR, kit, TABLE, worn } from './kit';
import type { Lights } from './light';
import { DEAL, FLIGHT, GLOW, magic, type Tricks } from './magic';
import { LONG, rising, TOSS } from './routines';
import { chess, tables } from './chess';
import { racks } from './scooters';
import { sellers, shops } from './stalls';

/**
 * The street performers: a magician, a living statue, a mime, a town crier, a juggler and a fortune teller. What they do
 * follows the time of day, so everybody sees and hears the same thing at the
 * same moment and nothing about it is sent anywhere. Only tips are.
 */
type People = Awaited<ReturnType<typeof crowd>>;
type Move = Parameters<People['direct']>[1];
/** Starts a recording at a place, so many seconds in. Less than nothing is so long from now. */
export type Play = (name: string, x: number, y: number, z: number, into: number) => void;
/** Above every number the server can give somebody. */
export const FIRST = 71001;
const NUMBER: Record<Act, number> = { magician: FIRST, statue: FIRST + 1, mime: FIRST + 2, crier: FIRST + 3, juggler: FIRST + 4, teller: FIRST + 5 }, acts = Object.keys(ACTS) as Act[];
/** Which of the crowd's bodies each of them has, how wide their hats are and where on the head they sit. */
const BODY: Record<Act, { body: number; crown: [number, number, number]; wide: number }> = { magician: { body: 19, crown: [0, 1.728, -0.012], wide: 0.98 }, statue: { body: 15, crown: [0, 1.732, -0.012], wide: 1.02 }, mime: { body: 1, crown: [0, 1.655, -0.035], wide: 0.8 }, crier: { body: 12, crown: [0, 1.728, -0.012], wide: 1 }, juggler: { body: 13, crown: [0, 1.728, -0.012], wide: 1 }, teller: { body: 10, crown: [0, 1.6, -0.02], wide: 0.9 } };

/** What they say. The recordings go by the same names, in public/square/acts. */
export const LINES: Record<string, string> = {
  m1: 'Good evening, good evening! Come closer. Closer! I only bite on Tuesdays.', m2: 'An ordinary pack of cards. Fifty-two of them. No strings, no wires, no rent.', m3: 'And now, a little light. It does whatever I tell it. Unlike my cat.',
  m4: 'My hat. Empty, as you can see. Empty, like my bank account. And yet...', m5: 'Doves! I was hoping for a pizza.', m6: 'For my last trick, I shall disappear. Ladies and gentlemen... goodbye!', m7: 'Over here! Did you miss me?', m8: 'Thank you! You have been wonderful.',
  n1: 'Gather round! No refunds, mostly because it is free.', n2: 'Pick a card. Any card. Too late, they have picked you.', n3: 'Hush now. It is shy.', n4: 'One tap for luck. Two taps for lunch.',
  t1: 'For me? You are too kind!', t2: 'Now that is what I call magic!', s1: 'Thank you, kind stranger.', s2: 'Ahh. My nose has been itching since Tuesday.', s3: 'Much obliged. Back to work.',
  e2: 'Nothing up my sleeve. Well. An arm.', e3: 'And now, fire! Do not try this at home. I did. I live in a caravan now.', e5: 'I asked for a rabbit. The rabbit asked for more money.', e6: 'No strings, no wires, and no insurance. Up I go!', e7: 'Lovely view. I left my oven on.', e8: 'You have been wonderful. So have I.',
  s4: 'I have stood here so long, pigeons send me post.', s5: 'Too kind. I was about to sneeze.', s6: 'My feet thank you. All two of them.',
  k0: 'Oyez! Oyez! Oyez! Hear ye, hear ye!', k1: 'The snow is fresh, the lamps are lit, and all is well!', k2: 'The Great Riftini performs tonight! Hold on to your watches!', k3: 'Lost: one glove! Found: one glove! Not the same glove!', k4: 'Throw a coin in the fountain and make a wish! No swimming! Again!',
  k5: 'Any free corner is yours! Step up and speak your mind!', k6: 'The mime has made a statement! There is nothing to report!', k7: 'By order of the Town Hall, everybody must dance!', k8: 'Somebody fed the pigeons! The pigeons send their thanks!', k9: 'The statue moved! I saw it! Nobody believes me!',
  o1: 'Come closer. The ball has already seen you.', o2: 'Your future is foggy. No, wait. That is breath on the glass.', o3: 'Madame Rosa knows all. Except where she put her keys.', o4: 'Ask the ball anything. It mostly answers in weather.',
  p1: 'You will lose a glove. Then you will find two.', p2: 'A tall stranger will dance badly near you. It may be you.', p3: 'I see snow. Lots of snow. The ball is very good at weather.', p4: 'Somebody is thinking of you. They want their charger back.', p5: 'This year you will finish what you began. The cheese, probably.', p6: 'Beware of the pigeon. It remembers the bread.',
  p7: 'You will speak on a corner, and people will listen.', p8: 'An old friend will write to you. Write back this time.', p9: 'Something round and warm is coming to you. A doughnut, I think.', p10: 'The mime will tell you a secret. Do not repeat it.', p11: 'Good news! The ball says yes. What was the question?', p12: 'A long journey awaits you. To the fountain and back.',
  q1: 'The stars thank you. So does my landlord.', q2: 'Ah! I saw that coming.',
  w1: 'Three balls! Easy! My nan can do this. She taught me.', w2: 'Now five! Nobody sneeze!', w3: 'Clubs! They hurt more. Ask my foot.', w4: 'And now, fire! Stand back! Further! This is my good sleeve!', w5: 'Thank you! Nothing burnt that we cannot replace!',
  v1: 'Much obliged! That pays for the eyebrows!', v2: 'You are a legend! Catch! No, wait. Do not.',
  u1: 'Hear ye! A generous soul walks among us!', u2: 'Three cheers for this fine person!',
};
/** How long a line stays up: long enough to read, and as long as it takes to say. */
export const reading = (line: string) => Math.max(2.8, 1.6 + (LINES[line] ?? '').length * 0.078);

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
const CALLS: Cue[] = [[0.6, 'n1'], [8.4, 'e2'], [SILKS + 0.3, 'fx-cards'], [SILKS + 6.3, 'fx-cards'], [SILKS + PULLS + 0.4, 'e3'], [FIRE, 'fx-orb'], [FIRE + 5, 'fx-orb'], [FIRE + 10, 'fx-orb'], [FIRE + GLOW + 0.3, 'n4'], [STARS, 'fx-orb'], [STARS + 0.5, 'fx-ooh'], [TAP + 4.4, 'e5'], [62, 'e6'], [RISE + 1, 'fx-orb'], [RISE + 2.4, 'fx-ooh'], [77, 'e7'], [81.5, 'e8'], [85.4, 'fx-clap']];
/** Where he comes back, from where he stands. */
const ELSEWHERE: [number, number, number] = [3.1, 0, 2.1];
/** Everything the mime does in a round, long enough that hardly anybody sees the same thing twice. */
export const MIME: Beat[] = [[0, 'wall'], [16, 'rope'], [32, 'curtsy', 0.4], [36, 'typing', 1.1], [49.6, 'piano', 0.7], [63.2, 'curtsy', 1], [67.2, 'ledge'], [83.2, 'juggle'], [92.8, 'button'], [99.2, 'lever'], [105.4, 'curtsy', 0.4], [109.4, 'wind'], [121.4, 'balloon'], [141.4, 'driving', 1.1], [151.4, 'drink', 0.8], [159.6, 'curtsy', 1], [163.6, 'flower'], [171.6, 'violin'], [187.2, 'lid'], [199.2, 'fishing'], [207.8, 'curtsy', 0.4], [211.8, 'climb', 0.5], [223.8, 'curtsy', 0.4]], MIMED = 227.8;
/** What the town crier does: the bell, and then three pieces of news. Every round has other news. */
export const NEWS = 46, TALES = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9'];
const CRIES: Beat[] = [[0, 'ring', 0.5], [3, 'cheer'], [6.4, 'read'], [30, 'bow', 0.4], [30 + LONG.bow, 'ease']];
export function crying(now: number) {
  const round = Math.floor(now / NEWS), t = now - round * NEWS, news = [0, 1, 2].map((_, i): Cue => [8.6 + i * 7.6, TALES[(round * 3 + i) % TALES.length]]);
  return { ...beat(CRIES, t), t, round, cues: [[0, 'fx-bell'], [3, 'k0'], ...news] as Cue[] };
}
/** What the juggler does: three balls, five of them, clubs, and then the clubs are on fire. */
export const ACT = 84, TURNS: Turn[] = [{ what: 'balls', many: 3, from: 5, to: 17 }, { what: 'balls', many: 5, from: 21, to: 34 }, { what: 'clubs', many: 3, from: 40, to: 52 }, { what: 'fire', many: 3, from: 58, to: 73 }];
const FEATS: Beat[] = [[0, 'talk'], [4.4, 'toss', 0.5], [18.6, 'talk'], [20.4, 'toss', 0.5], [36, 'cheer'], [37.6, 'talk'], [39.4, 'toss', 0.5], [53.6, 'talk'], [57.4, 'toss', 0.5], [74.6, 'cheer'], [78, 'bow', 0.4], [78 + LONG.bow, 'hips']];
const SHOUTS: Cue[] = [[0.5, 'w1'], [18.2, 'w2'], [36, 'fx-clap'], [37.4, 'w3'], [53.4, 'w4'], [58.4, 'fx-ooh'], [74.8, 'fx-clap'], [75.6, 'w5']];
export function juggling(now: number) {
  const round = Math.floor(now / ACT), t = now - round * ACT, step = beat(FEATS, t), turn = TURNS.find(({ from, to, many }) => t > from - 0.4 && t < to + many * TOSS) ?? null;
  // The hands keep to the same beat as what they throw.
  return { ...step, at: step.move === 'toss' ? t - TURNS.reduce((last, { from }) => t > from - 1 ? from : last, 0) + LONG.juggle : step.at, t, round, turn, cues: SHOUTS };
}
/** What the fortune teller does while nobody is at her table, and how many fortunes the ball knows. */
const VISIONS: Beat[] = [[0, 'gaze'], [16, 'spirits', 0.5], [16 + LONG.spirits, 'gaze', 0.5], [30, 'talk']], VISION = 36, FORTUNES = 12;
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
  const { time } = people.shared, show = magic(time as { value: number }, high), air = props(), row = {} as Record<Act, number>;
  for (const act of acts) { const at = ACTS[act]; row[act] = people.cast(NUMBER[act], BODY[act].body, WEARS[act], [at.x, at.z, heading(at)], 1, HIGH[act]); }
  const clothes = worn(Object.fromEntries(acts.map(act => [act, { row: row[act], ...BODY[act] }])) as Record<Act, { row: number } & typeof BODY[Act]>, people.shared, fine);
  scene.add(twice(kit(light, time as { value: number }, fine, [...shops(fine), ...tables(fine), ...racks(fine)])), twice(clothes.mesh), twice(show.group), air.group);
  /** From where an act stands to where that is in the square. */
  const out = (act: Act, [x, y, z]: [number, number, number], into = new T.Vector3()) => { const { x: ax, z: az } = ACTS[act], a = heading(ACTS[act]), c = Math.cos(a), s = Math.sin(a); return into.set(ax + c * x + s * z, y, az - s * x + c * z); };
  const games = chess(people, light, time as { value: number }, fine); scene.add(games.mesh);
  const food = sellers(people), spots = Object.fromEntries(acts.map(act => [act, new T.Vector3()])) as Record<Act, T.Vector3>, spoken = new Map<Act, { line: string; at: number }>(), begun = new Set<string>();
  const mine = (act: Act) => people.people.get(NUMBER[act])!;
  let tipped: { at: number; big: boolean; line: string; which: number } | null = null, echo: { move: Move; at: number; long: number } | null = null, was = 0, tips = 0, echoed = 0, told = Math.floor(Math.random() * FORTUNES), fate: { at: number; line: string } | null = null, waits = 0;
  const say = (act: Act, line: string, at: number) => { if (line in LINES) spoken.set(act, { line, at }); };
  const place = (at: [number, number, number]) => out('magician', [at[0], at[1] + HIGH.magician, at[2]]);

  /** Coins fly from one place into another, with their sound. */
  const pay = (from: { x: number; z: number }, hat: T.Vector3, amount: number, play?: Play) => { show.toss([from.x, 1.25, from.z], [hat.x, hat.y, hat.z], time.value as number, handful(amount)); play?.('fx-coin', hat.x, hat.y, hat.z, -0.75); };

  return {
    pay, /** What hats are made of, for others who wear one. */ cloth: clothes.mesh.material,
    /** now: the time of day in milliseconds. you: where you stand, if you walk about. eye: where you look from. */
    step(now: number, play?: Play, you?: { n: number; x: number; z: number } | null, eye?: { x: number; z: number }) {
      const s = now / 1000; if (Math.abs(s - was) > 2) echo = null; was = s;
      const act = conjuring(s), he = mine('magician'), from = out('magician', [0, 0, 0]), to = out('magician', ELSEWHERE), face = heading(ACTS.magician);
      he.x = he.toX = T.MathUtils.lerp(from.x, to.x, act.where); he.z = he.toZ = T.MathUtils.lerp(from.z, to.z, act.where); he.face = act.move === 'walk' ? Math.atan2(from.x - to.x, from.z - to.z) : face; he.hidden = act.away;
      if (act.move === 'walk' && act.where === 0) { act.move = 'hips'; act.ease = 0.4; }
      const off = Math.hypot(he.x - from.x, he.z - from.z), stage = HIGH.magician * (1 - T.MathUtils.smoothstep(off, 1.8, 2.15)) + (act.tricks.lift === null ? 0 : rising(act.tricks.lift)); he.part!.high = stage;
      people.direct(NUMBER.magician, act.move, act.at, act.ease); clothes.on[acts.indexOf('magician')] = act.away ? 0 : 1; clothes.wand.value = act.move === 'tap' || act.move === 'present' && act.t < CARDS || act.tricks.lift !== null ? 1 : 0;
      spots.magician.set(he.x, stage + 1.6, he.z);

      if (tipped && !thanks(s - tipped.at, tipped.big, tipped.which)) tipped = null;
      const still = tipped ? thanks(s - tipped.at, tipped.big, tipped.which)! : standing(s);
      people.direct(NUMBER.statue, still.move, still.at, still.ease); out('statue', [0, HIGH.statue + 1.6, 0], spots.statue);

      if (echo && s - echo.at > echo.long) echo = null;
      const silent = echo && s >= echo.at ? { move: echo.move, at: s - echo.at, ease: 0.3 } : beat(MIME, s % MIMED); people.direct(NUMBER.mime, silent.move, silent.at, silent.ease); out('mime', [0, 1.5, 0], spots.mime);

      const cry = crying(s), glad = echoed && s - echoed < 3; if (echoed && s - echoed > 8) echoed = 0;
      people.direct(NUMBER.crier, glad ? 'ring' : cry.move, glad ? s - echoed : cry.at, glad ? 0.3 : cry.ease); out('crier', [0, HIGH.crier + 1.6, 0], spots.crier);
      food.step(now, play, you); games.step(now, play, eye);
      // Whoever comes to her table hears their fortune, each time another one, and nobody else does.
      const near = !!you && Math.hypot(you.x - ACTS.teller.x, you.z - ACTS.teller.z) < ACTS.teller.room + 2.9; out('teller', [0, HIGH.teller + 1.5, 0], spots.teller);
      if (fate && (s < fate.at || s - fate.at > 11)) { fate = null; waits = s + 9; }
      if (near && !fate && s > waits) { const line = `p${told++ % FORTUNES + 1}`; fate = { at: s, line }; say('teller', line, s + 4.2); play?.('fx-orb', spots.teller.x, spots.teller.y, spots.teller.z, 0); play?.(line, spots.teller.x, spots.teller.y, spots.teller.z, -4.2); }
      const idle = s % VISION, into = fate ? s - fate.at : 0, sees = fate ? into < 4 ? { move: 'spirits' as Move, at: into, ease: 0.5 } : into < 9 ? { move: 'talk' as Move, at: into - 4, ease: 0.4 } : { move: 'gaze' as Move, at: into, ease: 0.6 } : beat(VISIONS, idle); people.direct(NUMBER.teller, sees.move, sees.at, sees.ease);
      const murmur = `o${Math.floor(s / VISION)}`; if (!fate && idle > 30 && idle < 32 && !begun.has(murmur)) { begun.add(murmur); const line = `o${Math.floor(s / VISION) % 4 + 1}`; say('teller', line, s - idle + 30); play?.(line, spots.teller.x, spots.teller.y, spots.teller.z, idle - 30); }
      const feat = juggling(s); people.direct(NUMBER.juggler, feat.move, feat.at, feat.ease); out('juggler', [0, HIGH.juggler + 1.6, 0], spots.juggler);
      for (const [who, { cues, t, round }] of [['crier', cry], ['juggler', feat]] as const) for (const [at, name] of cues) {
        const into = t - at, key = `${who}${round}:${at}`; if (into < 0 || into > 6 || begun.has(key) || who === 'crier' && echoed) continue;
        begun.add(key); if (name in LINES && into < reading(name)) say(who, name, s - into); play?.(name, spots[who].x, spots[who].y, spots[who].z, into);
      }
      for (const [at, name] of act.cues) {
        const into = act.t - at, key = `${act.round}:${at}`; if (into < 0 || into > 9 || begun.has(key)) continue;
        begun.add(key); if (begun.size > 60) begun.delete(begun.values().next().value!);
        if (name in LINES) { if (into < reading(name)) say('magician', name, s - into); }
        // Smoke only shows to whoever is there from the start.
        if (name === 'fx-poof' && into < 1) show.puff(he.x, stage, he.z, time.value as number - into);
        const spot = name === 'fx-orb' ? place([0, 1.4, 0.4]) : name === 'fx-doves' ? place([0.4, 2, 0.7]) : spots.magician; play?.(name, spot.x, spot.y, spot.z, into);
      }
      show.step(time.value as number, act.tricks, place, TABLE, face, light => { air.step(feat.t, feat.turn, at => out('juggler', [at[0], at[1] + HIGH.juggler, at[2]]), heading(ACTS.juggler), light); if (eye) food.steam(time.value as number, eye, light); });
    },
    /** Which line somebody is saying, for the bubble over their head. */
    says(n: number) { if (games.is(n)) return games.says(n); if (food.is(n)) return food.says(n); const act = acts.find(one => NUMBER[one] === n), one = act && spoken.get(act); return one && was >= one.at && was - one.at < reading(one.line) ? LINES[one.line] : ''; },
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
      if (who === 'crier') { const line = `u${tips % 2 + 1}`; echoed = was; play?.('fx-bell', spots.crier.x, spots.crier.y, spots.crier.z, 0); play?.(line, spots.crier.x, spots.crier.y, spots.crier.z, -1); say('crier', line, was + 1); }
      if (who === 'juggler') { const line = `v${tips % 2 + 1}`; play?.(line, spots.juggler.x, spots.juggler.y, spots.juggler.z, -0.9); say('juggler', line, was + 0.9); }
      if (who === 'teller') { const line = `q${tips % 2 + 1}`; play?.(line, spots.teller.x, spots.teller.y, spots.teller.z, -0.9); say('teller', line, was + 0.9); }
      if (who === 'mime') echo = { move: tips % 2 ? 'curtsy' : 'cheer', at: was + 0.5, long: tips % 2 ? LONG.bow : 3 };
      if (who === 'magician' && !this.says(NUMBER.magician)) { const line = `t${tips % 2 + 1}`; play?.(line, spots.magician.x, spots.magician.y, spots.magician.z, -0.9); say('magician', line, was + 0.9); }
    },
  };
}
export type Troupe = ReturnType<typeof troupe>;
