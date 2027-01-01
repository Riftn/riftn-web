/** Metres a second at a walk and at a run. */
export const WALK = 1.9, RUN = 4.6;
/** How long you keep going before the walk becomes a run, in seconds, and how long you may let go in between, to change keys say. */
export const HOLD = 2.4, GRACE = 0.2;
/** A stick pushed less far than this never leads to a run. */
const GENTLE = 0.7;

/** Everybody walks, until they have kept going for a while. Tells whether it is a run by now. */
export function stamina() {
  let kept = 0, loose = 0;
  return {
    step(push: number, dt: number) {
      if (push < 0.12) { loose += dt; if (loose > GRACE) kept = 0; return false; }
      loose = 0; kept = push < GENTLE ? 0 : kept + dt; return kept > HOLD;
    },
    rest() { kept = 0; loose = 0; },
  };
}

/** Where in the recorded moves the left foot comes down, and the right, as a share of one time round. Women first. */
const LANDS = { walk: [[0.31, 0.81], [0.29, 0.8]], run: [[0.4, 0.9], [0.89, 0.39]] } as const;
export type Gait = keyof typeof LANDS;
/** A foot that has just come down, and where. `last` is the one that closes up when somebody stops. */
export type Landed = { n: number; x: number; z: number; face: number; foot: number; run: boolean; last: boolean };
const round = (share: number) => share - Math.floor(share);

/** Which foot came down between two moments of a move: 1 for the left, -1 for the right, 0 for neither. */
export function landing(sex: 0 | 1, gait: Gait, from: number, to: number) {
  const [left, right] = LANDS[gait][sex], gone = to - from;
  return round(left - from) < gone ? 1 : round(right - from) < gone ? -1 : 0;
}
/** The same foot at the same height in the other move, so that nobody changes feet in the middle of a step. */
export const matched = (sex: 0 | 1, from: Gait, to: Gait, share: number) => round(share - LANDS[from][sex][0] + LANDS[to][sex][0]);

/** Walk or run? Whoever says so runs once they are quick enough, and of the others only how fast they go is known. */
export const gait = (speed: number, move: number, ran: boolean): Gait => (move === 2 ? speed > 2.3 : speed > (ran ? 2.7 : 3.3)) ? 'run' : 'walk';
/** How quickly the legs go for someone this fast. Just as quickly, or their feet would slide over the stones: only somebody who creeps takes shorter steps. */
export const cadence = (quick: number, gait: Gait) => Math.min(1.6, Math.max(gait === 'run' ? 0.8 : 0.6, quick));

const fract = (v: number) => v - Math.floor(v), smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const grain = (x: number, y: number) => { x = fract(x * 123.34); y = fract(y * 456.21); const more = x * (x + 45.32) + y * (y + 45.32); return fract((x + more) * (y + more)); };
const cloudy = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), a = grain(i, j), b = grain(i, j + 1);
  return (a + (grain(i + 1, j) - a) * u) * (1 - v) + (b + (grain(i + 1, j + 1) - b) * u) * v;
};
/** How much snow is under a foot, from bare stone at nought to deep enough for a print at one. The same sum as `lying` in season.ts does for the picture. */
export function snowy(x: number, z: number, out: number, corners: { x: number; z: number; s: number }[]) {
  const deep = 0.9 + 0.35 * smooth(0.55, 1, out) + 0.62 * (cloudy(x * 0.13 + 2, z * 0.13 + 2) - 0.5) + 0.42 * (cloudy(x * 0.55 + 7, z * 0.55 + 7) - 0.5), loose = 2.6 * (cloudy(x * 0.5 + 3, z * 0.5 + 3) - 0.5);
  let worn = (1 - smooth(0.9, 3.2, Math.abs(x) + 2.2 * (cloudy(x * 0.4, z * 0.4) - 0.5))) * (1 - smooth(8, 17, z));
  for (const corner of corners) worn = Math.max(worn, 1 - smooth(3.5, 6, Math.hypot(x - corner.x, z - corner.z) / corner.s + loose));
  return smooth(0.35, 0.75, deep - 0.55 * worn);
}
