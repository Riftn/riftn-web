/** Climbing a ladder that is not there: a recorded move, fitted to the bodies in the square, with the way up taken out. A round lasts three seconds. */
export const ROUND = { poses: 36, seconds: 3 };
/** Which joint each one hangs from, and the points they turn round, in millimetres. */
const FROM = [-1,0,1,2,3,4,3,6,7,8,9,9,9,0,13,14,15,3,17,18,19,20,20,20,0,24,25,26];
const PIVOTS = [0,980,-10,0,1043,-1,0,1168,-5,0,1289,-17,0,1454,-72,0,1522,-56,84,1402,-60,172,1380,-61,358,1209,-63,524,1063,31,526,1044,71,577,994,66,573,967,74,80,878,-34,89,498,-28,118,100,-63,151,2,69,-84,1402,-48,-172,1380,-61,-356,1206,-63,-524,1063,31,-526,1044,70,-577,994,66,-579,967,78,-82,904,-12,-91,498,-28,-119,99,-63,-152,2,68];
const TURNS = [
  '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',
].join('');

/** Pose by pose: how every joint is turned and where that leaves it, as the crowd's own poses have it. */
export function climbing(poses: Float32Array, tall: number, at: number) {
  const joints = FROM.length, wide = joints * 4 + 3, told = new Int16Array(Uint8Array.from(atob(TURNS), one => one.charCodeAt(0)).buffer);
  for (let i = 0; i < ROUND.poses; i++) for (let j = 0; j < joints; j++) {
    const read = i * wide + j * 4, o = ((at + i) * joints + j) * 8, up = ((at + i) * joints + FROM[j]) * 8, [x, y, z, w] = [0, 1, 2, 3].map(k => told[read + k] / 32760);
    /** Where a joint puts its own point, or one of its children's. */
    const turned = (a: number, b: number, c: number, d: number, k: number) => { const [px, py, pz] = [0, 1, 2].map(n => PIVOTS[k * 3 + n] / 1000), tx = 2 * (b * pz - c * py), ty = 2 * (c * px - a * pz), tz = 2 * (a * py - b * px); return [px + d * tx + b * tz - c * ty, py + d * ty + c * tx - a * tz, pz + d * tz + a * ty - b * tx]; };
    const mine = turned(x, y, z, w, j), hung = j ? turned(poses[up], poses[up + 1], poses[up + 2], poses[up + 3], j).map((v, k) => v + poses[up + 4 + k] * tall) : [0, 1, 2].map(k => told[i * wide + joints * 4 + k] / 10000);
    [x, y, z, w].forEach((v, k) => { poses[o + k] = v; }); mine.forEach((v, k) => { poses[o + 4 + k] = (hung[k] - v) / tall; });
  }
}
