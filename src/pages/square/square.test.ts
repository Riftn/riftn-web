import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BufferGeometry, Color, Float32BufferAttribute, PerspectiveCamera, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mouths, raise, sip } from './arms';
import { describe, expect, it, vi } from 'vitest';
import { carols, syne } from './carols';
import { coated, dyed, HOODED } from './coats';
import { landing as drop, LEVEL, REACH as SPAN, WATER } from './fountain';
import { EARSHOT, loud } from './rushing';
import { CREWS, dancing, FIRST as DANCERS } from './dancers';
import { between, DANCES, lessons, MIMED, SHOWN } from './dances';
import { dawn } from './dawn';
import { fireworks } from './fireworks';
import { open, unpacker } from './files';
import { ACTS, beckons, BENCHES, BUSKER, FLOOR, REVUE, FOUNTAIN, ground, heading, lawn, loudness, nearest, REACH, restful, resting, seated, seats, settle, SOLID, STAND, inward, CHESS, STALLS } from './ground';
import { AFTER, BANTER, GAMES, MEN, PACE, playing, states, type State } from './chess';
import { PATTER, SELLERS, sellers } from './stalls';
import { FRAME, PIECE, piece, SECONDS, SPARE } from './gig';
import { BODIES, FACES, myLook, randomLook, wear } from './look';
import { benches, reachableSeat, doorway, floor, footing, indoors, inRooms, onBoard, onMap, open as roomy, keepIn, ROOF, room, slide, stands, zone } from './indoors';
import { lights, type Lights } from './light';
import { lightshow } from './lightshow';
import { EVERY, LONG } from './beat';
import { beats, gig, programme, SONGS } from './setlist';
import { looks, pace, remember, suits, type Light } from './pace';
import { climbing, ROUND as CLIMB } from './climb';
import { fading } from './fading';
import { fitting, FOLK, folk, spoken, WORDS } from './folk';
import { change, last, mixed, type Blend } from './blend';
import { stood } from './crowd';
import { chase } from './chase';
import { follow, heard, remaining, sent, trail, type Line } from './follow';
import { grip, longer } from './stride';
import { cadence, gait, GRACE, HOLD, landing, matched, snowy, stamina } from './gait';
import { left, lines, near as dressed, scene, sign, since, turning, until } from './newyear';
import { overheads, settled } from './tags';
import { before, beside, facing, GONE as LEFT, inSight, TAP, THINGS, touched, type Thing } from './reach';
import { pointed } from './tap';
import { HATS, hats } from './hats';
import { drifts, tracks } from './snow';
import { rows } from './mark';
import { bars } from './music';
import { snowmen } from './snowmen';
import type { RadioStation } from '@/lib/api/radio-browser';
import { carries, playable } from './radio';
import { BAR, part, queue } from './songs';
import { flying } from './juggler';
import { rising, TOSS } from './routines';
import { ACT, BACK, conjuring, crying, GONE, juggling, LINES, MIME, NEWS, reading, SHOW, standing, STIR, TALES, thanks, TURNS } from './troupe';
import { speaking } from './voice';
import { stroller, strollers, VISITORS } from './visitors';
import { KEEP, added, recalled, far, near } from './wire';

const corners = [{ x: -2.6, z: -6, s: 1.3, tint: '#fff' }, { x: 15, z: -11, s: 1, tint: '#fff' }];
const pack = (...numbers: number[]) => btoa(String.fromCharCode(...numbers));

describe('walking inside the Town Hall', () => {
  it('cannot skip a solid strip even if a long step ends on clear ground', () => {
    const [x] = slide(0, 0, 3, 0, x => x < 1 || x > 1.4);
    expect(x).toBeLessThan(1);
  });

  it('keeps the side wall solid and its doorway open', () => {
    const walk = (z: number) => inRooms(...slide(...onMap(6, z), ...onMap(9, z)))[0];
    expect(walk(-7)).toBeLessThan(7.5);
    expect(walk(-3.7)).toBeCloseTo(9);
  });

  it('cannot sit through a table or from another room', () => {
    const chair = benches().find(({ x, z }) => {
      const [rx, rz] = inRooms(x, z);
      return rx < -11 && Math.abs(rz + 4.6) < 0.01;
    })!;
    expect(reachableSeat(...onMap(-12.7, -4.6), chair)).toBe(true);
    expect(reachableSeat(...onMap(-9, -4.6), chair)).toBe(false);
    expect(reachableSeat(...onMap(0, -4.6), chair)).toBe(false);
  });
});

describe('the square on the wire', () => {
  it('reads a step: who, where, which way, how fast, and an emote', () => {
    // Person 258 at (0, 1) facing half way round, running, with the third emote.
    const [step] = near(pack(2, 1, 3200 & 255, 3200 >> 8, 3250 & 255, 3250 >> 8, 128, 3 << 2 | 2));
    expect(step).toMatchObject({ n: 258, emote: 3 });
    expect(step.pose.map(value => Math.round(value * 10) / 10)).toEqual([0, 1, 3.2, 2]);
  });
  it('reads rough places, and nothing from an empty packet', () => {
    expect(far(pack(7, 0, 128, 98))).toEqual([{ n: 7, x: 0, z: -15 }]);
    expect(near('')).toEqual([]);
  });
});

describe('the ground', () => {
  it('keeps people off the stages and inside the square', () => {
    const [x, z] = settle(-2.6, -5.5, corners);
    expect(Math.hypot(x + 2.6, z + 6)).toBeCloseTo(3.5 * 1.3);
    const [ox, oz] = settle(90, ground.z, corners);
    expect(ox).toBeLessThan(ground.rx); expect(oz).toBe(ground.z);
  });
  it('knows the nearest corner and how loud it is', () => {
    expect(nearest(14, -8, corners).index).toBe(1);
    expect(loudness(2)).toBe(1); expect(loudness(REACH + 3)).toBe(0);
    expect(loudness(12)).toBeGreaterThan(loudness(15));
  });
  it('tells a seat on a bench as one spot that everyone is allowed on, and reads it back', () => {
    const all = seats([...BENCHES.slice(0, 2), [-33, -29, 0.8]], [...corners, { x: -31, z: -27, s: 1, tint: '#fff' }]), byte = (value: number) => [value & 255, value >> 8];
    expect(all).toHaveLength(6); // a bench behind a stage is no use
    for (const seat of all) {
      const [x, z] = seat.spot, [toX, toZ] = settle(x, z, corners); expect(Math.hypot(toX - x, toZ - z)).toBeLessThan(1e-9);
      expect(lawn(seat.x, seat.z)).toBe(0); expect(lawn(x, z)).toBe(0); expect(Math.hypot(seat.x - x, seat.z - z)).toBeLessThan(1.3);
      const [{ pose }] = near(pack(1, 0, ...byte(Math.round((x + 64) * 50)), ...byte(Math.round((z + 64) * 50)), Math.round(seat.face / Math.PI / 2 * 255), 0));
      expect(seated(all, pose[0], pose[1], pose[2])).toBe(seat);
    }
    expect(seated(all, 0, 9, Math.PI)).toBeNull();
  });
  it('turns every corner to the middle', () => { expect(heading({ x: 2.5, z: 0 })).toBe(0); });
});

describe('the ring round the square', () => {
  it('has the stalls, the benches and everybody who performs inside it', () => {
    expect(BENCHES.length).toBeGreaterThan(11);
    for (const { x, z, room } of SOLID) expect(Math.hypot(x / (ground.rx * 1.03 - room), (z - ground.z) / (ground.rz * 1.03 - room))).toBeLessThan(1.02);
    for (const [x, z] of BENCHES) for (const one of SOLID) if (one.x !== x) expect(Math.hypot(one.x - x, one.z - z)).toBeGreaterThan(one.room + 2);
  });
  it('stops you in front of a bench, and lets nobody behind it', () => {
    for (const [x, z, turn] of BENCHES) {
      const spot = (off: number, side: number): [number, number] => [x + Math.sin(turn) * off + Math.cos(turn) * side, z + Math.cos(turn) * off - Math.sin(turn) * side];
      for (const side of [-0.9, 0, 0.9]) { const [px, pz] = settle(...spot(0.8, side), corners), [fx, fz] = spot(0.9, side); expect(Math.hypot(px - fx, pz - fz)).toBeLessThan(1e-9); }
      const [px, pz] = settle(...spot(-0.4, 1.2), corners); expect(Math.hypot(px - x, pz - z)).toBeGreaterThan(1.3);
    }
  });
  it('leaves the camera out of the rooms, which lie south of it', () => { expect(indoors(ground.z + ground.rz * 1.14)).toBe(false); expect(indoors(35)).toBe(true); });
});

describe('tapping a microphone', () => {
  const camera = new PerspectiveCamera(62, 1000 / 600, 0.1, 900); camera.position.set(5, 2.2, 14); camera.lookAt(5, 2.5, -10); camera.updateMatrixWorld();
  const at = (i: number, high = 2.95) => { const { x, y } = new Vector3(corners[i].x, high * corners[i].s, corners[i].z).project(camera); return [(x + 1) * 500, (1 - y) * 300] as const; };
  const tap = (x: number, y: number, free = (_: number) => true) => pointed(x, y, 1000, 600, camera, corners, free);
  it('finds the one under the finger, by its sign too, and nothing beside it', () => {
    for (const i of [0, 1]) { expect(tap(...at(i))).toBe(i); expect(tap(...at(i, 5.5))).toBe(i); }
    expect(tap(at(1)[0] + 20, at(1)[1])).toBe(1); expect(tap((at(0)[0] + at(1)[0]) / 2, at(0)[1])).toBe(-1); expect(tap(at(0)[0], 590)).toBe(-1);
  });
  it('leaves a corner alone that has a host, or that is behind you', () => {
    expect(tap(...at(0), i => i !== 0)).toBe(-1);
    const away = camera.clone(); away.rotateY(Math.PI); away.updateMatrixWorld();
    for (let x = 0; x <= 1000; x += 50) for (let y = 0; y <= 600; y += 50) expect(pointed(x, y, 1000, 600, away, corners, () => true)).toBe(-1);
  });
});

describe('tapping the radio, a performer or the fountain', () => {
  /** Somebody so far from a thing, on its side towards `from`, looking at a place, upright on a phone or on a desktop. */
  const look = (you: { x: number; z: number }, to: [number, number], phone = false) => {
    const camera = new PerspectiveCamera(phone ? 70 : 62, phone ? 390 / 844 : 1000 / 600, 0.1, 900), yaw = Math.atan2(you.x - to[0], you.z - to[1]), over = phone ? 0 : 0.7;
    camera.position.set(you.x + Math.sin(yaw) * 5 + Math.cos(yaw) * over, 2.7, you.z + Math.cos(yaw) * 5 - Math.sin(yaw) * over);
    camera.lookAt(you.x - Math.sin(yaw) * 6 + Math.cos(yaw) * over, 2.2, you.z - Math.cos(yaw) * 6 - Math.sin(yaw) * over); camera.updateMatrixWorld(); return camera;
  };
  const all = Object.keys(THINGS) as Thing[], yes = () => true;
  const from = (thing: Thing, far: number) => { const { x, z } = THINGS[thing], a = thing === 'fountain' ? 0 : heading(THINGS[thing]); return { x: x + Math.sin(a) * far, z: z + Math.cos(a) * far }; };
  const tap = (thing: Thing, far: number, phone: boolean, may: (thing: Thing) => boolean = yes, high = 1.4) => {
    const you = from(thing, far), { x, z } = THINGS[thing], camera = look(you, [x, z], phone), [w, h] = phone ? [390, 844] : [1000, 600], at = new Vector3(x, high, z).project(camera);
    return touched((at.x + 1) / 2 * w, (1 - at.y) / 2 * h, w, h, camera, you, may);
  };
  it('finds each of them under the finger, on a phone and on a desktop', () => {
    for (const thing of all) for (const phone of [false, true]) expect(tap(thing, thing === 'fountain' ? 11 : 6, phone, one => one === thing), thing).toBe(thing);
  });
  it('finds nothing beside them, in the sky, from far off, or where it would do nothing', () => {
    for (const thing of all) { expect(tap(thing, 11, false, yes, 9), thing).toBe(''); expect(tap(thing, TAP + 8, false, one => one === thing), thing).toBe(''); expect(tap(thing, 11, false, () => false), thing).toBe(''); }
    const you = from('radio', 9); expect(touched(60, 300, 1000, 600, look(you, [STAND.x, STAND.z]), you, one => one === 'radio')).toBe('');
  });
  it('lets whatever stands in front win, a microphone as well', () => {
    const you = from('radio', 9), camera = look(you, [STAND.x, STAND.z]), { x, y } = new Vector3(STAND.x, 1.4, STAND.z).project(camera), at = (least?: number) => touched((x + 1) * 500, (1 - y) * 300, 1000, 600, camera, you, one => one === 'radio', least);
    expect(at(40)).toBe('radio'); expect(at(5)).toBe('');
  });
  it('keeps what was tapped while it is on the screen and near, and no longer', () => {
    const { x, z } = STAND, you = from('radio', 9), far = from('radio', LEFT + 1);
    for (const phone of [false, true]) { expect(inSight('radio', you, look(you, [x, z], phone))).toBe(true); expect(inSight('radio', you, look(you, [2 * you.x - x, 2 * you.z - z], phone))).toBe(false); }
    expect(inSight('radio', far, look(far, [x, z]))).toBe(false);
  });
  it('offers a tip right next to the box and looking at it, never for only being near, and the radio never by itself', () => {
    for (const thing of all.filter(one => THINGS[one].box)) {
      const { x, z, box } = THINGS[thing], [bx, bz] = box!, away = Math.hypot(bx - x, bz - z) || 1, [dx, dz] = thing === 'fountain' ? [0, 1] : [(bx - x) / away, (bz - z) / away], off = thing === 'fountain' ? FOUNTAIN.room + 1 : 1.4;
      const [px, pz] = settle(bx + dx * off, bz + dz * off, []), you = { x: px, z: pz }, back: [number, number] = [2 * px - bx, 2 * pz - bz];
      for (const phone of [false, true]) { expect(before(you, look(you, [bx, bz], phone)), thing).toBe(thing); expect(before(you, look(you, back, phone)), thing).toBe(''); expect(before(you, look(you, [px + bz - pz, pz - bx + px], phone)), thing).toBe(''); }
      const step = { x: px + dx * 3, z: pz + dz * 3 }; expect(facing(thing, step, look(step, [bx, bz]), true), thing).toBe(false); expect(beside(you)).toBe(thing);
    }
    for (let far = STAND.room; far < 12; far += 0.5) { const you = from('radio', far); expect(before(you, look(you, [STAND.x, STAND.z]))).toBe(''); }
    expect(beside(from('radio', 4))).toBe('radio');
  });
});

describe('what you wear', () => {
  it('is always a body and a face we have, and is remembered', () => {
    for (let i = 0; i < 50; i++) {
      const look = randomLook();
      expect(look).toHaveLength(11); expect(look[0]).toBeLessThan(BODIES); expect(look[1]).toBeLessThan(FACES);
    }
    const mine = wear(randomLook());
    expect(myLook()).toEqual(mine);
  });
});

describe('keeping it smooth', () => {
  type Seen = { ratio: number; light: Light };
  /** Runs some minutes on a pretend device and says where it ends up, when the light last changed, and what it learned. */
  const run = (cost: (now: Seen, t: number) => number, finger = false, light: Light = 0, long = 120) => {
    let now: Seen = { ratio: finger ? 1.6 : 1.25, light }, t = 0, changed = 0, learned: Light | null = null;
    const step = pace(looks(now.ratio, finger), light, (ratio, next) => { if (next !== now.light) changed = t; now = { ratio, light: next }; }, next => { learned = next; }, finger);
    while (t < long) { const ms = Math.max(16.7, cost(now, t)); step(ms); t += ms / 1000; }
    return { ...now, changed, learned };
  };
  const card = ({ ratio, light }: Seen, slow: number) => slow * (ratio ** 2 * 9 + [3.2, 1.2, 0][light]) + 4;
  it('leaves a quick computer alone', () => { expect(run(now => card(now, 0.5))).toMatchObject({ ratio: 1.25, light: 0, learned: null }); });
  it('gives up sharpness before the reflections, and the reflections only when it must', () => {
    const near = run(now => card(now, 1.6)); expect(near.light).toBe(0); expect(near.ratio).toBeLessThan(1.25);
    expect(run(now => card(now, 5)).light).toBeGreaterThan(0);
  });
  it('takes nothing away when that would not help', () => { expect(run(() => 27)).toMatchObject({ ratio: 1.25, light: 0 }); expect(run(() => 33.4, true)).toMatchObject({ ratio: 1.6, light: 0 }); });
  it('settles the light in the first moments and leaves it alone for the rest of the visit', () => {
    for (const slow of [1, 2, 3, 5, 9]) for (const light of [0, 1, 2] as const) expect(run((now, t) => card(now, slow * (1 + 0.5 * Math.sin(t / 7))), false, light, 1200).changed).toBeLessThan(16);
    // A crowd that comes later costs sharpness, and the next visit starts lighter.
    const late = run((now, t) => card(now, t < 30 ? 0.5 : 9), false, 0, 300); expect(late).toMatchObject({ light: 0, learned: 1 }); expect(late.ratio).toBeLessThan(1);
  });
  it('starts without the reflections where graphics live in the processor, and remembers what suited', () => {
    localStorage.clear(); expect(suits('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)')).toBe(1); expect(suits('ANGLE (Intel, Intel(R) Arc(TM) A770)')).toBe(0); expect(suits('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)')).toBe(0);
    remember(2); expect(suits('Apple GPU')).toBe(2); localStorage.clear();
  });
  it('fades the reflections in place of switching them', () => {
    const wet = { value: 0 }, puddles = fading(wet, 1); expect(wet.value).toBe(1);
    puddles.step(10); puddles.set(false); let most = 0;
    for (let i = 1; i < 60; i++) { const was = wet.value; expect(puddles.step(10 + i / 60)).toBe(false); most = Math.max(most, was - wet.value); }
    expect(wet.value).toBe(0); expect(most).toBeLessThan(0.05);
    puddles.set(true); for (let i = 60; i < 120; i++) expect(puddles.step(10 + i / 60)).toBe(true); expect(wet.value).toBe(1);
  });
  it('comes back after a busy moment', () => { expect(run((now, t) => t > 5 && t < 25 ? 34 : card(now, 0.7))).toMatchObject({ ratio: 1.25, light: 0 }); });
});

describe('holding a phone up', () => {
  it('lifts the hand over the head and leaves the rest of the body alone', () => {
    // Nobody is turned to begin with, so every joint is where it rests.
    const joints = 28, tall = 2, all = new Float32Array(43 * joints * 8).map((_, i) => i % 8 === 3 ? 1 : 0);
    const span = raise(all, joints, tall, 0, [0, 2, 8, 0], [0, 41, 8, 0], 41), at = (joint: number, x: number, y: number, z: number) => {
      const o = (41 * joints + joint) * 8;
      return new Vector3(x, y, z).applyQuaternion(new Quaternion().fromArray(all, o)).add(new Vector3().fromArray(all, o + 4).multiplyScalar(tall));
    };
    expect(span).toEqual([41, 2, 8, 0]);
    const elbow = at(19, -0.3589, 1.2098, -0.0628), wrist = at(20, -0.5244, 1.063, 0.0306);
    expect(wrist.y).toBeGreaterThan(1.6); expect(wrist.z).toBeGreaterThan(0.2);
    expect(elbow.distanceTo(wrist)).toBeCloseTo(0.2403, 2);
    // The forearm ends where the hand begins.
    expect(at(19, -0.5244, 1.063, 0.0306).distanceTo(wrist)).toBeLessThan(0.002);
    expect(at(9, 0.5, 1, 0).toArray()).toEqual([0.5, 1, 0]);
  });
});

describe('a hot drink', () => {
  it('is held in both hands, and gets to the mouth once every time round', () => {
    const joints = 28, tall = 2, count = 100, first = 42, all = new Float32Array((first + count) * joints * 8).map((_, i) => i % 8 === 3 ? 1 : 0);
    for (let i = 0; i < count; i++) all.copyWithin((first + i) * joints * 8, 0, joints * 8);
    const long = new Float32Array((first + count * 2) * joints * 8); long.set(all);
    expect(sip(long, joints, tall, 1, [first, count, 8, 0], [0, 41, 8, 0], first + count)).toEqual([first + count, count, 8, 0]);
    const at = (row: number, joint: number, x: number, y: number, z: number) => {
      const o = ((first + count + row) * joints + joint) * 8;
      return new Vector3(x, y, z).applyQuaternion(new Quaternion().fromArray(long, o)).add(new Vector3().fromArray(long, o + 4).multiplyScalar(tall));
    };
    let high = 0;
    for (let row = 0; row < count; row++) {
      const right = at(row, 20, -0.5876, 1.0456, 0.0809), left = at(row, 9, 0.5876, 1.0456, 0.0809); if (right.y > mouths[1].y - 0.16) high++;
      expect(right.x).toBeLessThan(-0.05); expect(left.x).toBeGreaterThan(0.05); expect(right.distanceTo(left)).toBeLessThan(0.3); expect(right.z).toBeGreaterThan(0.12);
      // Each forearm ends where its hand begins.
      expect(at(row, 19, -0.5876, 1.0456, 0.0809).distanceTo(right)).toBeLessThan(0.002); expect(at(row, 8, 0.5876, 1.0456, 0.0809).distanceTo(left)).toBeLessThan(0.002);
    }
    expect(high).toBeGreaterThan(8); expect(high).toBeLessThan(35);
  });
});

describe('the light show', () => {
  const run = () => {
    const light = { flash: { value: new Color(0, 0, 0) } } as unknown as Lights, show = lightshow(light, -56);
    return { show, light, at: (seconds: number, hosting = false) => { for (let i = 30; i >= 0; i--) { light.flash.value.setRGB(0, 0, 0); show.step((seconds - i / 10) * 1000, 0.1, hosting); } } };
  };
  it('is on for the same 47 seconds for everybody, every four minutes', () => {
    const { show, light, at } = run(); at(240 * 7 + 20); expect(show.on).toBe(true); expect(show.into).toBeCloseTo(20, 3); expect(light.flash.value.r).toBeGreaterThan(0.02);
    at(240 * 7 + 48); at(240 * 7 + 60); expect(show.on).toBe(false); expect(show.into).toBeNull(); expect(show.beams.visible).toBe(false); expect(light.flash.value.r).toBe(0);
  });
  it('leaves whoever is speaking alone but for five times an hour, and then without a tune', () => {
    const { show, at } = run(); at(240 * 7 + 20, true); expect(show.on).toBe(false);
    at(720 * 3 + 20, true); expect(show.on).toBe(true); expect(show.into).toBeNull();
  });
});

describe('New Year in the square', () => {
  const at = (...when: [number, number, number, number?, number?, number?, number?]) => new Date(...when).getTime();
  it('counts down to midnight on the clock of whoever looks', () => {
    expect(left(at(2026, 11, 30, 23, 59, 59))).toBe('');
    expect(left(at(2026, 11, 31, 14, 32, 10))).toBe('9:27:50'); expect(left(at(2026, 11, 31, 23, 9, 55))).toBe('50:05');
    expect(left(at(2026, 11, 31, 23, 59, 0))).toBe('1:00'); expect(left(at(2026, 11, 31, 23, 59, 1))).toBe('59');
    expect(left(at(2026, 11, 31, 23, 59, 59, 500))).toBe('1');
  });
  it('shows the new year from the stroke of midnight, for a day', () => {
    expect(sign(at(2027, 0, 1))).toBe('2027'); expect(since(at(2027, 0, 1))).toBe(0); expect(sign(at(2027, 0, 1, 23, 59))).toBe('2027'); expect(sign(at(2027, 0, 2))).toBe('');
  });
  it('swarms between the year, the wish and the mark, lands in between, and comes back all day', () => {
    expect([0, 5, 18, 33, 44, 45 + 18, 170].map(gone => scene(gone).name)).toEqual(['year', 'year', 'wish', 'mark', 'year', 'wish', 'mark']);
    for (const gone of [0, 5, 18, 33, 45, 60 * 60, 180 * 7 + 100]) expect(scene(gone).fly).toBe(0);
    for (const gone of [11, 27, 40]) { expect(scene(gone).fly).toBe(1); expect(scene(gone - 0.01).way).toBe(scene(gone + 0.01).way); }
    expect(new Set([11, 27, 40].map(gone => scene(gone).way)).size).toBe(3); expect(scene(180 * 20 + 18).name).toBe('wish');
  });
  it('keeps fireworks in the air until the sun comes up, louder at the quarter, and then only at the quarter', () => {
    expect(['Europe/London', 'America/New_York', 'Asia/Tokyo', 'Australia/Sydney', 'America/Sao_Paulo', ''].map(zone => dawn(zone) / 3600)).toEqual([8, 7.5, 7, 5.5, 5.2, 7]);
    const time = { value: 0 }, light = { flash: { value: new Color() } } as unknown as Lights, bangs: number[] = [];
    const show = fireworks(time, { value: 800 }, light, { fine: true, hall: -46, now: at(2027, 0, 1) }); show.hear((_, __, ___, loud) => bangs.push(loud));
    const count = (from: number, seconds: number) => { bangs.length = 0; let dark = 0; for (let i = 0; i < seconds * 10; i++) { time.value += 0.1; show.step(from + i * 100); if (i > 100 && !show.points.visible) dark++; } return { shells: bangs.length, loud: Math.max(0, ...bangs), dark }; };
    for (const hour of [0, 3, 4]) { const { shells, loud, dark } = count(at(2027, 0, 1, hour, 5), 60); expect(shells).toBeGreaterThan(40); expect(shells).toBeLessThan(80); expect(loud).toBeLessThan(0.5); expect(dark).toBe(0); }
    expect(count(at(2027, 0, 1, 3, 15), 15).loud).toBe(1); time.value += 60; expect(count(at(2027, 0, 1, 12, 5), 60).shells).toBe(0); expect(count(at(2027, 0, 1, 12, 15), 15).shells).toBeGreaterThan(15); show.dispose();
  });
  it('breaks the wish where it stands tallest', () => {
    const wide = (text: string) => text.length * 0.7; expect(lines(['HAPPY', 'NEW', 'YEAR'], wide, [58, 16]).rows).toEqual(['HAPPY', 'NEW YEAR']); expect(lines(['HAPPY', 'NEW', 'YEAR'], wide, [27, 20]).rows).toEqual(['HAPPY', 'NEW', 'YEAR']);
    expect(lines(['BONNE'], wide, [58, 16]).rows).toEqual(['BONNE']);
  });
  it('draws the mark in even rows with a lamp in every sharp corner', () => {
    const box: [number, number][] = []; for (let i = 0; i < 40; i++) box.push([i, 0]); for (let i = 0; i < 160; i++) box.push([40, i]); for (let i = 0; i < 40; i++) box.push([40 - i, 160]); for (let i = 0; i < 160; i++) box.push([0, 160 - i]);
    const lamps = rows(box, 10, 20); expect(lamps.length).toBeGreaterThan(55); expect(lamps.length).toBeLessThan(70);
    for (const [x, y] of [[5, 5], [35, 5], [35, 155], [5, 155]]) expect(Math.min(...lamps.map(([a, b]) => Math.hypot(a - x, b - y)))).toBeLessThan(1.5);
    expect(lamps.every(([x, y]) => x > 4 && x < 36 && y > 4 && y < 156)).toBe(true);
  });
  it('dresses the square only around the day, and holds the camera on it only around midnight', () => {
    expect([at(2026, 11, 29, 12), at(2026, 11, 30, 1), at(2026, 11, 31), at(2027, 0, 1, 12), at(2027, 0, 2, 1)].map(dressed)).toEqual([false, true, true, true, false]);
    expect([at(2026, 11, 31, 23, 58), at(2026, 11, 31, 23, 59, 30), at(2027, 0, 1, 0, 2), at(2027, 0, 1, 0, 4)].map(turning)).toEqual([false, true, true, false]);
    expect(until(at(2026, 11, 31, 23, 59, 50))).toBe(10);
  });
});

describe('visitors who stroll about', () => {
  it('are as many as are on Riftn and not in here, a hundred at most, while there is room', () => {
    expect([strollers(30, 4), strollers(5000, 4), strollers(3, 9), strollers(5000, 960), strollers(5000, 1000), strollers(NaN, 1)]).toEqual([26, 100, 0, 40, 0, 0]);
  });
  it('are the same for everyone, all over the square, and never jump or walk through a stage or the music stand', () => {
    const spots: number[][] = [];
    for (let k = 0; k < VISITORS; k++) {
      const one = stroller(k, corners), start = 1.8e9 + k * 1000; expect(stroller(k, corners).at(start)).toEqual(one.at(start)); expect(one.look).toHaveLength(11); spots.push(one.at(start));
      let last = one.at(start);
      for (let t = 0; t < 900; t += 0.5) {
        const next = one.at(start + t); expect(Math.hypot(next[0] - last[0], next[1] - last[1])).toBeLessThan(0.8); last = next;
        expect(corners.every(({ x, z, s }) => Math.hypot(next[0] - x, next[1] - z) > 3.3 * s)).toBe(true); expect(Math.hypot(next[0] - STAND.x, next[1] - STAND.z)).toBeGreaterThan(2.4);
      }
    }
    for (const side of [-1, 1]) { expect(spots.filter(([x]) => x * side > 5).length).toBeGreaterThan(20); expect(spots.filter(([, z]) => (z - ground.z) * side > 5).length).toBeGreaterThan(20); }
  }, 20_000);
});

describe('the music stand', () => {
  it('stands clear of the corners, and nobody walks through it', () => {
    const [x, z] = settle(STAND.x + 0.5, STAND.z, corners); expect(Math.hypot(x - STAND.x, z - STAND.z)).toBeCloseTo(STAND.room);
    expect(corners.every(corner => Math.hypot(corner.x - STAND.x, corner.z - STAND.z) > STAND.room + 3.5 * corner.s)).toBe(true);
  });
  it('has something to play in every bar of the turn of the year, in tune with its chord', () => {
    for (let n = 0; n < 16; n++) { const { chord, tune } = part(n); expect(chord.length).toBeGreaterThan(3); expect(tune.length).toBe(4); for (const { at, step } of tune) { expect(at).toBeLessThan(4); expect(chord.slice(1)).toContain(step - 12); } }
  });
  it('is loud up close, a murmur across the square, and silent past it', () => {
    expect(carries(0)).toBe(1); expect(carries(3)).toBe(1); expect(carries(12)).toBeLessThan(0.25); expect(carries(25)).toBeLessThan(0.05); expect(carries(25)).toBeGreaterThan(0); expect(carries(60)).toBe(0);
    for (let away = 3; away < 41; away++) expect(carries(away + 1)).toBeLessThanOrEqual(carries(away));
  });
  it('offers only stations a page can play, each of them once', () => {
    const station = (name: string, url: string, url_resolved = '') => ({ name, url, url_resolved }) as RadioStation;
    expect(playable([station('One', 'http://a.fm/live'), station('One', 'http://a.fm/live', 'https://a.fm/live'), station(' one ', 'https://b.fm/live'), station('Two', 'https://c.fm/list.m3u8'), station('Three', 'https://d.fm/x.pls?a=1'), station('Four', 'https://e.fm/four.mp3')]).map(({ name }) => name)).toEqual(['One', 'Four']);
  });
  it('starts every bar once, a little ahead, and picks up again after a pause', () => {
    const due = queue(), from = 1e6 * BAR, heard: number[] = []; for (let t = 0; t < 20; t += 1 / 60) heard.push(...due(from + t).list);
    expect(heard).toEqual(Array.from({ length: heard.length }, (_, i) => 1e6 + i)); expect(heard.length).toBeGreaterThan(7);
    expect(due(null).over).toBe(true); expect(due(from + 100).fresh).toBe(true); expect(due(from + 100.01).list).toEqual([]);
  });
});

describe('winter coats', () => {
  it('come in colours the graphics card can read back exactly, and never over a headscarf', () => {
    for (let roll = 0; roll < 1; roll += 0.01) { const colour = dyed(roll); expect(colour).toBeGreaterThan(0); expect(Math.fround(colour)).toBe(colour); expect(colour).toBeLessThan(2 ** 24); expect(coated(HOODED[0], roll)).toBe(false); }
    expect(coated(1, 0.1)).toBe(true); expect(coated(1, 0.9)).toBe(false);
  });
});

describe('the tune of the light show', () => {
  const asked = (due: ReturnType<typeof bars>, from: number, to: number, step = 1 / 60) => { const got: number[] = []; for (let into = from; into < to; into += step) got.push(...due(into).list); return got; };
  it('starts every bar once, however often it is asked', () => {
    const all = Array.from({ length: 20 }, (_, n) => n), due = bars();
    expect(asked(due, 0.01, 46.9)).toEqual(all);
    // The next show, with nothing or a pause in between, and a slow page.
    expect(asked(due, 0.02, 46.9, 1 / 7)).toEqual(all); expect(due(null).over).toBe(true); expect(due(null).over).toBe(false);
    expect(asked(due, 0, 46.9, 1 / 144)).toEqual(all);
  });
  it('joins in with the next bar', () => { expect(asked(bars(), 10, 14)).toEqual([5, 6]); const due = bars(); asked(due, 0, 5); expect(asked(due, 30, 32)).toEqual([14]); });
});

describe('the carols of the light show', () => {
  it('are whole bars of four beats that fit in the show, with chords the tune agrees with', () => {
    for (const carol of [...carols, syne]) {
      expect(carol.length).toBeLessThanOrEqual(20);
      for (const { notes, chords } of carol) {
        const { at, long } = notes.at(-1)!; expect(at + long).toBe(4); expect(chords).toHaveLength(2);
        for (const { step } of notes) { expect(step).toBeGreaterThanOrEqual(3); expect(step).toBeLessThanOrEqual(20); }
        for (const [deep, ...high] of chords) { expect(deep).toBeGreaterThanOrEqual(-24); expect(deep).toBeLessThan(-12); expect(high.length).toBeGreaterThan(2); }
      }
      // It comes home: the last note is the one the last chord is built on.
      const { notes, chords } = carol.at(-1)!; expect((notes.at(-1)!.step - chords[1][0]) % 12).toBe(0);
    }
  });
});

describe('names over people', () => {
  it('follow them about, say what was just said, and leave with them', () => {
    const over = document.createElement('div'), label = overheads(n => ['', 'Ava', 'Noor'][n]);
    const ava = { n: 1, x: 10, y: 20, size: 1 }, noor = { n: 2, x: 60, y: 20, size: 0.8 };
    label(over, [{ ...ava, line: 'Hello there' }, noor]);
    expect([...over.children].map(({ textContent }) => textContent)).toEqual(['Hello thereAva', 'Noor']);
    const first = over.firstElementChild as HTMLElement;
    label(over, [{ ...ava, x: 14 }]);
    expect(over.children).toHaveLength(1); expect(over.firstElementChild).toBe(first);
    expect(first.textContent).toBe('Ava'); expect(first.style.transform).toContain('translate(14.0px, 20.0px)');
    label(over, []); expect(over.children).toHaveLength(0);
  });
  it('keep every word on the screen, off the panels and off each other', () => {
    const wide = 390, high = 844, bar = { left: 20, top: 12, right: 370, bottom: 58 }, chat = { left: 12, top: 480, right: 378, bottom: 764 };
    const boxes = [{ x: 4, y: 300, w: 260, h: 110 }, { x: 386, y: 310, w: 260, h: 90 }, { x: 200, y: 40, w: 200, h: 40 }, { x: 200, y: 600, w: 180, h: 40 }];
    const placed = settled(boxes, wide, high, [bar, chat]), rects = placed.map(({ x, y }, i) => ({ left: x - boxes[i].w / 2, right: x + boxes[i].w / 2, top: y - boxes[i].h, bottom: y }));
    const over = (a: typeof bar, b: typeof bar) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    rects.forEach((one, i) => {
      expect(one.left).toBeGreaterThanOrEqual(0); expect(one.right).toBeLessThanOrEqual(wide); expect(one.top).toBeGreaterThanOrEqual(0); expect(one.bottom).toBeLessThanOrEqual(high);
      for (const other of [bar, chat, ...rects.slice(i + 1)]) expect(over(one, other)).toBe(false);
    });
    expect(settled([{ x: 200, y: 400, w: 200, h: 60 }], wide, high, [bar, chat])).toEqual([{ x: 200, y: 400 }]);
  });
});

describe('what was written before you came', () => {
  it('goes above what you heard, each line once, and knows which were yours', () => {
    const live = [{ id: 7, n: 4, name: 'Ava', text: 'now' }], past = [{ id: 5, name: 'Mal', text: 'mine', at: 1000, own: true as const }, { id: 6, name: 'Noor', text: 'hers', at: 2000 }, { id: 7, name: 'Ava', text: 'now', at: 3000 }];
    const all = recalled(live, past);
    expect(all.map(({ id, n, own }) => [id, n, own])).toEqual([[5, 0, true], [6, 0, undefined], [7, 4, undefined]]); expect(all[2]).toBe(live[0]);
    expect(recalled(all, past)).toEqual(all);
    expect(added(Array.from({ length: KEEP }, (_, id) => ({ id, n: 1, name: 'Ava', text: '' })), live[0])).toHaveLength(KEEP);
  });
});

describe('a voice as light', () => {
  const evening = () => { vi.stubGlobal('matchMedia', () => ({ matches: false })); return speaking(corners, [new Color('#0ff'), new Color('#fa0')]); };
  const run = async (voice: ReturnType<typeof speaking>, seconds: number) => { for (let t = 0; t < seconds; t += 0.02) { voice.step(0.02); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); } };
  it('runs outwards, a quiet microphone as bright as a loud one', async () => {
    const shown = async (level: number) => { const voice = evening(); voice.hear(1, async () => level); await run(voice, 1); return voice; };
    const quiet = await shown(0.08), loud = await shown(0.8);
    expect(loud.loud).toBeGreaterThan(0.9); expect(quiet.loud).toBeCloseTo(loud.loud, 1);
    expect(loud.uniforms.said.value[5]).toBeGreaterThan(0.9); expect(loud.uniforms.said.value[60]).toBe(0);
    expect(loud.uniforms.speaker.value.toArray().slice(0, 3)).toEqual([15, -11, 1]);
  });
  it('dies away when nobody speaks, and starts clean at another corner', async () => {
    const voice = evening(); voice.hear(1, async () => 0.5); await run(voice, 1); voice.hear(1, null); await run(voice, 1);
    expect(voice.loud).toBeLessThan(0.01); expect(voice.uniforms.said.value[30]).toBeGreaterThan(0.5);
    voice.hear(0, async () => 0); expect(Math.max(...voice.uniforms.said.value)).toBe(0); expect(voice.corner).toBe(0);
  });
});

describe('walking', () => {
  const after = (seconds: number, push = 1, legs = stamina()) => { let run = false; for (let t = 0; t < seconds; t += 1 / 60) run = legs.step(push, 1 / 60); return run; };
  it('is a walk, and only a run for whoever keeps going for more than 2.4 seconds', () => {
    expect(HOLD).toBe(2.4); expect(after(2.3)).toBe(false); expect(after(2.5)).toBe(true); expect(after(10, 0.5)).toBe(false);
  });
  it('starts again from a walk after letting go, but not for changing keys', () => {
    const legs = stamina(); after(3, 1, legs); after(GRACE / 2, 0, legs); expect(after(0.1, 1, legs)).toBe(true);
    after(GRACE * 2, 0, legs); expect(after(0.1, 1, legs)).toBe(false); expect(after(2.5, 1, legs)).toBe(true); legs.rest(); expect(after(0.1, 1, legs)).toBe(false);
  });
  it('looks like what it is', () => {
    expect(gait(1.9, 1, false)).toBe('walk'); expect(gait(2.6, 1, false)).toBe('walk'); expect(gait(4.6, 2, false)).toBe('run'); expect(gait(1.9, 2, false)).toBe('walk');
    // Of people far away only their speed is known. They do not go back and forth between the two.
    expect(gait(3, 0, false)).toBe('walk'); expect(gait(4, 0, false)).toBe('run'); expect(gait(3, 0, true)).toBe('run');
    // Legs go as quickly as the ground passes under them, within what legs can do.
    for (const move of ['walk', 'run'] as const) for (const quick of [0.9, 1, 1.2, 1.5]) expect(cadence(quick, move)).toBe(quick);
    expect(cadence(0.1, 'walk')).toBe(0.6); expect(cadence(4, 'run')).toBe(1.6);
  });
  it('puts one foot down after the other, whatever the pace of the pictures', () => {
    for (const sex of [0, 1] as const) for (const move of ['walk', 'run'] as const) for (const part of [0.01, 0.047, 0.13]) {
      const feet: number[] = []; for (let at = 0; at < 6; at += part) { const foot = landing(sex, move, at, at + part); if (foot) feet.push(foot); }
      expect(Math.abs(feet.length - 12)).toBeLessThanOrEqual(1); feet.slice(1).forEach((foot, i) => expect(foot).toBe(-feet[i]));
    }
    // Breaking into a run just as the left foot lands, the left foot lands.
    for (const sex of [0, 1] as const) { const left = [0.31, 0.29][sex], next = matched(sex, 'walk', 'run', left); expect(landing(sex, 'run', next - 0.01, next + 0.01)).toBe(1); }
  });
  it('crunches along the edge and clicks where people have trodden the snow away', () => {
    const corners = [{ x: 10, z: -15, s: 1 }], some = (x: number, z: number) => snowy(x, z, Math.hypot(x / 35, (z + 15) / 30), corners), many = (at: (i: number) => [number, number]) => Array.from({ length: 60 }, (_, i) => some(...at(i))).reduce((sum, value) => sum + value) / 60;
    expect(many(i => [Math.sin(i) * 33, -15 + Math.cos(i) * 28])).toBeGreaterThan(0.85); expect(many(i => [0, -30 + i * 0.6])).toBeLessThan(0.6); expect(many(i => [10 + Math.sin(i) * 2, -15 + Math.cos(i) * 2])).toBeLessThan(0.6);
  });
});

describe('the snow', () => {
  const light = { places: [], reaches: [], tints: [] } as unknown as Lights;
  it('keeps a print for every foot that comes down, and none of one that only closes up', () => {
    const { mesh, step } = tracks({ value: 1 }, light, 8), shape = mesh.geometry as unknown as { instanceCount: number; attributes: { print: { array: Float32Array } } };
    const foot = (x: number, last = false) => ({ n: 1, x, z: 0, face: 0, foot: x % 2 ? -1 : 1, run: false, last });
    step([foot(0), foot(1)], new Vector3()); step([foot(2), foot(3, true)], new Vector3()); step([foot(100)], new Vector3());
    expect(shape.instanceCount).toBe(3); expect([0, 1, 2].map(i => shape.attributes.print.array[i * 4])).toEqual([0, 1, 2]);
    // The oldest makes way.
    for (let i = 3; i < 11; i++) step([foot(i)], new Vector3()); expect(shape.instanceCount).toBe(8); expect(shape.attributes.print.array[0]).toBe(8);
  });
  it('lies on a ledge from one end to the other, over its edge and no further', () => {
    const line = new DataView(new ArrayBuffer(20)); [-2, 5, -40, 2, 5, -40].forEach((v, i) => line.setInt16(i * 2, v * 400, true)); line.setInt8(13, 127); for (let i = 14; i < 20; i++) line.setUint8(i, 200);
    const shape = drifts(line.buffer), at = shape.attributes.position, xs = Array.from({ length: at.count }, (_, i) => at.getX(i) * 65.534), zs = Array.from({ length: at.count }, (_, i) => at.getZ(i) * 65.534 - 15);
    expect(Math.min(...xs)).toBeCloseTo(-2); expect(Math.max(...xs)).toBeCloseTo(2); expect(Math.max(...zs)).toBeLessThan(-39.85); expect(Math.min(...zs)).toBeGreaterThan(-40.5);
  });
});

describe('the snowmen', () => {
  it('stand on the lawn, clear of lamps and trees, and weigh next to nothing', () => {
    const post = [21.5, 21], { attributes: { position } } = snowmen(lights([], corners), [post], false).geometry;
    expect(position.count).toBeGreaterThan(3000); expect(position.count).toBeLessThan(30000);
    for (let i = 0; i < position.count; i += 7) { const x = position.getX(i), z = position.getZ(i); if (position.getY(i) < 1) expect(Math.hypot(x / ground.rx, (z - ground.z) / ground.rz)).toBeGreaterThan(1); expect(Math.hypot(x - post[0], z - post[1])).toBeGreaterThan(1.3); expect(position.getY(i)).toBeLessThan(2.6); }
  });
});

describe('a woolly hat', () => {
  /** A ball of a head with two eyes in front, `wide` metres across the hair. */
  const head = (wide: number) => {
    const ball = new SphereGeometry(wide, 24, 18).translate(0, 1.6, -0.008), at = ball.attributes.position, spots: number[] = [], joints: number[] = [], weights: number[] = [];
    const add = (x: number, y: number, z: number, kind: number) => { spots.push(x / 2, y / 2, z / 2, (kind * 5400 + 100) / 32767); joints.push(5, 0, 0, 0); weights.push(1, 0, 0, 0); };
    for (let i = 0; i < at.count; i++) add(at.getX(i), at.getY(i), at.getZ(i), 2);
    add(-0.03, 1.588, 0.08, 5); add(0.03, 1.588, 0.08, 5);
    return new BufferGeometry().setAttribute('spot', new Float32BufferAttribute(spots, 4)).setAttribute('joint', new Float32BufferAttribute(joints, 4)).setAttribute('weight', new Float32BufferAttribute(weights, 4));
  };
  it('goes round the head it is made for, above the eyes, and never through it', () => {
    const shape = head(0.105), { geometry, starts, sizes, fits } = hats(shape, [shape.attributes.spot.count], 2), at = geometry.attributes.lay;
    expect(fits).toEqual([true]); expect(starts).toHaveLength(HATS); expect(starts[1]).toBe(sizes[0]);
    let front = 9, inside = 0; for (let i = 0; i < at.count; i++) { if (Math.hypot(at.getX(i), at.getY(i) - 1.6, at.getZ(i) + 0.008) < 0.1) inside++; if (at.getZ(i) > 0.07) front = Math.min(front, at.getY(i)); }
    expect(inside).toBe(0); expect(front).toBeGreaterThan(1.6);
  });
  it('stays off big hair', () => { const shape = head(0.17); expect(hats(shape, [shape.attributes.spot.count], 2).fits).toEqual([false]); });
});

describe('the busker', () => {
  it('gives the busker a set between every two light shows that everybody works out alike', () => {
    const sung = new Set<number>(); let lines = 0;
    for (let n = 0; n < 168; n++) {
      const set = programme(n), end = set.at(-1)!; let at = LONG;
      for (const turn of set) { expect(turn.at).toBeGreaterThanOrEqual(at); at = turn.at + turn.long; }
      expect(end.at + end.long).toBeLessThan(EVERY);
      const song = set.findIndex(({ song }) => song >= 0); expect(set.filter(({ song }) => song >= 0)).toHaveLength(1); sung.add(set[song].song);
      // He says something before every song and after it.
      expect(song).toBeGreaterThan(0); expect(set.length - 1).toBeGreaterThan(song); lines += set.length - 1;
    }
    expect(sung.size).toBe(SONGS.length); expect(lines / 168).toBeGreaterThan(3);
    const now = 7 * EVERY * 1000, { into, turn } = gig(now + 100_000); expect(into).toBeCloseTo(100); expect(turn!.song).toBe(7); expect(gig(now + 10_000).turn).toBeNull();
    expect(beats(turn!, SONGS[7][3] + 60)).toBeCloseTo(SONGS[7][2]);
  });
  it('cuts a song into pieces that overlap, from whole frames', () => {
    const frames = PIECE * 2 + 50, file = new ArrayBuffer(frames * FRAME), [first, second, last] = [0, 1, 2].map(n => piece(file, n));
    expect(first.from).toBe(0); expect(first.data.byteLength).toBe((PIECE + SPARE) * FRAME);
    expect(second.from).toBeCloseTo((PIECE - SPARE) * SECONDS); expect(second.data.byteLength).toBe((PIECE + 2 * SPARE) * FRAME);
    expect(last.data.byteLength).toBe((50 + SPARE) * FRAME); expect(piece(file, 3).data.byteLength).toBe(0);
  });
  it('sings well away from the music stand and from every corner, and nobody walks through him', () => {
    expect(Math.hypot(BUSKER.x - STAND.x, BUSKER.z - STAND.z)).toBeGreaterThan(30);
    expect(corners.every(corner => Math.hypot(corner.x - BUSKER.x, corner.z - BUSKER.z) > BUSKER.room + 3.5 * corner.s)).toBe(true);
    const [x, z] = settle(BUSKER.x + 0.4, BUSKER.z, corners); expect(Math.hypot(x - BUSKER.x, z - BUSKER.z)).toBeCloseTo(BUSKER.room);
  });
});

describe('the street performers', () => {
  it('are far apart, clear of every stage, and never in each other\'s ear', () => {
    const file = gunzipSync(readFileSync('public/square/world.bin.gz')), { head } = open<{ lamps: [number, number][] }>(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
    const all = [STAND, BUSKER, FLOOR, REVUE, ...Object.values(ACTS)], stages = [[-2.6, -6, 1.42], [15, -11, 1.05], [-18.5, -13, 1.05], [7, -26, 1], [-10.5, -29, 1], [27, -25, 1], [-31, -27, 1], [21, 5, 0.95]];
    for (const one of all) {
      for (const other of all) if (other !== one) expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeGreaterThan(17);
      for (const [x, z, s] of stages) expect(Math.hypot(one.x - x, one.z - z) - one.room - 3.5 * s).toBeGreaterThan(1.5);
      // Whoever sits on a bench still has their spot, and no lamp stands in the way.
      for (const { spot: [x, z] } of seats(BENCHES, [])) expect(Math.hypot(one.x - x, one.z - z)).toBeGreaterThan(one.room + 0.5);
      for (const [x, z] of head.lamps) expect(Math.hypot(one.x - x, one.z - z)).toBeGreaterThan(one.room + 0.5);
      expect(Math.hypot(one.x - 2, one.z - 11)).toBeGreaterThan(one.room + 6);
      expect(Math.hypot(one.x / (ground.rx - one.room), (one.z - ground.z) / (ground.rz - one.room))).toBeLessThan(1.01);
    }
    expect(carries(Math.hypot(STAND.x - BUSKER.x, STAND.z - BUSKER.z) / 2)).toBeLessThan(0.04);
  });
  it('have room of their own, that nobody walks through', () => {
    for (const { x, z, room } of [...Object.values(ACTS), FLOOR, REVUE]) {
      const [ax, az] = settle(x + 0.1, z, corners);
      expect(Math.hypot(ax - x, az - z)).toBeGreaterThanOrEqual(room - 0.001);
      for (const other of [...corners, STAND]) expect(Math.hypot(other.x - x, other.z - z)).toBeGreaterThan(room + 1.5);
    }
  });
  it('give everybody the same show, over and over', () => {
    const early = conjuring(SHOW * 4 + 20), late = conjuring(SHOW * 6 + 20);
    expect(early.move).toBe('cards'); expect(late.move).toBe('cards'); expect(late.at).toBeCloseTo(early.at);
    expect(conjuring(SHOW * 4 + GONE + 1).away).toBe(true);
    expect(conjuring(SHOW * 4 + BACK + 1)).toMatchObject({ away: false, where: 1 });
    expect(conjuring(SHOW * 5 - 0.1).where).toBe(0);
  });
  it('have a second show in between, and never the same pose or the same silence for long', () => {
    const first = new Set<string>(), second = new Set<string>(); for (let t = 0; t < SHOW; t += 0.5) { first.add(conjuring(SHOW * 4 + t).move); second.add(conjuring(SHOW * 5 + t).move); expect(conjuring(SHOW * 5 + t)).toMatchObject({ away: false, where: 0 }); }
    for (const move of ['silks', 'lift']) { expect(first).not.toContain(move); expect(second).toContain(move); } expect(conjuring(SHOW * 5 + 35).tricks).toMatchObject({ orb: null, fire: 3 });
    expect(new Set(Array.from({ length: 5 }, (_, i) => standing(STIR * i + 20).move)).size).toBe(5); const acts = MIME.map(([, move]) => move); expect(new Set(acts).size).toBeGreaterThan(17); for (const act of MIMED) expect(acts).toContain(act);
    for (let t = 0; t < 10; t += 0.1) expect(rising(t)).toBeLessThan(1.1); expect(rising(0)).toBe(0); expect(rising(9.9)).toBeCloseTo(0);
  });
  it('cry other news every round, one piece at a time', () => {
    const told = new Set<string>(); for (let k = 0; k < 3; k++) { const { cues } = crying(NEWS * (30 + k)); for (const [i, [at, name]] of cues.entries()) { expect(name.startsWith('fx-') || name in LINES).toBe(true); if (i) expect(at).toBeGreaterThan(cues[i - 1][0]); if (i > 1) { expect(at - cues[i - 1][0]).toBeGreaterThan(cues[i - 1][1] in LINES ? reading(cues[i - 1][1]) - 1 : 0); told.add(name); } } }
    expect(told).toEqual(new Set(TALES)); expect(crying(NEWS * 8 + 1).move).toBe('ring');
  });
  it('juggle without dropping anything: every ball is in a hand or in the air, and goes smoothly from one to the other', () => {
    for (const turn of TURNS) for (let i = 0; i < turn.many; i++) {
      let was: number[] | null = null, top = 0;
      for (let t = turn.from + turn.many * TOSS; t < turn.to - turn.many * TOSS; t += 0.02) {
        const one = flying(i, turn, t); expect(one).not.toBeNull(); const { at } = one!; if (was) expect(Math.hypot(at[0] - was[0], at[1] - was[1], at[2] - was[2])).toBeLessThan(0.2); was = at; top = Math.max(top, at[1]); expect(at[1]).toBeGreaterThan(0.9);
      }
      expect(top).toBeGreaterThan(1.6); expect(top).toBeLessThan(4.6);
    }
    for (const { from, to } of TURNS) { expect(juggling(ACT * 9 + from + 1).move).toBe('toss'); expect(juggling(ACT * 9 + from + 1).turn?.from).toBe(from); expect(juggling(ACT * 9 + to + 2.5).turn?.from).not.toBe(from); } for (const [, name] of juggling(0).cues) expect(name.startsWith('fx-') || name in LINES).toBe(true);
  });
  it('never say a line with the recording of somebody else', () => {
    // The busker thanks people with the first three.
    const names = [LINES, WORDS, PATTER, BANTER].flatMap(lines => Object.keys(lines)).concat('b1', 'b2', 'b3'); expect(new Set(names).size).toBe(names.length);
  });
  it('have a recording for every line', () => { for (const name of [LINES, WORDS, PATTER, BANTER].flatMap(lines => Object.keys(lines))) expect(existsSync(`public/square/acts/${name}.mp3`), name).toBe(true); });
  it('have a fortune for everybody', () => { for (let i = 1; i <= 12; i++) expect(LINES[`p${i}`].length).toBeGreaterThan(20); });
  it('only say what is written down', () => {
    for (const round of [0, 1, 2, 3]) for (const [, name] of conjuring(SHOW * round).cues) expect(name.startsWith('fx-') || name in LINES).toBe(true);
  });
  it('bring the statue to life for a tip, longer for a big one, and back again', () => {
    const lasts = (big: boolean) => { let t = 0; while (thanks(t, big)) t += 0.1; return t; };
    expect(thanks(1, false)?.move).toBe('wave'); expect(thanks(6, true)?.move).toBe('dance');
    expect(new Set([0, 1, 2].map(which => thanks(6, true, which)?.move)).size).toBe(3);
    expect(lasts(true)).toBeGreaterThan(lasts(false) + 5); expect(lasts(true)).toBeLessThan(20);
  });
  it('climb on the spot, with a foot near the ground all the time', () => {
    const poses = new Float32Array(CLIMB.poses * 28 * 8); climbing(poses, 2, 0);
    for (let i = 0; i < CLIMB.poses; i++) {
      const point = (joint: number, spot: [number, number, number]) => { const o = (i * 28 + joint) * 8; return new Vector3(...spot).applyQuaternion(new Quaternion().fromArray(poses, o)).add(new Vector3().fromArray(poses, o + 4).multiplyScalar(2)); };
      const hips = point(0, [0, 0.98, 0]), low = Math.min(point(16, [0.16, 0, 0.14]).y, point(27, [-0.16, 0, 0.14]).y);
      expect(Math.hypot(hips.x, hips.z)).toBeLessThan(0.3); expect(low).toBeGreaterThan(-0.02); expect(low).toBeLessThan(0.12);
    }
  });
});

describe('the food stalls', () => {
  const all = Object.values(STALLS);
  it('stand inside the kerb, clear of benches, lamps and everybody else', () => {
    const file = gunzipSync(readFileSync('public/square/world.bin.gz')), { head } = open<{ lamps: [number, number][] }>(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
    const others = [...Object.values(ACTS), FLOOR, { ...STAND, room: 3 }];
    for (const one of all) {
      expect(Math.hypot(one.x / ground.rx, (one.z - ground.z) / ground.rz)).toBeLessThan(0.96);
      for (const { spot: [x, z] } of seats(BENCHES, [])) expect(Math.hypot(one.x - x, one.z - z)).toBeGreaterThan(one.room + 0.5);
      for (const lamp of head.lamps) expect(Math.hypot(one.x - lamp[0], one.z - lamp[1])).toBeGreaterThan(one.room + 0.2);
      for (const other of others) expect(Math.hypot(other.x - one.x, other.z - one.z)).toBeGreaterThan(one.room + other.room + 3);
      for (const other of all) if (other !== one) expect(Math.hypot(other.x - one.x, other.z - one.z)).toBeGreaterThan(17);
      // You can walk up close enough to be served, and the counter faces you.
      const [x, z] = settle(one.x + Math.sin(inward(one)) * 0.5, one.z + Math.cos(inward(one)) * 0.5, []), to = Math.hypot(x - one.x, z - one.z), face = inward(one); expect(to).toBeLessThan(one.room + 2.3);
      expect(Math.sin(face) * (x - one.x) / to + Math.cos(face) * (z - one.z) / to).toBeGreaterThan(0.85);
    }
  });
  it('serve whoever comes up, once, and hand out cups at the chocolate', () => {
    const cast: number[] = [], cups: number[] = [], lines: string[] = [], people = { cast: (n: number) => { cast.push(n); }, direct: () => {}, treat: (n: number) => { cups.push(n); } } as unknown as Parameters<typeof sellers>[0];
    const shop = sellers(people), { x, z } = STALLS.cocoa; expect(cast).toEqual([SELLERS, SELLERS + 1, SELLERS + 2]);
    for (let s = 0; s < 20; s++) shop.step((47 * 1000 + 8 + s) * 1000, line => { lines.push(line); }, { n: 5, x: x - 2, z: z - 2 });
    expect(cups).toEqual([5]); expect(lines.filter(line => /^h[2-5]$/.test(line))).toHaveLength(1); for (const line of lines) expect(line in PATTER).toBe(true);
    shop.step(1e6, undefined, { n: 5, x: STALLS.doughnuts.x - 2, z: STALLS.doughnuts.z }); expect(cups).toHaveLength(1);
  });
});

describe('the chess tables', () => {
  it('play real games: every move is one that piece can make, and both end with the king caught', () => {
    const reaches = (state: State, who: number, [tf, tr]: [number, number]) => {
      const { kind, black } = MEN[who], [f, r] = state[who], df = tf - f, dr = tr - r, a = Math.abs(df), b = Math.abs(dr), at = (x: number, y: number) => state.findIndex(one => one[0] === x && one[1] === y), there = at(tf, tr);
      if (f > 7 || !a && !b || there >= 0 && MEN[there].black === black) return false; const clear = () => { for (let i = 1; i < Math.max(a, b); i++) if (at(f + Math.sign(df) * i, r + Math.sign(dr) * i) >= 0) return false; return true; };
      if (kind === 'n') return a * b === 2; if (kind === 'k') return Math.max(a, b) === 1; if (kind === 'p') { const on = black ? -1 : 1; return a === 1 ? dr === on && there >= 0 : !a && there < 0 && (dr === on || dr === 2 * on && r === (black ? 6 : 1) && clear()); }
      return (kind !== 'b' && a * b === 0 || kind !== 'r' && a === b) && clear();
    }, hit = (state: State, black: boolean) => { const king = state[black ? 20 : 4]; return state.some((_, i) => MEN[i].black !== black && reaches(state, i, king)); };
    GAMES.forEach((moves, game) => {
      expect(states[game]).toHaveLength(moves.length + 1);
      moves.forEach(([f, r, tf, tr], ply) => {
        const before = states[game][ply], who = before.findIndex(at => at[0] === f && at[1] === r); expect(MEN[who].black).toBe(ply % 2 === 1);
        if (MEN[who].kind !== 'k' || Math.abs(tf - f) !== 2) expect(reaches(before, who, [tf, tr])).toBe(true); expect(hit(states[game][ply + 1], ply % 2 === 1)).toBe(false);
        expect(new Set(states[game][ply + 1].map((at, i) => at[0] === 9 ? `${at} ${i > 15}` : `${at}`)).size).toBe(32);
      });
      // Mate: whatever black does, the king is still attacked.
      const end = states[game][moves.length]; expect(hit(end, true)).toBe(true);
      for (let i = 16; i < 32; i++) for (let f = 0; f < 8; f++) for (let r = 0; r < 8; r++) if (reaches(end, i, [f, r])) expect(hit(end.map((at, k): [number, number] => k === i ? [f, r] : at[0] === f && at[1] === r ? [9, 20] : at), true)).toBe(true);
    });
  });
  it('have room, and go by the clock', () => {
    const file = gunzipSync(readFileSync('public/square/world.bin.gz')), { head } = open<{ lamps: [number, number][] }>(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
    for (const other of [STAND, BUSKER, FLOOR, ...Object.values(ACTS), ...Object.values(STALLS)]) expect(Math.hypot(other.x - CHESS.x, other.z - CHESS.z)).toBeGreaterThan(13);
    for (const [x, z] of head.lamps) expect(Math.hypot(CHESS.x - x, CHESS.z - z)).toBeGreaterThan(CHESS.room + 0.3);
    for (const table of [0, 1]) { const long = GAMES[table].length * PACE + AFTER, s = long * 9 - table * 97; expect(playing(table, s + 1)).toMatchObject({ ply: 0, over: false }); expect(playing(table, s + PACE * 3 + 1).ply).toBe(3); expect(playing(table, s + long - 1).over).toBe(true); }
  });
});

describe('the regulars', () => {
  type Told = { n: number; line: string; away: number };
  const walk = (you: (t: number) => { x: number; z: number; still: boolean } | null, long: number) => {
    let seed = 7; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647, people = new Map<number, unknown>(), at = new Map<number, [number, number]>(), told: Told[] = [], where: [number, number][] = []; let t = 0, fastest = 0;
    const crowd = { people, add: (n: number) => people.set(n, 1), emote: () => {}, talk: () => {}, move: (n: number, [x, z]: number[]) => { const was = at.get(n); if (was) fastest = Math.max(fastest, Math.hypot(x - was[0], z - was[1]) * 30); at.set(n, [x, z]); where.push([x, z]); } };
    const all = folk(crowd as never, corners, true, dice), noon = new Date(2026, 11, 31, 12).getTime();
    for (; t < long; t += 1 / 30) all.step(1 / 30, noon, you(t), (line, x, _y, z) => { const me = you(t)!; told.push({ n: 'rdca'.indexOf(line[0]), line, away: Math.hypot(me.x - x, me.z - z) }); });
    return { told, where, fastest };
  };
  it('come up to you one at a time, wish you a happy new year first, and leave you be in between', () => {
    const { told, fastest } = walk(() => ({ x: 3, z: 6, still: true }), 240);
    expect(told.length).toBeGreaterThan(4); expect(told.length).toBeLessThan(16); expect(new Set(told.map(({ n }) => n)).size).toBeGreaterThan(2);
    for (const { away } of told) { expect(away).toBeGreaterThan(1.2); expect(away).toBeLessThan(2.2); }
    for (const who of new Set(told.map(({ n }) => n))) expect(told.find(({ n }) => n === who)!.line.slice(1)).toBe('1');
    expect(fastest).toBeLessThan(2.4);
  });
  it('keep off the stages and stay on the square, also with nobody there', () => {
    const { told, where } = walk(() => null, 300); expect(told).toEqual([]);
    for (const [x, z] of where) {
      for (const { x: ax, z: az, room } of [STAND, FOUNTAIN, ...Object.values(ACTS)]) expect(Math.hypot(x - ax, z - az)).toBeGreaterThan(room - 0.01);
      expect(Math.hypot(x / ground.rx, (z - ground.z) / ground.rz)).toBeLessThan(1);
    }
    // They get about.
    expect(new Set(where.map(([x, z]) => `${Math.round(x / 4)},${Math.round(z / 4)}`)).size).toBeGreaterThan(12);
  });
  it('only say what is true that day', () => {
    const day = (month: number, date: number) => fitting(Object.keys(WORDS), new Date(2027, month, date, 12).getTime(), true);
    expect(day(11, 31)).toContain('r1'); expect(day(11, 31)).toContain('c4'); expect(day(0, 1)).toContain('r1'); expect(day(0, 1)).not.toContain('c4'); expect(day(5, 5)).not.toContain('r1'); expect(day(5, 5)).toContain('r5');
    expect(fitting(['r2', 'r5'], new Date(2027, 5, 5).getTime(), false)).toEqual(['r5']); expect(Object.keys(WORDS).every(line => spoken(line) < 9)).toBe(true); expect(FOLK).toBeGreaterThan(71003);
  });
});

describe('the wishing fountain', () => {
  // The corners as they stand in the square, and the busker's rug.
  const stages = [[-2.6, -6, 1.42], [15, -11, 1.05], [-18.5, -13, 1.05], [7, -26, 1], [-10.5, -29, 1], [27, -25, 1], [-31, -27, 1], [21, 5, 0.95]];
  it('leaves room to walk past on every side', () => {
    for (const [x, z, s] of stages) expect(Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) - 3.5 * s - FOUNTAIN.room).toBeGreaterThan(1.4);
    for (const { x, z, room } of [STAND, BUSKER, ...Object.values(ACTS)]) expect(Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) - room - FOUNTAIN.room).toBeGreaterThan(3);
    const [x, z] = settle(FOUNTAIN.x + 1, FOUNTAIN.z, []); expect(Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z)).toBeCloseTo(FOUNTAIN.room);
  });
  it('has no street lamp in the water', () => {
    const file = gunzipSync(readFileSync('public/square/world.bin.gz')), { lamps } = open<{ lamps: [number, number][] }>(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer).head;
    for (const [x, z] of lamps) { expect(Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z)).toBeGreaterThan(FOUNTAIN.room + 2); for (const [cx, cz, s] of stages) expect(Math.hypot(x - cx, z - cz)).toBeGreaterThan(3.5 * s); }
  });
  it('takes every coin into the water, on the side it was thrown from', () => {
    for (let i = 0; i < 200; i++) {
      const turn = i * 0.7, x = FOUNTAIN.x + Math.sin(turn) * 7, z = FOUNTAIN.z + Math.cos(turn) * 7, [cx, cz] = drop(x, z), out = Math.hypot(cx - FOUNTAIN.x, cz - FOUNTAIN.z);
      expect(out).toBeLessThan(WATER - 0.2); expect(out).toBeGreaterThan(4.3); expect(Math.hypot(cx - x, cz - z)).toBeLessThan(2.8);
    }
    expect(LEVEL).toBeLessThan(0.6);
  });
  it('stands inside its own wall, near and far, and nothing sticks out over the people', async () => {
    const file = gunzipSync(readFileSync('public/square/world/neptune.bin.gz')), { head, part: cut } = open<Record<'near' | 'far', { points: [number, number, number] }>>(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer), reader = await unpacker();
    for (const { points: [at, length, count] } of [head.near, head.far]) {
      const raw = new ArrayBuffer(count * 12); reader.decodeVertexBuffer(new Uint8Array(raw), count, 12, cut([at, length])); const p = new Int16Array(raw); let out = 0, top = 0;
      for (let i = 0; i < count; i++) { const [x, y, z] = [p[i * 6], p[i * 6 + 1], p[i * 6 + 2]].map(v => v / 32767 * SPAN); if (y > 0) out = Math.max(out, Math.hypot(x, z)); top = Math.max(top, y); }
      expect(out).toBeLessThan(WATER); expect(top).toBeGreaterThan(5); expect(top).toBeLessThan(SPAN - 0.1);
    }
  });
  it('is only heard close by', () => { expect(loud(FOUNTAIN.room)).toBe(1); expect(loud(10)).toBeLessThan(0.35); expect(loud(EARSHOT)).toBe(0); expect(loud(40)).toBe(0); });
});

describe('the dancers', () => {
  const file = gunzipSync(readFileSync('public/square/moves.bin.gz')), data = file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer;
  it('have a dance for every recording between them, and go by the clock', () => {
    const all = [...DANCES, ...SHOWN]; expect(new Set(CREWS.flatMap(({ turns }) => turns.map(([move]) => move)))).toEqual(new Set(all)); expect(DANCERS).toBeGreaterThan(FOLK + 4);
    for (const crew of CREWS) { const seen = new Set<string>(); for (let t = 0; t < crew.round; t += 0.5) seen.add(dancing(crew, crew.round * 9 + t).move); for (const [move] of crew.turns) expect(seen).toContain(move); expect(dancing(crew, crew.round * 3 + 1 - crew.late).move).toBe(crew.turns[0][0]); }
    expect(new Set(CREWS.flatMap(({ bodies }) => bodies)).size).toBe(8); expect(new Set(CREWS.map(({ wears }) => wears)).size).toBe(2);
  });
  it('stand another way for every dance, with room between them, and walk over without bumping into each other', () => {
    for (const { places: PLACES, turns } of CREWS) { expect(PLACES).toHaveLength(turns.length); expect(new Set(PLACES.map(place => JSON.stringify([...place].sort()))).size).toBeGreaterThan(4);
    for (const [k, here] of PLACES.entries()) {
      const next = PLACES[(k + 1) % PLACES.length];
      for (let i = 0; i < 4; i++) { expect(Math.hypot(...here[i])).toBeLessThan(FLOOR.room); expect(Math.hypot(next[i][0] - here[i][0], next[i][1] - here[i][1])).toBeLessThan(4.2); }
      for (let go = 0; go <= 1; go += 0.05) for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) { const at = (n: number) => [0, 1].map(k => here[n][k] + (next[n][k] - here[n][k]) * go), [a, b] = [at(i), at(j)]; expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(0.6); }
    } }
  });
  it('have poses in which feet reach the ground, and hips the bench or the stones', () => {
    const { rows, learn } = lessons(data), poses = new Float32Array(rows * 28 * 8), spans = learn(poses, 2, 0);
    expect(poses.every(Number.isFinite)).toBe(true);
    // Where the ankles are: what a joint does to its own point at rest.
    const ankle = (row: number, joint: number) => { const o = (row * 28 + joint) * 8, [x, y, z, w, , ty] = poses.subarray(o, o + 8), v = [joint === 15 ? 0.1185 : -0.1185, 0.0995, -0.063]; const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return v[1] + w * b + (z * a - x * c) + ty * 2; };
    for (const sex of [0, 1]) for (const move of [...DANCES, ...SHOWN]) { const [from, count, rate] = spans[sex][move]; const most = Math.max(...CREWS.flatMap(({ turns }) => turns.filter(([name]) => name === move).map(([, long]) => long))); if ((SHOWN as readonly string[]).includes(move)) expect(most).toBeLessThan(count / rate); expect(count / rate).toBeGreaterThan(2);
      const lows = Array.from({ length: count }, (_, i) => Math.min(ankle(from + i, 15), ankle(from + i, 26))); expect(Math.min(...lows)).toBeGreaterThan(0.02); expect(lows.sort((a, b) => a - b)[count >> 1]).toBeLessThan(0.2); }
    expect(spans[1].ymca[0] - spans[0].ymca[0]).toBe(rows / 2);
  });
});

describe('sitting on the ground', () => {
  it('is told by the spot, and survives the way over', () => {
    const [x, z] = restful(3.21, -7.4); expect([x, z]).toEqual([3, -7.5]); expect(resting(x, z, 1)).toBe(1); expect(resting(x, z, 2)).toBe(2); expect(resting(x, z, 0)).toBe(0); expect(resting(3.21, -7.4, 1)).toBe(0);
  });
  it('is something some visitors do', () => {
    const rests = new Set<number>(); for (let k = 0; k < 60; k++) for (let t = 0; t < 900; t += 6) { const [px, pz, , move] = stroller(k, corners).at(t); if (resting(px, pz, move)) rests.add(move); } expect(rests).toEqual(new Set([1, 2])); expect(SOLID).toContain(FLOOR);
  });
});

describe('walking somebody along who is heard of five times a second', () => {
  /** Ten seconds of walking in a straight line, each place heard of when `late` says so. Tells how fast they went with every picture, once they were under way. */
  const walk = (late: (i: number) => number, pictures = 1 / 60, quick = 1.9, move = 1) => {
    const way = trail(0, 0), line: Line = { wait: 0.35 }, speeds: number[] = []; let i = 1, free = 0, behind = 0;
    for (let t = 0; t < 14; t += pictures) {
      for (;;) { const at = Math.max(free, i * 0.2 + late(i)); if (i > 50 || at > t) break; free = at; heard(way, line, [0, i * 0.2 * quick, 0, i < 50 ? move : 0], t); i++; }
      const was = way.z; follow(way, line, pictures); if (t > 2.5 && t < 9.6) { speeds.push((way.z - was) / pictures); behind = Math.max(behind, t * quick - way.z); }
    }
    return { way, speeds, behind, slowest: Math.min(...speeds), quickest: Math.max(...speeds) };
  };
  it('keeps one pace, whatever the line does', () => {
    const even = walk(() => 0.05); expect(even.slowest).toBeGreaterThan(1.7); expect(even.quickest).toBeLessThan(2.15);
    // Half a second of nothing now and then, and everything at once after it.
    const phone = walk(i => i % 9 === 0 ? 0.5 : 0.04 + i * 7 % 5 * 0.02); expect(phone.slowest).toBeGreaterThan(0.8); expect(phone.quickest).toBeLessThan(2.9);
    const run = walk(i => i % 9 === 0 ? 0.5 : 0.05, 1 / 30, 4.6, 2); expect(run.slowest).toBeGreaterThan(2.3); expect(run.behind).toBeLessThan(4.6 * 1.3);
  });
  it('ends up exactly where they stopped', () => { for (const late of [() => 0.05, (i: number) => i % 7 ? 0.05 : 0.6]) { const { way } = walk(late); expect(way.z).toBeCloseTo(19, 3); expect(remaining(way)).toBe(0); expect(way.speed).toBe(0); } });
  it('goes on a little by itself when nothing comes, and not for long', () => {
    const way = trail(0, 0), line: Line = { wait: 0.35 }; for (let i = 1; i < 6; i++) heard(way, line, [0, i * 0.38, 0, 1], i * 0.2);
    for (let i = 0; i < 600; i++) follow(way, line, 1 / 60);
    expect(way.z).toBeGreaterThan(1.95); expect(way.z).toBeLessThan(2.7); expect(way.speed).toBe(0);
  });
  it('takes the straight way to a rough place, in the time there is', () => {
    const way = trail(0, 0), line: Line = { wait: 0.35 }; sent(way, 6, 0, 0, 1.3, 6, 2.1); let t = 0; while (remaining(way) > 0.01 && t < 9) { follow(way, line, 1 / 60); t += 1 / 60; }
    expect(t).toBeGreaterThan(2); expect(t).toBeLessThan(3);
  });
});

describe('the camera behind somebody who walks', () => {
  it('stays equally far behind, whether a picture took long or not', () => {
    const at = new Vector3(), from = new Vector3(), to = new Vector3(), lags: number[] = [];
    for (let i = 0; i < 300; i++) { const dt = i % 3 ? 1 / 60 : 1 / 20; from.copy(to); to.x += 4.6 * dt; chase(at, from, to, 10, dt); if (i > 150) lags.push(to.x - at.x); }
    expect(Math.max(...lags) - Math.min(...lags)).toBeLessThan(0.001); expect(lags[0]).toBeCloseTo(0.46, 2);
  });
});

describe('the run', () => {
  /** Two straight legs that swing to and fro from the hip, a little over the ground. */
  const jog = () => {
    const joints = 28, tall = 2, count = 24, poses = new Float32Array(count * joints * 8).map((_, i) => i % 8 === 3 ? 1 : 0);
    for (let i = 0; i < count; i++) for (const [leg, x, ahead] of [[13, 0.081, 0], [24, -0.081, Math.PI]] as const) {
      const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.35 * Math.sin(i / count * Math.PI * 2 + ahead)), hip = new Vector3(x, 0.891, -0.023);
      for (let k = 0; k < 4; k++) { const o = (i * joints + leg + k) * 8; turn.toArray(poses, o); hip.clone().sub(hip.clone().applyQuaternion(turn)).add(new Vector3(0, 0.06, 0)).divideScalar(tall).toArray(poses, o + 4); }
    }
    return { poses, joints, tall, span: [0, count, 30, 0] as [number, number, number, number] };
  };
  it('gets longer steps and comes down to the ground', () => {
    const { poses, joints, tall, span } = jog(), before = grip(poses, joints, tall, span); expect(before.lowest).toBeGreaterThan(0.03);
    const speed = longer(poses, joints, tall, 0, span, 1.5); expect(speed / before.speed).toBeGreaterThan(1.25); expect(speed / before.speed).toBeLessThan(1.75);
    expect(grip(poses, joints, tall, span).lowest).toBeCloseTo(0, 4);
    for (let o = 0; o < poses.length; o += 8) expect(Math.hypot(...poses.subarray(o, o + 4))).toBeCloseTo(1, 4);
  });
});

describe('inside the Town Hall', () => {
  /** The places the server lets people be (SQUARE in riftn-backend src/square/square.engine.ts): west, east, north, south. */
  const allowed = [[-10.2, 10.2, -57.4, -43], [-25.3, -15.4, -63.6, -59.4], [15.4, 25.3, -63.6, -59.4], [-27.5, 28, 35, 63]];
  const kept = (x: number, z: number) => Math.hypot(x / ground.rx, (z - ground.z) / ground.rz) <= 1 || allowed.some(([west, east, north, south]) => x >= west && x <= east && z >= north && z <= south);
  const STEP = 0.2, key = (x: number, z: number) => `${Math.round(x / STEP)},${Math.round(z / STEP)}`;
  /** Everywhere somebody can walk to from a spot, through the doors as well. */
  const walked = (() => {
    const seen = new Map<string, [number, number]>(), next: [number, number][] = [[0, -44]];
    while (next.length) {
      const [x, z] = next.pop()!; if (seen.has(key(x, z)) || !indoors(z) && z > -42.6) continue;
      const door = doorway(x, z); seen.set(key(x, z), [x, z]); if (door) { next.push(door.to); continue; }
      for (const [dx, dz] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) if (stands(x + dx, z + dz)) next.push([x + dx, z + dz]);
    }
    return [...seen.values()];
  })();
  const reach = (x: number, z: number, away: number) => walked.some(([wx, wz]) => Math.hypot(wx - x, wz - z) < away);

  it('turns a spot in the rooms into one on the map and back', () => {
    const [x, z] = onMap(3.2, -17.5), back = inRooms(x, z); expect(back[0]).toBeCloseTo(3.2); expect(back[1]).toBeCloseTo(-17.5); expect(indoors(z)).toBe(true);
  });
  it('lets you walk up the steps, into every room, down to the stage and out on both roofs', () => {
    for (const [x, z] of [[0, -3], [-10.8, -7.3], [9.2, -7.3], [0, -25], [0, -42], [0, -34]] as const) expect(reach(...onMap(x, z), 0.6), `${x},${z}`).toBe(true);
    for (const x of [-24, -17, 17, 24]) expect(reach(x, -61.4, 0.6), `roof ${x}`).toBe(true);
  });
  it('only goes where the server lets people be', () => {
    expect(walked.filter(([x, z]) => !kept(x, z))).toEqual([]); expect(benches().filter(({ x, z }) => !kept(x, z))).toEqual([]);
  });
  it('has every seat within reach, each on a spot of its own', () => {
    const all = benches(); expect(all.length).toBeGreaterThan(120);
    for (const seat of all) { expect(reach(seat.x, seat.z, 5.5), inRooms(seat.x, seat.z).join()).toBe(true); expect(seated(all, ...seat.spot, seat.face)).toBe(seat); expect(resting(...seat.spot, 0)).toBe(0); }
  });
  it('offers the seat you walk up to or stop at, and not the one you walk past', () => {
    const all = benches(), yes = () => true, at = (x: number, z: number, a?: [number, number]) => { const [mx, mz] = onMap(x, z), [wx, wz] = a ? onMap(x + a[0], z + a[1]) : [mx, mz]; return beckons(all, mx, mz, a ? 1.5 : 0.95, yes, a && { x: wx - mx, z: wz - mz }); };
    const rim = all[3], [rx, rz] = inRooms(rim.x, rim.z), [fx, fz] = [Math.sin(rim.face - Math.PI / 2), Math.cos(rim.face - Math.PI / 2)], x = rx + fx * 0.46, z = rz + fz * 0.46;
    expect(at(x, z)).toBe(rim); expect(at(x, z, [-fx, -fz])).toBe(rim);
    const c = Math.cos(1), s = Math.sin(1); expect(at(x, z, [-fx * c + fz * s, -fz * c - fx * s])).not.toBeNull();
    expect(at(x, z, [fz, -fx])).toBeNull(); expect(at(x, z, [-fz, fx])).toBeNull(); expect(at(x, z, [fx, fz])).toBeNull();
    expect(at(rx - fx * 0.9, rz - fz * 0.9, [fx, fz])).toBeNull(); expect(beckons(all, rim.x, rim.z, 0.3, () => false)).toBeNull();
    for (const [px, pz] of [[0, -40], [0, -8], [-10.5, -7.3], [11.9, -3.2]]) expect(at(px, pz), `${px},${pz}`).toBeNull();
  });
  it('has no way out through the chamber walls or from a seat', () => {
    for (let x = -14; x <= 14; x += 0.25) for (let z = -24; z > -52; z -= 0.25) { const at = onMap(x, z); if (stands(...at)) expect(doorway(...at), `${x},${z}`).toBeNull(); }
    for (const { x, z } of benches()) expect(doorway(x, z)).toBeNull();
    for (const [x, z] of [[-11, -32], [11, -32], [-12, -38], [12, -38]] as const) expect(reach(...onMap(x, z), 0.6), `${x},${z}`).toBe(true);
  });
  it('keeps the camera in the hall unless you stand at a side door', () => {
    const near = (x: number, z: number, toX: number, toZ: number) => room(...onMap(x, z), ...onMap(toX, toZ)); expect(near(7, -14, 7.9, -10.9)).toBeLessThan(0.5); expect(near(7, -10.9, 9, -10.9)).toBe(1); expect(near(0, -5, 0, -2)).toBe(1);
  });
  it('never puts the camera behind a wall, however close to it you stand', () => {
    for (const [x, z] of walked.filter(([, z], i) => indoors(z) && i % 7 === 0)) for (let turn = 0; turn < 6.2; turn += 0.5) {
      const share = Math.max(0.16, room(x, z, x + Math.sin(turn) * 4, z + Math.cos(turn) * 4)), at = keepIn(x, z, x + Math.sin(turn) * 4 * share, z + Math.cos(turn) * 4 * share); expect(roomy(...inRooms(...at), 0.05), `${inRooms(x, z)} ${turn}`).toBe(true);
    }
  });
  it('puts you down clear of the door you came through', () => {
    for (const [x, z] of [[0, -56.6], [-15.6, -61.4], [15.6, -61.4], onMap(0, 0.3), onMap(-10.9, -15), onMap(10.9, -15)] as [number, number][]) {
      const door = doorway(x, z); expect(door, `${x},${z}`).not.toBeNull(); expect(stands(...door!.to)).toBe(true); expect(doorway(...door!.to)).toBeNull(); expect(indoors(door!.to[1])).toBe(!indoors(z));
    }
  });
  it('knows how high the floor is', () => {
    expect(footing(0, -44)).toBe(0); expect(footing(0, -55)).toBe(2); expect(footing(20, -61)).toBe(ROOF); expect(footing(...onMap(0, -5))).toBe(0); expect(floor(0, -24)).toBeCloseTo(2.72); expect(floor(0, -39)).toBe(0);
    expect(zone(0, 0)).toBe('square'); expect(zone(0, -50)).toBe('steps');
  });
  it('walks along a wall instead of into it', () => {
    const from = onMap(-7, -7), to = onMap(-7.3, -7.3), [x, z] = slide(...from, ...to); expect(stands(x, z)).toBe(true); expect(inRooms(x, z)[1]).toBeLessThan(-7.05);
  });
  it('finds the boards where they hang', () => {
    const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => { const [ex, ez] = onMap(x, z), [lx, lz] = onMap(tx, tz); return onBoard({ x: ex, y, z: ez }, { x: lx - ex, y: ty - y, z: lz - ez }); };
    expect(look(0, 4, -30, 0, 5, -51)).toBe(true); expect(look(0, 4, -30, 0, 9, -51)).toBe(false); expect(look(-9, 2, -7, -14, 2.3, -7.3)).toBe(true); expect(look(11, 2, -7, 8, 2.5, -7.3)).toBe(true); expect(look(11, 2, -7, 14, 2.5, -7.3)).toBe(false); expect(look(0, 2, -5, 0, 2, -1)).toBe(false);
  });
});

describe('going from one move to another', () => {
  const fresh = (): Blend<string> => ({ now: 'stand', at: 0, pace: 1, was: 'stand', wasAt: 0, wasPace: 1, ease: 1, hurry: false });
  /** How much of every move shows. */
  const shows = ({ now, was, ease }: Blend<string>) => { const all: Record<string, number> = {}; all[now] = mixed(ease); all[was] = (all[was] ?? 0) + 1 - mixed(ease); return all; };
  it('never cuts a move off, however often somebody changes their mind', () => {
    const one = fresh(), moves = ['stand', 'walk', 'run', 'fold', 'wave']; let before = shows(one), seed = 7, wants = 'stand';
    for (let i = 0; i < 20_000; i++) {
      seed = (seed * 16807) % 2147483647; if (seed % 9 === 0) wants = moves[seed % 5];
      if (wants !== one.now) change(one, wants, 0, seed % 2 === 0);
      const now = shows(one); for (const move of moves) expect(Math.abs((now[move] ?? 0) - (before[move] ?? 0))).toBeLessThan(0.1);
      one.ease = Math.min(1, one.ease + 1 / 60 / 0.28); before = shows(one);
    }
  });
  it('turns round half way, and is where they were', () => {
    const one = { ...fresh(), now: 'walk', at: 3, was: 'stand', wasAt: 8, ease: 0.3 }; expect(change(one, 'stand', 0, true)).toBe('back'); expect(one).toMatchObject({ now: 'stand', at: 8, was: 'walk', wasAt: 3, ease: 0.7 });
    const other = { ...fresh(), now: 'walk', was: 'stand', ease: 0.3 }; expect(change(other, 'wave', 0, true)).toBeNull(); expect(other).toMatchObject({ now: 'walk', hurry: true }); other.ease = 1; expect(change(other, 'wave', 0, true)).toBe('new'); expect(other).toMatchObject({ now: 'wave', was: 'walk', ease: 0 });
  });
  it('stays in the last pose of what is over', () => { expect(last(1, 30, 15)).toBeCloseTo(2 - 1 / 15); expect(last(5, 30, 15)).toBeCloseTo(6 - 1 / 15); expect(last(1.99, 30, 15)).toBeCloseTo(4 - 1 / 15); });
  it('shows both moves near and far, in shadows and on hats', () => { for (const code of [stood(false), stood(true), stood(true, false)]) { expect(code).toContain('1. - a.w, inside'); expect(code).toContain('posed(b.xy, b.z, a.w, inside'); } });
});

describe('visitors who come to a spot where people lie', () => {
  it('do not lie down while they still walk', () => {
    const corners = [{ x: 0, z: 0, s: 1, tint: '#fff' }]; let rested = 0;
    for (let k = 0; k < 40; k++) {
      const one = stroller(k, corners), way = { x: NaN, z: NaN }; let was = 0, down = 0;
      for (let t = 0; t < 400; t += 1 / 30) {
        const [x, z, , move] = one.at(t), rest = resting(x, z, move, way); way.x = x; way.z = z;
        if (rest) down++; else { if (was) { expect(down, `visitor ${k} at ${t}`).toBeGreaterThan(60); rested++; } down = 0; } was = rest;
      }
    }
    expect(rested).toBeGreaterThan(5);
  });
});

describe('quick dances', () => {
  it('get a pose between every two, on a smooth line', () => {
    const turn = (a: number) => [0, 0, Math.sin(a / 2) * 1000, Math.cos(a / 2) * 1000, a, 0, 0], way = (i: number) => Math.sin(i * 0.7) * 1.2, from = Array.from({ length: 12 }, (_, i) => turn(way(i))).flat();
    // The other way of writing the same turn makes no difference.
    for (let k = 21; k < 25; k++) from[k] *= -1;
    const into = new Float32Array(from.length * 2); between(from, into, 1, true, true);
    for (let i = 1; i < 10; i++) { expect(Array.from(into.subarray(i * 14, i * 14 + 7))).toEqual(from.slice(i * 7, i * 7 + 7).map(Math.fround)); const [, , z, w, x] = into.subarray(i * 14 + 7); expect(Math.abs(2 * Math.atan(z / w) - way(i + 0.5))).toBeLessThan(0.03); expect(Math.abs(x - way(i + 0.5))).toBeLessThan(0.02); }
  });
});
