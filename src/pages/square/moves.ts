/** How many poses go under each other. A phone may not take a picture taller than 4096, so the rest of them go beside the first ones. */
const DEEP = 2048;
/** How wide and how high the picture with all the moves is. */
export const sheet = (joints: number, lines: number) => ({ wide: joints * 2 * Math.ceil(lines / DEEP), high: Math.min(lines, DEEP) });

/** Lays the poses out in that picture. */
export function fill<A extends Float32Array | Uint16Array>(from: A, into: A, joints: number, lines: number) {
  const one = joints * 8, { wide } = sheet(joints, lines);
  for (let line = 0; line < lines; line++) into.set(from.subarray(line * one, (line + 1) * one), (line % DEEP) * wide * 4 + Math.floor(line / DEEP) * one);
  return into;
}

/** For a shader: how joint `x / 2` is turned in a pose, and with `x + 1` where it is. */
export const told = (joints: number) => `
  uniform sampler2D moves;
  vec4 told(int x, float line) { int row = int(line); return texelFetch(moves, ivec2(x + row / ${DEEP} * ${joints * 2}, row % ${DEEP}), 0); }`;
export const JOINTS = 28;
