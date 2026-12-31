/**
 * Animation timing over the delivered atlas. Shared by the simulation (which
 * needs to know when a punch is out) and the renderer (which needs the frame).
 */

let ANIMS = null;
/** Every animation name per role, in atlas order, so a snapshot can send a number. */
const IDS = {};
const NAMES = {};

export function setAnims(anims) {
  ANIMS = anims;
  for (const role of Object.keys(anims)) {
    NAMES[role] = Object.keys(anims[role]);
    IDS[role] = Object.fromEntries(NAMES[role].map((n, i) => [n, i]));
  }
}

export function anim(role, name) {
  return ANIMS?.[role]?.[name] || null;
}

export function animId(role, name) {
  return IDS[role]?.[name] ?? -1;
}

export function animName(role, id) {
  return NAMES[role]?.[id] ?? null;
}

/** Seconds one pass of the animation takes. A still (fps 0) counts as one frame held. */
export function animLen(role, name) {
  const a = anim(role, name);
  if (!a) return 0.3;
  if (!a.fps) return 0.3;
  let units = 0;
  for (const f of a.f) units += f[7];
  return units / a.fps;
}

/** Frame index at time t (seconds since the animation started). */
export function frameAt(role, name, t) {
  const a = anim(role, name);
  if (!a || !a.f.length) return 0;
  if (!a.fps || a.f.length === 1) return 0;
  let units = 0;
  for (const f of a.f) units += f[7];
  let u = t * a.fps;
  if (a.loop) u %= units;
  else if (u >= units) return a.f.length - 1;
  for (let i = 0; i < a.f.length; i++) {
    u -= a.f[i][7];
    if (u < 0) return i;
  }
  return a.f.length - 1;
}

export function hasAnim(role, name) {
  return Boolean(anim(role, name));
}
