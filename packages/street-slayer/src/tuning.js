/**
 * Every number that decides how Street Slayer plays, in one place.
 *
 * World units are the delivered layout's pixels: the street is 4600 wide and
 * the camera shows 854 of it, the project's own design width. `y` is depth on
 * the pavement (bigger is nearer the camera), `z` is height off the ground.
 */

export const STREET = {
  width: 4600,
  /** The camera's width for rules: bounds, spawn edges, progress. Wider screens just see more scenery. */
  view: 854,
  /** The widest slice any screen is shown. Past this the frame letterboxes. */
  maxView: 1120,
  top: 302,
  bottom: 446,
  gravity: 1900,
};

/** Camera-left positions where the street locks until the gang there is down. */
export const ZONES = [
  { at: 0, waves: 2, mix: [2, 4, 6] },
  { at: 640, waves: 2, mix: [2, 4, 6, 8] },
  { at: 1380, waves: 3, mix: [3, 4, 6, 7, 8] },
  { at: 2140, waves: 3, mix: [3, 5, 7, 8, 9] },
  { at: 2900, waves: 3, mix: [3, 5, 7, 9] },
  { at: STREET.width - STREET.view, waves: 2, mix: [3, 7, 9], boss: true },
];

/**
 * How common the gang is. The delivered build kept about three on screen and
 * sent roughly one new one for each one dropped. CLASSIC is that baseline;
 * DENSITY is the multiplier on both, so 2 means twice as many baddies.
 */
export const CLASSIC = { perWave: 3, onScreen: 3, trickleEvery: 9 };
export const DENSITY = 2;
/** Two players get half again on top, so a pair still has to work. */
export const COOP_EXTRA = 1.5;

export function gangSize(players) {
  const extra = players > 1 ? COOP_EXTRA : 1;
  return {
    perWave: Math.round(CLASSIC.perWave * DENSITY * extra),
    onScreen: Math.round(CLASSIC.onScreen * DENSITY * extra),
    trickleEvery: CLASSIC.trickleEvery / DENSITY,
  };
}

/** The playable four, stats from the delivered character cards (A best, C worst). */
export const FIGHTERS = [
  { id: 0, name: 'MIKE', suffix: '00', power: 1.12, speed: 0.94, jump: 0.92, guard: 1.0, color: '#ff8a3d' },
  { id: 1, name: 'INDI', suffix: '01', power: 1.0, speed: 1.14, jump: 1.12, guard: 0.86, color: '#ff4fa3' },
  { id: 2, name: 'LERONE', suffix: '02', power: 1.12, speed: 1.02, jump: 0.92, guard: 1.14, color: '#ff3b3b' },
  { id: 3, name: 'SHARK', suffix: '03', power: 1.14, speed: 1.0, jump: 0.92, guard: 1.0, color: '#4fb6ff' },
];

export const PLAYER = {
  life: 500,
  walkX: 168,
  walkY: 104,
  runX: 290,
  jumpV: 640,
  airControl: 0.7,
  meterMax: 100,
  specialCost: 50,
  /** Window after a hit lands in which the next press chains. */
  chainWindow: 0.34,
  /** Down in co-op: a partner standing close for this long brings you back. */
  reviveSec: 1.6,
  reviveLife: 160,
  /** Down in co-op with nobody to help: back on your own after this. */
  selfReviveSec: 9,
  respawnInvuln: 1.6,
  pickupLife: 150,
};

/**
 * Attacks. `a` is the animation stem (suffix added per fighter), `on` the
 * active window as a fraction of the animation, `reach` in pixels in front.
 * kb: 0 flinch, 1 stagger back, 2 knock down.
 */
export const MOVES = {
  jab: { a: 'attack_00', dmg: 20, on: [0.25, 0.6], reach: 70, kb: 0, stop: 0.05, meter: 4, sfx: 'punch' },
  cross: { a: 'attack_01', dmg: 24, on: [0.25, 0.6], reach: 74, kb: 0, stop: 0.06, meter: 4, sfx: 'punch' },
  hook: { a: 'attack_02', dmg: 42, on: [0.3, 0.7], reach: 82, kb: 2, stop: 0.11, meter: 7, sfx: 'punch', heavy: true },
  kick1: { a: 'attack_03', dmg: 24, on: [0.3, 0.65], reach: 86, kb: 0, stop: 0.06, meter: 4, sfx: 'punch' },
  kick2: { a: 'attack_04', dmg: 28, on: [0.3, 0.65], reach: 90, kb: 1, stop: 0.07, meter: 5, sfx: 'punch' },
  roundhouse: { a: 'attack_05', dmg: 48, on: [0.3, 0.7], reach: 96, kb: 2, stop: 0.12, meter: 8, sfx: 'punch', heavy: true },
  power: { a: 'attack_06', dmg: 56, on: [0.35, 0.75], reach: 118, kb: 2, stop: 0.13, meter: 6, sfx: 'sword', heavy: true, lunge: 90 },
  dash: { a: 'attack_07', dmg: 46, on: [0.15, 0.7], reach: 96, kb: 2, stop: 0.1, meter: 6, sfx: 'sword', heavy: true, lunge: 260 },
  spin: { a: 'attack_08', dmg: 36, on: [0.2, 0.75], reach: 100, kb: 1, stop: 0.08, meter: 5, sfx: 'sword', both: true },
  airPunch: { a: 'air_attack_1', dmg: 34, on: [0.1, 0.9], reach: 78, kb: 1, stop: 0.07, meter: 5, sfx: 'punch', air: true },
  airKick: { a: 'air_attack_2', dmg: 38, on: [0.1, 0.9], reach: 86, kb: 2, stop: 0.08, meter: 5, sfx: 'punch', air: true },
  dive: { a: 'air_attack_3', dmg: 52, on: [0.1, 1], reach: 96, kb: 2, stop: 0.12, meter: 6, sfx: 'sword', air: true, heavy: true },
  grabHit: { a: 'holding_and_striking_00', dmg: 20, on: [0.2, 0.7], reach: 60, kb: 0, stop: 0.07, meter: 5, sfx: 'punch' },
  special: { a: 'Special', dmg: 95, on: [0.15, 0.85], reach: 200, kb: 2, stop: 0.16, meter: 0, sfx: 'special', both: true, heavy: true, depth: 60 },
};

/** Punch, punch, punch / kick, kick, kick. Mixed presses keep the count. */
export const CHAINS = {
  punch: ['jab', 'cross', 'hook'],
  kick: ['kick1', 'kick2', 'roundhouse'],
};

/**
 * The gang, one entry per colour on the delivered enemy sheet. `tier` gates
 * which ones a zone may send; zones list the colours they mix in.
 */
export const GANG = {
  2: { name: 'Suit', life: 110, speed: 74, dmg: 22, windup: 0.42, reach: 64, aggro: 0.8, score: 100 },
  3: { name: 'Bruiser', life: 220, speed: 62, dmg: 38, windup: 0.55, reach: 74, aggro: 0.7, score: 250, heavy: true },
  4: { name: 'Curls', life: 90, speed: 104, dmg: 18, windup: 0.32, reach: 62, aggro: 1.1, score: 100 },
  5: { name: 'Boss Man', life: 150, speed: 66, dmg: 28, windup: 0.46, reach: 66, aggro: 0.8, score: 150 },
  6: { name: 'Kid', life: 95, speed: 112, dmg: 20, windup: 0.3, reach: 60, aggro: 1.2, score: 120 },
  7: { name: 'Vee', life: 125, speed: 96, dmg: 26, windup: 0.34, reach: 66, aggro: 1.0, score: 150 },
  8: { name: 'Specs', life: 105, speed: 118, dmg: 22, windup: 0.28, reach: 62, aggro: 1.25, score: 150 },
  9: { name: 'Fixer', life: 170, speed: 98, dmg: 30, windup: 0.36, reach: 70, aggro: 1.1, score: 300, jumpKick: true },
};

export const BOSS = {
  name: 'TUBARAO',
  life: 2600,
  coopLife: 3800,
  scale: 1.38,
  speed: 96,
  dmg: 44,
  score: 5000,
};

/** Score for a hit, a knockdown, a combo step. */
export const SCORE = { hit: 10, combo: 5, knock: 40, pickup: 50 };
