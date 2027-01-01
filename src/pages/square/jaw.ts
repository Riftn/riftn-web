/** The busker: a man with a beard, a woollen hat and a checked shirt. */
export const BODY = 23;
/** Where the lips of the busker meet, in metres off the ground: a little higher towards the corners. */
const LIPS = 1.6126, CURVE = 3.8;
const between = (from: number, to: number, x: number) => { const part = Math.min(1, Math.max(0, (x - from) / (to - from))); return part * part * (3 - 2 * part); };

/**
 * How much every corner of a body goes along when the mouth opens, up to 255.
 * spots: four numbers a corner, of which the first three say where it is.
 * index: the triangles. first: the number of the first corner. The lips touch,
 * so whether one is upper or lower is told by what it hangs on to.
 */
export function jaw(spots: Int16Array, stride: number, index: Uint32Array, first: number, count: number, tall: number) {
  const at = (i: number, axis: number) => spots[(first + i) * stride + axis] / 32767 * tall, sum = new Float32Array(count), many = new Uint16Array(count), much = new Uint8Array(count);
  for (let k = 0; k < index.length; k += 3) { const three = [index[k] - first, index[k + 1] - first, index[k + 2] - first], all = three.reduce((total, i) => total + at(i, 1), 0); for (const i of three) { sum[i] += all - at(i, 1); many[i] += 2; } }
  for (let i = 0; i < count; i++) {
    const x = Math.abs(at(i, 0)), y = at(i, 1), z = at(i, 2), under = LIPS + CURVE * Math.min(x, 0.03) ** 2 - y;
    if (z < 0.04 || y < 1.5 || under < -0.003 || Math.abs(under) < 0.003 && many[i] && sum[i] / many[i] > y) continue;
    much[i] = Math.round(255 * (1 - between(0.008, 0.029 + Math.max(0, under) * 0.9, x)) * between(1.53, 1.565, y) * between(0.04, 0.08, z));
  }
  return much;
}
