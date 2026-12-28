import { DEG } from './mathx.js';

/**
 * Weapon data. One gun per job: Thistle for any range, Rattle for the run, Old
 * Door for a doorway, Whisper (a crossbow) for what must not hear you, Nail for
 * the last second. `loud` is how many metres away a machine hears the shot.
 *
 * Recoil is split in two: a fixed climb per weapon that a player can learn, and
 * a random cone that grows while you hold the trigger and closes when you aim.
 */

/** Values most guns share; each gun states only what makes it different. */
const BASE = {
  burstCount: 1,
  burstRpm: 600,
  burstDelay: 0.1,
  pellets: 1,
  penetration: 0.5,
  dropoff: 0.5,
  maxRange: 300,
  dragK: 0.1,
  tracerEvery: 1,
  spreadDecay: 4,
  adsFov: 0.76,
  viewFov: 0.88,
  inspectTime: 3,
  drawTime: 0.42,
  holsterTime: 0.2,
  adsCant: [0, 0, 0.004],
  swayScale: 1,
  bobScale: 1,
  zoom: 0,
  loud: 70,
};

export const WEAPON_DEFS = {
  rifle: {
    ...BASE,
    id: 'rifle',
    label: 'Thistle',
    kind: 'Rifle',
    class: 'carbine',
    color: 0xffc27a,
    rpm: 640,
    modes: ['auto'],
    magSize: 32,
    reserve: 224,
    muzzleVelocity: 620,
    damage: 27,
    spreadHip: 0.9,
    spreadAds: 0.16,
    spreadPerShot: 0.15,
    spreadMax: 2,
    recoil: {
      pitch: 0.0072, yaw: 0.0018, kickBack: 0.02, kickUp: 0.007, roll: 0.026, punch: 0.34, freq: 9, damping: 0.42,
      patternLength: 32, patternSeed: 0x4d34a1, climbShape: [1.45, 1.3, 1.15, 1.05, 1], drift: 0.5,
    },
    adsTime: 0.2,
    reloadTac: 1.75,
    reloadEmpty: 2.2,
    hipPos: [0.128, -0.176, -0.3],
    hipRot: [-0.045, 0.085, -0.1],
    eyeRelief: 0.15,
    sprintPos: [0.09, -0.25, -0.275],
    sprintRot: [-0.36, 0.62, 0.22],
    lowReadyPos: [0.112, -0.27, -0.289],
    lowReadyRot: [-0.46, 0.125, -0.09],
    magLen: 0.142,
  },

  smg: {
    ...BASE,
    id: 'smg',
    label: 'Rattle',
    kind: 'SMG',
    class: 'smg',
    color: 0xffb060,
    rpm: 980,
    modes: ['auto'],
    magSize: 40,
    reserve: 280,
    muzzleVelocity: 480,
    damage: 18,
    dropoff: 0.38,
    maxRange: 200,
    spreadHip: 1.15,
    spreadAds: 0.42,
    spreadPerShot: 0.1,
    spreadMax: 2.4,
    spreadDecay: 5,
    recoil: {
      pitch: 0.0047, yaw: 0.0024, kickBack: 0.013, kickUp: 0.0048, roll: 0.024, punch: 0.22, freq: 11, damping: 0.4,
      patternLength: 40, patternSeed: 0x9ac31f, climbShape: [1.3, 1.18, 1.08, 1], drift: 0.8,
    },
    adsTime: 0.15,
    adsFov: 0.82,
    viewFov: 0.9,
    reloadTac: 1.45,
    reloadEmpty: 1.9,
    drawTime: 0.34,
    holsterTime: 0.16,
    hipPos: [0.12, -0.16, -0.29],
    hipRot: [-0.045, 0.078, -0.1],
    eyeRelief: 0.15,
    sprintPos: [0.088, -0.235, -0.262],
    sprintRot: [-0.34, 0.6, 0.2],
    lowReadyPos: [0.108, -0.252, -0.276],
    lowReadyRot: [-0.44, 0.125, -0.085],
    swayScale: 0.92,
    bobScale: 0.95,
    magLen: 0.165,
  },

  shotgun: {
    ...BASE,
    id: 'shotgun',
    label: 'Old Door',
    kind: 'Shotgun',
    class: 'shotgun',
    color: 0xffa24a,
    rpm: 82,
    modes: ['auto'],
    pellets: 9,
    magSize: 7,
    reserve: 49,
    muzzleVelocity: 380,
    damage: 14,
    penetration: 0.1,
    dropoff: 0.16,
    maxRange: 70,
    spreadHip: 2.9,
    spreadAds: 2,
    spreadPerShot: 0.3,
    spreadMax: 4.4,
    recoil: {
      pitch: 0.034, yaw: 0.005, kickBack: 0.062, kickUp: 0.03, roll: 0.06, punch: 0.95, freq: 6.2, damping: 0.46,
      patternLength: 7, patternSeed: 0x51c7e2, climbShape: [1], drift: 0.5,
    },
    adsTime: 0.2,
    adsFov: 0.86,
    reloadTac: 2,
    reloadEmpty: 2.5,
    hipPos: [0.132, -0.182, -0.3],
    hipRot: [-0.045, 0.085, -0.1],
    eyeRelief: 0.16,
    sprintPos: [0.09, -0.26, -0.275],
    sprintRot: [-0.36, 0.62, 0.22],
    lowReadyPos: [0.112, -0.28, -0.289],
    lowReadyRot: [-0.46, 0.125, -0.09],
    pump: true,
    magLen: 0.085,
  },

  rail: {
    ...BASE,
    id: 'rail',
    label: 'Whisper',
    kind: 'Crossbow',
    class: 'sniper',
    color: 0xd8cba8,
    rpm: 50,
    modes: ['semi'],
    magSize: 5,
    reserve: 35,
    muzzleVelocity: 240,
    damage: 92,
    penetration: 1.4,
    dropoff: 1,
    maxRange: 420,
    dragK: 0,
    spreadHip: 0.7,
    spreadAds: 0.0,
    spreadPerShot: 0.4,
    spreadMax: 2.4,
    recoil: {
      pitch: 0.03, yaw: 0.003, kickBack: 0.055, kickUp: 0.022, roll: 0.04, punch: 0.8, freq: 5.6, damping: 0.5,
      patternLength: 5, patternSeed: 0x73aa01, climbShape: [1], drift: 0.3,
    },
    adsTime: 0.27,
    adsFov: 0.36,
    viewFov: 0.8,
    reloadTac: 2.1,
    reloadEmpty: 2.6,
    drawTime: 0.55,
    hipPos: [0.132, -0.182, -0.3],
    hipRot: [-0.045, 0.085, -0.1],
    eyeRelief: 0.085,
    sprintPos: [0.09, -0.26, -0.275],
    sprintRot: [-0.36, 0.62, 0.22],
    lowReadyPos: [0.112, -0.28, -0.289],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 1.1,
    arrow: true,
    loud: 8,
    flash: 0,
    magLen: 0.1,
  },

  pistol: {
    ...BASE,
    id: 'pistol',
    label: 'Nail',
    kind: 'Sidearm',
    suppressed: true,
    loud: 16,
    flash: 0.3,
    class: 'pistol',
    color: 0xffd9a0,
    rpm: 420,
    modes: ['semi'],
    magSize: 14,
    reserve: 98,
    muzzleVelocity: 480,
    damage: 34,
    dropoff: 0.42,
    maxRange: 180,
    spreadHip: 0.8,
    spreadAds: 0.22,
    spreadPerShot: 0.35,
    spreadMax: 2.4,
    spreadDecay: 6,
    recoil: {
      pitch: 0.012, yaw: 0.003, kickBack: 0.016, kickUp: 0.012, roll: 0.018, punch: 0.34, freq: 9, damping: 0.45,
      patternLength: 14, patternSeed: 0x1f77bc, climbShape: [1], drift: 1.1,
    },
    adsTime: 0.13,
    adsFov: 0.86,
    viewFov: 0.92,
    reloadTac: 1.2,
    reloadEmpty: 1.6,
    drawTime: 0.28,
    holsterTime: 0.14,
    hipPos: [0.12, -0.142, -0.36],
    hipRot: [-0.03, 0.07, -0.08],
    eyeRelief: 0.36,
    sprintPos: [0.09, -0.24, -0.28],
    sprintRot: [-0.4, 0.5, 0.14],
    lowReadyPos: [0.1, -0.26, -0.32],
    lowReadyRot: [-0.44, 0.105, -0.07],
    swayScale: 1.1,
    bobScale: 1.1,
    magLen: 0.096,
  },
};

/** Key 1 to 5, and the order the wheel turns through. */
export const WEAPON_SLOTS = ['rifle', 'smg', 'shotgun', 'rail', 'pistol'];

/**
 * Generate the deterministic recoil pattern for a weapon.
 *
 * The shape is what a player learns: a strong vertical climb for the first few
 * shots, then the vertical settles while the muzzle starts to wander sideways
 * in a smooth, repeatable S. Everything comes from one fixed seed so the same
 * weapon always kicks the same way — including in capture mode.
 *
 * @returns {Float32Array} pairs of [pitch, yaw] in radians, length n*2.
 */
export function buildRecoilPattern(def, Rng) {
  const r = def.recoil;
  const n = r.patternLength;
  const rng = new Rng(r.patternSeed);
  const out = new Float32Array(n * 2);
  // Two out-of-phase wanders make the horizontal read as a learnable snake
  // rather than as noise.
  const phase = rng.float() * Math.PI * 2;
  const phase2 = rng.float() * Math.PI * 2;
  const bias = rng.signed() * 0.35;
  for (let i = 0; i < n; i++) {
    const shot = i;
    const climb = r.climbShape[Math.min(shot, r.climbShape.length - 1)];
    // Vertical: strong early, tapering, with a per-shot signature bump.
    const sig = 0.88 + rng.float() * 0.24;
    out[i * 2] = r.pitch * climb * sig;
    // Horizontal: a smooth snake plus a fixed per-shot signature.
    const t = i / Math.max(1, n - 1);
    const snake =
      Math.sin(phase + t * Math.PI * 2.6) * 0.75 + Math.sin(phase2 + t * Math.PI * 5.1) * 0.35;
    out[i * 2 + 1] = r.yaw * (snake * r.drift * 3.2 + bias + rng.signed() * 0.25);
  }
  return out;
}

export const SPREAD_MODS = {
  crouch: 0.78,
  prone: 0.6,
  still: 0.82,
  walking: 1.15,
  sprinting: 2.2,
  airborne: 2.0,
  hipfire: 1,
};

export const DEG2RAD = DEG;
