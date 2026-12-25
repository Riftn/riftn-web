import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, block, ease, lit, matte } from './kit';
import { crest } from './mark';
import recorded from './moves.json';
import { CHEST, frame, HEAD, HIPS, joints, NECK, places, Pose, reach, set, sides, spin, SPINE } from './skeleton';
import { made, type Made } from './routines';
import { extras, garment, type Jumper } from './jumpers';

type Look = { coat: string; trim: string; shoe: string; glow: string; jumper?: Jumper };
type Recorded = keyof typeof recorded;
export type Move = Recorded | Made;
export const dances: Move[] = ['samba', 'patch', 'twist', 'macarena', 'charleston', 'spin', 'dive', 'pogo', 'floss', 'robot', 'wave', 'pump', 'shuffle', 'disco'];
/** Small things people do between two lines of code. */
export const breaks: Move[] = ['stretch', 'think', 'nod', 'tap'];

const clips = new Map<Recorded, { frames: number; numbers: Int16Array }>();
function clip(name: Recorded) {
  let found = clips.get(name);
  if (!found) {
    const bytes = Uint8Array.from(atob(recorded[name].data), letter => letter.charCodeAt(0));
    clips.set(name, found = { frames: recorded[name].frames, numbers: new Int16Array(bytes.buffer) });
  }
  return found;
}
const next = new T.Quaternion();
/** Reads a recording made at 20 frames a second, smoothly at any moment. */
function play(pose: Pose, name: Recorded, time: number) {
  const { frames, numbers } = clip(name), spot = (time * 20) % frames, first = Math.floor(spot), blend = spot - first;
  const a = first * (joints * 3 + 3), b = ((first + 1) % frames) * (joints * 3 + 3), unit = (i: number) => numbers[i] / 32767;
  const turn = (into: T.Quaternion, i: number) => { const x = unit(i), y = unit(i + 1), z = unit(i + 2); return into.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))); };
  pose.hips.set(T.MathUtils.lerp(unit(a), unit(b), blend), T.MathUtils.lerp(unit(a + 1), unit(b + 1), blend), T.MathUtils.lerp(unit(a + 2), unit(b + 2), blend));
  pose.turns.forEach((into, i) => turn(into, a + 3 + i * 3).slerp(turn(next, b + 3 + i * 3), blend));
}

/** Hands flat over the keys: fingers forward, palms down. */
const flat = sides.map(({ sign }) => {
  // At rest the hand hangs down with its palm turned in.
  const up = at(sign * 0.16, 0.12, -1).normalize(), across = at(0, sign, 0).addScaledVector(up, -sign * up.y).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across, up, across.clone().cross(up)));
});
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** The rhythm of someone's fingers: bursts of typing with short pauses to read, and how many keys each hand has struck. */
function rhythm(time: number, seed: number) {
  const pace = 5.2 + hash(seed) * 1.4;
  return { flow: T.MathUtils.smoothstep(Math.sin(time * 0.9 + seed * 5) + Math.sin(time * 0.37 + seed), -0.9, -0.5), counts: [0, 1].map(i => time * pace + i * 0.5 + seed * 7) };
}

/** At the desk: planted feet, hands on the keys, and a body that can't quite sit still. */
function work(pose: Pose, time: number, { seed, typing, groove, turn }: { seed: number; typing: boolean; groove: number; turn: number }) {
  const beat = time * 1.8 * Math.PI + seed, sway = Math.sin(beat / 2) * groove, nod = Math.cos(beat) * groove;
  pose.hips.set(sway * 0.034, -0.03 - (1 + nod) * 0.012, 0.01);
  set(pose, HIPS, 0.05, sway * -0.06, sway * 0.07);
  set(pose, SPINE, 0.07 + nod * 0.025, sway * 0.05, sway * -0.09);
  set(pose, CHEST, 0.08 + nod * 0.03, sway * 0.13, sway * -0.05);
  set(pose, NECK, 0.07 + nod * 0.05, turn * 0.4, sway * 0.05);
  // Eyes on the screen, with a glance at the keys now and then.
  const glance = T.MathUtils.smoothstep(Math.sin(time * 0.7 + seed * 2), 0.55, 0.9);
  set(pose, HEAD, 0.04 + glance * 0.22 + nod * 0.08, turn * 0.6 * (1 - glance), sway * 0.09);
  const { flow: typed, counts } = rhythm(time, seed), flow = typing ? typed : 0;
  sides.forEach(({ sign, clav, upper, lower, hand, thigh, shin, foot }, i) => {
    const tap = i ? Math.max(0, nod) * 0.2 : 0;
    set(pose, clav, 0, 0, sign * 0.05 * Math.max(0, sign * sway));
    reach(pose, thigh, shin, foot, at(sign * 0.13, 0.08 + tap * 0.12, i ? 0.07 : -0.03), at(sign * 0.25, 0, 1), new T.Quaternion().setFromEuler(spin.set(tap, sign * 0.2, 0)));
    const count = counts[i], stroke = Math.floor(count), press = Math.sin(Math.PI * Math.min(1, (count - stroke) * 1.5)) * flow;
    const finger = Math.floor(hash(stroke + i * 31) * 5), settle = T.MathUtils.smoothstep(count - stroke, 0, 0.6);
    const drift = (T.MathUtils.lerp(hash(stroke - 1 + i * 57), hash(stroke + i * 57), settle) - 0.5) * flow, row = (T.MathUtils.lerp(hash(stroke - 1 + i * 91), hash(stroke + i * 91), settle) - 0.5) * flow;
    reach(pose, upper, lower, hand, at(sign * 0.125 + drift * 0.07, 0.99 - press * 0.007 + (1 - flow) * 0.004, 0.255 + row * 0.045), at(sign * 0.9, -0.7, -0.35), flat[i]);
    for (let k = 0; k < 5; k++) pose.fingers[i * 5 + k] = (k ? 0.36 : 0.2) + (k === finger ? press * 0.42 : 0) + Math.sin(time * 3 + k + i) * 0.03;
  });
}

/** On their feet with nothing to do: a slow sway, arms loose, a look around now and then. */
function stand(pose: Pose, time: number, seed: number) {
  const sway = Math.sin(time * 1.1 + seed), breath = Math.sin(time * 1.9 + seed) * 0.02, glance = Math.sin(time * 0.43 + seed * 3) * Math.sin(time * 0.19 + seed);
  pose.hips.set(sway * 0.02, -0.012, 0);
  set(pose, HIPS, 0, 0, sway * 0.03); set(pose, SPINE, 0.02, 0, sway * -0.04); set(pose, CHEST, 0.01 + breath, glance * 0.12, 0);
  set(pose, NECK, 0, glance * 0.25, 0); set(pose, HEAD, 0.03, glance * 0.4, sway * 0.03);
  sides.forEach(({ sign, clav, upper, lower, hand, thigh, shin, foot }, i) => {
    set(pose, clav, 0, 0, 0); set(pose, upper, 0.06 + breath, 0, sign * (0.13 + breath)); set(pose, lower, -0.3 - sway * sign * 0.05, 0, 0); set(pose, hand, 0, 0, 0);
    reach(pose, thigh, shin, foot, at(sign * 0.12, 0.08, i ? 0.04 : -0.02), at(sign * 0.2, 0, 1), new T.Quaternion().setFromEuler(spin.set(0, sign * 0.22, 0)));
    for (let k = 0; k < 5; k++) pose.fingers[i * 5 + k] = 0.4 + Math.sin(time + k) * 0.04;
  });
}

/** Beside themselves: knees bent, head shaking, and both arms up in the air or clutching the head. */
function panic(pose: Pose, time: number, seed: number) {
  const shake = Math.sin(time * 9 + seed), hop = Math.abs(Math.sin(time * 5.5 + seed)), clutch = T.MathUtils.smoothstep(Math.sin(time * 1.3 + seed * 3), 0.1, 0.5);
  pose.hips.set(shake * 0.02, -0.05 + hop * 0.035, 0);
  set(pose, HIPS, 0.04, shake * 0.06, 0); set(pose, SPINE, 0.08, shake * 0.05, shake * 0.03); set(pose, CHEST, 0.06 + clutch * 0.1, shake * -0.1, 0);
  set(pose, NECK, clutch * 0.12, shake * 0.16, 0); set(pose, HEAD, clutch * 0.16 - 0.06, shake * 0.24, Math.sin(time * 6 + seed) * 0.08);
  sides.forEach(({ sign, clav, upper, lower, hand, thigh, shin, foot }, i) => {
    const flap = Math.sin(time * 11 + seed + i * 2.2);
    set(pose, clav, 0, 0, sign * 0.12);
    reach(pose, thigh, shin, foot, at(sign * 0.16, 0.08, i ? 0.06 : -0.03), at(sign * 0.3, 0, 1), new T.Quaternion().setFromEuler(spin.set(0, sign * 0.26, 0)));
    const up = at(sign * (0.42 + flap * 0.08), 1.84 + flap * 0.07, 0.16), hold = at(sign * 0.19, 1.62, 0.05);
    reach(pose, upper, lower, hand, up.lerp(hold, clutch), at(sign, -0.35, 0.15));
    for (let k = 0; k < 5; k++) pose.fingers[i * 5 + k] = 0.12 + clutch * 0.3;
  });
}

/** A figure with a full skeleton, fingers included. It types, grooves, dances, walks and waves. */
export function person({ coat, trim, shoe, glow, jumper }: Look, seed = 0) {
  const root = new T.Group();
  const bones = frame.map(([name, , x, y, z]) => { const bone = new T.Bone(); bone.name = name; bone.position.set(x, y, z); return bone; });
  bones.forEach((bone, i) => (i ? bones[frame[i][1]] : root).add(bone));
  const knuckles = sides.map(({ sign, hand }) => Array.from({ length: 5 }, (_, k) => {
    const base = new T.Bone(), tip = new T.Bone();
    if (k) base.position.set(-sign * 0.004, -0.088, 0.036 - (k - 1) * 0.024);
    else { base.position.set(-sign * 0.012, -0.03, 0.042); base.rotation.x = -0.7; }
    tip.position.y = k ? -0.036 : -0.032;
    bones[hand].add(base); base.add(tip); bones.push(base, tip);
    return { base, tip };
  }));
  root.updateMatrixWorld(true);

  const cloth = matte(coat, 0.62, 0.05), dark = matte(trim, 0.55, 0.3), sole = matte(shoe, 0.5), light = lit(glow, 2);
  // Satin, not a mirror: light slides over it softly instead of drawing the room's shapes on it.
  const head = new T.MeshPhysicalMaterial({ color: '#1b1e25', roughness: 0.46, clearcoat: 0.45, clearcoatRoughness: 0.42 });
  const shell = new T.MeshPhysicalMaterial({ color: '#16181d', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.06 });
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  /** Fixes a shape to one joint. Every joint of one material is drawn in a single call. */
  const wear = (bone: T.Bone, shape: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const flat = shape.index ? shape.toNonIndexed() : shape, count = flat.attributes.position.count;
    flat.applyMatrix4(new T.Matrix4().compose(at(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), at(1, 1, 1))).applyMatrix4(bone.matrixWorld);
    flat.setAttribute('skinIndex', new T.Uint16BufferAttribute(Array.from({ length: count * 4 }, (_, i) => i % 4 ? 0 : bones.indexOf(bone)), 4));
    flat.setAttribute('skinWeight', new T.Float32BufferAttribute(Array.from({ length: count * 4 }, (_, i) => i % 4 ? 0 : 1), 4));
    parts.set(material, [...parts.get(material) ?? [], flat]);
  };
  const turned = (profile: [number, number][], depth: number) => new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 28).scale(1, 1, depth);
  wear(bones[HIPS], turned([[0, -0.1], [0.12, -0.1], [0.172, -0.06], [0.18, 0], [0.168, 0.05], [0.13, 0.07], [0, 0.07]], 0.72), jumper ? dark : cloth);
  // A ribbed waist lets the body bend.
  for (let i = 0; i < 4; i++) wear(bones[SPINE], new T.TorusGeometry(0.128 + i * 0.005, 0.021, 10, 28).rotateX(Math.PI / 2).scale(1, 1, 0.72), dark, 0, -0.005 + i * 0.033, 0);
  wear(bones[CHEST], turned([[0, -0.07], [0.13, -0.07], [0.163, -0.045], [0.176, 0.02], [0.198, 0.14], [0.194, 0.22], [0.15, 0.285], [0.075, 0.315], [0, 0.32]], 0.7), cloth);
  if (!jumper) wear(bones[CHEST], block(0.026, 0.2, 0.012, 0.005), dark, 0, 0.06, 0.13, -0.06);
  // The Riftn mark on the left of the chest, where a uniform has it. Dark on a pale coat so it always shows.
  const { r, g, b } = new T.Color(coat);
  // With a jumper on it moves to the sleeve, clear of the knitting.
  if (jumper) wear(bones[sides[0].upper], crest().scale(0.9, 0.9, 1), light, 0.0725, -0.07, 0, 0, Math.PI / 2);
  else wear(bones[CHEST], crest(), r * 0.21 + g * 0.72 + b * 0.07 > 0.4 ? dark : light, 0.084, 0.182, 0.1325, -0.02, 0.36);
  wear(bones[NECK], turned([[0, -0.01], [0.082, 0], [0.084, 0.05], [0.062, 0.085], [0, 0.09]], 0.95), dark);
  wear(bones[HEAD], new T.SphereGeometry(0.128, 48, 32).scale(0.92, 1.14, 1), head, 0, 0.13, 0.01);
  wear(bones[HEAD], new T.TorusGeometry(0.132, 0.013, 8, 32, Math.PI), dark, 0, 0.13, -0.005);
  sides.forEach(({ sign, upper, lower, hand, thigh, shin, foot }, i) => {
    wear(bones[HEAD], new T.CylinderGeometry(0.046, 0.046, 0.035, 20).rotateZ(Math.PI / 2), cloth, sign * 0.13, 0.125, -0.004);
    wear(bones[HEAD], new T.TorusGeometry(0.03, 0.006, 8, 20).rotateY(Math.PI / 2), light, sign * 0.149, 0.125, -0.004);
    const limb = (bone: T.Bone, radius: number, length: number, material: T.Material) => wear(bone, new T.CapsuleGeometry(radius, length, 6, 16), material, 0, -length / 2, 0);
    limb(bones[upper], 0.057, 0.25, cloth); limb(bones[lower], 0.048, 0.19, cloth);
    wear(bones[lower], new T.CylinderGeometry(0.043, 0.041, 0.03, 20), dark, 0, -0.232, 0);
    limb(bones[thigh], 0.078, 0.37, dark); limb(bones[shin], 0.064, 0.34, dark);
    wear(bones[foot], block(0.105, 0.085, 0.25, 0.04), sole, 0, -0.035, 0.05);
    wear(bones[hand], block(0.036, 0.096, 0.098, 0.017), shell, 0, -0.045, 0);
    knuckles[i].forEach(({ base, tip }, k) => {
      const thick = k ? 0.0105 : 0.0125;
      wear(base, new T.CapsuleGeometry(thick, 0.036, 4, 10), shell, 0, -0.018, 0);
      wear(tip, new T.CapsuleGeometry(thick * 0.92, k === 4 ? 0.02 : 0.03, 4, 10), shell, 0, -0.015, 0);
    });
  });
  if (jumper) {
    const { shape, material } = garment(jumper);
    parts.set(material, [shape]);
    extras(jumper, (joint, own, finish, ...place) => wear(bones[joint], own, finish, ...place));
  }
  const skeleton = new T.Skeleton(bones);
  for (const [material, shapes] of parts) {
    const mesh = new T.SkinnedMesh(mergeGeometries(shapes), material);
    shapes.forEach(shape => shape.dispose());
    mesh.castShadow = mesh.receiveShadow = material !== light;
    mesh.boundingSphere = new T.Sphere(at(0, 0.95, 0), 1.5);
    root.add(mesh); mesh.bind(skeleton, new T.Matrix4());
  }

  const wanted = new Pose(), shown = new Pose(), before = new Pose();
  let doing: Move | 'work' | 'stand' | 'panic' = 'work', started = 0, fade = 1, waving = 0, looking = 0, fresh = true;
  const struck = [0, 0];
  return {
    root,
    /** For what they hold: the hand that does things, and the mouth. */
    hand: bones[sides[0].hand], head: bones[HEAD],
    /** How many keys went down since the last picture, by hands that are really on the keys. */
    keys(time: number, typing: boolean) {
      const { flow, counts } = rhythm(time, seed), busy = typing && doing === 'work' && fade > 0.7 && waving < 0.4 && flow > 0.5;
      return counts.reduce((sum, count, i) => { const stroke = Math.floor(count), hit = busy && stroke > struck[i]; struck[i] = stroke; return sum + Number(hit); }, 0);
    },
    /** `see` is what the figure looks at, in its own space. `rest` stands instead of working. `alarm` is for emergencies: faster steps, or arms in the air. */
    act({ time, dt, move, rest, alarm, typing, groove, wave, turn, see }: { time: number; dt: number; move?: Move; rest?: boolean; alarm?: boolean; typing: boolean; groove: number; wave: boolean; turn: number; see?: T.Vector3 }) {
      const now = move ?? (rest ? alarm ? 'panic' : 'stand' : 'work');
      if (now !== doing) { before.copy(shown); doing = now; started = time; fade = 0; }
      if (now === 'work') work(wanted, time, { seed, typing, groove, turn });
      else if (now === 'stand') stand(wanted, time, seed);
      else if (now === 'panic') panic(wanted, time, seed);
      else if (now in made) made[now as Made](wanted, time - started, seed);
      else { play(wanted, now as Recorded, (time - started) * (alarm ? 1.9 : 1)); wanted.fingers.fill(0.45 + Math.sin(time * 7 + seed) * 0.15); }
      looking += ((see && now === 'work' ? 1 : 0) - looking) * ease(5, dt);
      if (see && looking > 0.01) {
        const yaw = T.MathUtils.clamp(Math.atan2(see.x, see.z), -1.2, 1.2), pitch = T.MathUtils.clamp(-Math.atan2(see.y - 1.62, Math.hypot(see.x, see.z)), -0.4, 0.4);
        wanted.turns[CHEST].slerp(next.setFromEuler(spin.set(0.02, yaw * 0.25, 0)), looking);
        wanted.turns[NECK].slerp(next.setFromEuler(spin.set(pitch * 0.4, yaw * 0.3, 0)), looking);
        wanted.turns[HEAD].slerp(next.setFromEuler(spin.set(pitch * 0.6 - 0.05, yaw * 0.45, Math.sin(time * 1.3 + seed) * 0.06)), looking);
      }
      waving += ((wave ? 1 : 0) - waving) * ease(7, dt);
      if (waving > 0.01) {
        // The hand away from the screen.
        const i = turn > 0 ? 1 : 0, { sign, upper, lower, hand } = sides[i], arm = [upper, lower, hand], was = arm.map(joint => wanted.turns[joint].clone());
        const swing = Math.sin(time * 10) * 0.32;
        reach(wanted, upper, lower, hand, at(sign * (0.44 + swing * 0.22), 1.72, 0.2), at(sign, -0.6, -0.1), new T.Quaternion().setFromEuler(new T.Euler(0, sign * Math.PI / 2, Math.PI - swing, 'ZYX')));
        arm.forEach((joint, k) => { wanted.turns[joint].copy(was[k].slerp(wanted.turns[joint], waving)); });
        for (let k = 0; k < 5; k++) wanted.fingers[i * 5 + k] = T.MathUtils.lerp(wanted.fingers[i * 5 + k], 0.06, waving);
      }
      fade = fresh ? 1 : Math.min(1, fade + dt / 0.5); fresh = false;
      shown.copy(wanted);
      if (fade < 1) shown.mix(before, 1 - fade * fade * (3 - 2 * fade));
      bones[HIPS].position.copy(places[HIPS]).add(shown.hips);
      shown.turns.forEach((turnTo, i) => bones[i].quaternion.copy(turnTo));
      knuckles.forEach((hand, i) => hand.forEach(({ base, tip }, k) => {
        const bend = shown.fingers[i * 5 + k];
        // Fingers curl towards the palm, the thumb across it.
        base.rotation.z = -sides[i].sign * bend * (k ? 1 : 0.5); tip.rotation.z = -sides[i].sign * bend * (k ? 1.1 : 0.6);
      }));
    },
  };
}
