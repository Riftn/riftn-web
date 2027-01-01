import * as T from 'three';

/** Somebody who sings with their whole body: a recorded move, fitted to the men in the square and calmed down for a man with a guitar at a microphone. */
export const SONG = { poses: 140, seconds: 14 };
/** The joints that were kept, which one each of all the joints hangs from, and the points they turn round, in millimetres. */
const KEPT = [0,1,2,3,4,5,13,14,24,25], FROM = [-1,0,1,2,3,4,3,6,7,8,9,9,9,0,13,14,15,3,17,18,19,20,20,20,0,24,25,26];
const PIVOTS = [0,960,-5,0,1015,-2,0,1169,-9,0,1322,-20,0,1521,-12,0,1587,8,71,1460,-23,210,1428,-25,414,1228,-20,588,1046,81,589,1027,119,646,976,111,642,957,127,84,876,-4,115,497,15,117,102,-15,151,3,119,-85,1452,-33,-210,1428,-25,-406,1220,-21,-588,1046,81,-589,1027,119,-646,977,111,-643,954,118,-90,890,-8,-105,497,18,-117,101,-15,-153,2,119];
/** Where his feet stand and which way they point. The toes follow the foot, and the shoulders the chest. */
const FEET: Record<number, number> = { 15: 0.2, 26: -0.26 };
const TURNS = [
  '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',
  'ByJ/fvuq78n9035I+cTv+fy5ftj/siUEAA==',
].join('');

/** Pose by pose, how every joint is turned and where that leaves it. The arms hang from the chest as they do at rest. */
export function singing() {
  const wide = KEPT.length * 4 + 3, told = new Int16Array(Uint8Array.from(atob(TURNS), one => one.charCodeAt(0)).buffer), pivot = FROM.map((_, j) => new T.Vector3().fromArray(PIVOTS, j * 3).divideScalar(1000));
  return Array.from({ length: SONG.poses }, (_, i) => {
    const turns: T.Quaternion[] = [], moves: T.Vector3[] = [];
    FROM.forEach((from, j) => {
      const kept = KEPT.indexOf(j), read = i * wide + kept * 4;
      turns[j] = kept >= 0 ? new T.Quaternion(told[read], told[read + 1], told[read + 2], told[read + 3]).normalize() : j in FEET ? new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), FEET[j]) : turns[from].clone();
      const hung = j ? pivot[j].clone().applyQuaternion(turns[from]).add(moves[from]) : new T.Vector3().fromArray(told, i * wide + KEPT.length * 4).divideScalar(10000);
      moves[j] = hung.sub(pivot[j].clone().applyQuaternion(turns[j]));
    });
    return { turns, moves };
  });
}
