import { RUN, WALK } from './gait';
import { RIDING, TOP } from './ride';
import type { Pose } from './wire';

/**
 * Walks somebody along the places they are said to have been. Those come in
 * about five times a second, but never quite: over a phone line two may come at
 * once and then none for half a second. So nobody hurries to the last place
 * heard of and waits there. They keep a moment behind, go at the speed the
 * person really goes, and only lean a little on how much way is left.
 */
type Point = [x: number, z: number, face: number, move: number];
export type Trail = {
  /** Still to be walked, the next one first. */
  ahead: Point[];
  /** Metres a second: how fast they really go, and how fast they go here. */
  pace: number; speed: number;
  /** The last few times something was heard, and how far that took them. */
  heard: [at: number, far: number][];
  /** Only roughly where they are is known, so nothing better is to be had from it than a straight way there. */
  rough: boolean;
  /** Which way they were last seen going, and how much further they may go on a guess when news is late. */
  on: [x: number, z: number]; guess: number;
  /** When they were last heard of. */
  told: number;
  /** Where they are along the way, before the corners are rounded off. */
  x: number; z: number;
  /** Faster than this they don't go, however far behind they are. */
  dash: number;
};
/** What everybody's news has in common: the longest it kept anybody waiting lately. */
export type Line = { wait: number };

/** How often a place is sent, and the most that anybody stays behind, in seconds. */
const BEAT = 0.25, LATEST = 0.8;
/** How far anybody goes on a guess, in metres. */
const GUESS = 0.7;
/** The most for somebody on foot, and on a scooter. */
const DASH = 7, RUSH = TOP * 1.6;

export const trail = (x: number, z: number): Trail => ({ ahead: [], pace: WALK, speed: 0, heard: [], rough: false, on: [0, 0], guess: 0, told: -9, x, z, dash: DASH });
export const halt = (way: Trail, x: number, z: number) => { Object.assign(way, { x, z, speed: 0, guess: 0 }); way.ahead.length = way.heard.length = 0; };

/** How much way is left. */
export const remaining = ({ ahead, x, z }: Trail) => { let sum = 0; for (const [toX, toZ] of ahead) { sum += Math.hypot(toX - x, toZ - z); x = toX; z = toZ; } return sum; };

/** Somebody was heard of: where they are and how they move. */
export function heard(way: Trail, line: Line, [x, z, face, move]: Pose, now: number) {
  if (way.rough) { way.ahead.length = way.heard.length = 0; way.rough = false; }
  const rides = move === RIDING; way.dash = rides ? RUSH : DASH;
  const { ahead } = way, last = ahead[ahead.length - 1], far = last ? Math.hypot(x - last[0], z - last[1]) : Math.hypot(x - way.x, z - way.z), before = way.heard[way.heard.length - 1];
  // Gone a little too far on a guess? Then the next place along the way will do.
  const guessed = way.guess > 0 && way.guess < (rides ? GUESS * 2 : GUESS) && !ahead.length; way.told = now;
  way.guess = move && far > 0.05 ? rides ? GUESS * 2 : GUESS : 0;
  if (move && guessed && (x - way.x) * way.on[0] + (z - way.z) * way.on[1] < 0) { way.guess = GUESS / 2; way.heard.push([now, far]); return; }
  if (last && far < 0.005) { last[2] = face; last[3] = move; } else way.ahead.push([x, z, face, move]);
  if (!move) { way.heard.length = 0; return; }
  const gap = before ? now - before[0] : 0; if (gap > 1.2) way.heard.length = 0; else if (before) line.wait = Math.max(line.wait, Math.min(LATEST, gap));
  way.heard.push([now, far]); if (way.heard.length > 9) way.heard.shift();
  // Most people go as fast as they can. A stick pushed half way goes slower, which shows after a few places.
  const most = move === 2 ? RUN : WALK, span = now - way.heard[0][0];
  // A scooter goes at any speed, and gets there gradually.
  if (rides) { const quick = span > 0.3 ? way.heard.slice(-4).reduce((sum, [, one], i) => i ? sum + one : 0, 0) / Math.max(0.15, now - way.heard[Math.max(0, way.heard.length - 4)][0]) : way.pace; way.pace += (Math.min(TOP, Math.max(0.6, quick)) - way.pace) * 0.5; return; }
  const seen = span > 0.7 ? way.heard.reduce((sum, [, one], i) => i ? sum + one : 0, 0) / span : most;
  way.pace += (Math.min(most, Math.max(most / 2, seen)) - way.pace) * 0.35;
}

/** Somewhere to go by the straight way, in about this many seconds. */
export function sent(way: Trail, x: number, z: number, face: number, slowest: number, fastest: number, seconds: number) {
  way.ahead = [[x, z, face, 0]]; way.heard.length = 0; way.rough = true; way.guess = 0;
  way.dash = Math.max(DASH, fastest); way.pace = Math.min(fastest, Math.max(slowest, Math.hypot(x - way.x, z - way.z) / seconds));
}

/** One step along the way. Tells which way they look and how they go on this stretch, or nothing once they are there. */
export function follow(way: Trail, line: Line, dt: number): Point | null {
  const { ahead } = way; line.wait += (BEAT - line.wait) * (1 - Math.exp(-dt / 6));
  if (!ahead.length) {
    // Nothing new yet, but they were walking, so most likely they still are.
    if (way.guess <= 0) { way.speed = 0; return null; }
    way.speed *= Math.exp(-2 * dt); const go = Math.min(way.guess, way.speed * dt); way.guess -= go; if (way.guess < 0.01 || way.speed < 0.3) way.guess = way.speed = 0;
    way.x += way.on[0] * go; way.z += way.on[1] * go; return [way.x, way.z, Math.atan2(way.on[0], way.on[1]), way.speed > 2.3 ? 2 : 1];
  }
  const far = remaining(way), ends = !ahead[ahead.length - 1][3], behind = line.wait * 1.1 + 0.1, late = far / way.pace;
  // A little quicker with a lot of way left and a little slower with hardly any, so that it lasts until more comes.
  const lean = way.rough || ends && late < behind ? 1 : late > behind + 1 ? late / behind : Math.min(1.35, Math.max(0.55, 1 + 0.7 * (late - behind)));
  const want = Math.min(way.dash, way.pace * lean); way.speed += (want - way.speed) * (1 - Math.exp(-7 * dt));
  // Nobody stops dead.
  if (!way.guess) way.speed = Math.min(way.speed, far / 0.13 + 0.05);
  let go = Math.min(far, way.speed * dt);
  let point = ahead[0];
  while (ahead.length) {
    point = ahead[0]; const dx = point[0] - way.x, dz = point[1] - way.z, away = Math.hypot(dx, dz);
    if (away > go + 1e-6) { way.on = [dx / away, dz / away]; way.x += dx / away * go; way.z += dz / away * go; break; }
    way.x = point[0]; way.z = point[1]; go -= away; ahead.shift();
  }
  return point;
}
