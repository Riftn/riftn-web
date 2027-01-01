import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { follow, heard, trail } from './follow';
import { open } from './files';
import { ACTS, BENCHES, BUSKER, CHESS, DOCKS, FLOOR, heading, out, resting, REVUE, settle, STALLS, STAND } from './ground';
import { leave, around, BACK, leaning, RIDING, TOP, wheels } from './ride';
import { near, type Pose } from './wire';

const STEP = 1 / 60, corners = [[-2.6, -6, 1.42], [15, -11, 1.05], [-18.5, -13, 1.05], [7, -26, 1], [-10.5, -29, 1], [27, -25, 1], [-31, -27, 1], [21, 5, 0.95]].map(([x, z, s]) => ({ x, z, s, tint: '#fff' }));
/** Rides for a while with the stick held one way, the camera staying where it is. */
const ride = (seconds: number, ahead: number, side: number, scooter = wheels(), from = { x: 0, z: 0, face: Math.PI }) => {
  const at = { ...from }; for (let t = 0; t < seconds; t += STEP) { at.face = scooter.step(ahead, side, 0, at.face, STEP); at.x += Math.sin(at.face) * scooter.speed * STEP; at.z += Math.cos(at.face) * scooter.speed * STEP; } return { ...at, scooter };
};

describe('riding a scooter', () => {
  it('gets to its top speed in a few seconds, ahead of the camera, and rolls to a stop on its own', () => {
    const gone = ride(3, 1, 0); expect(gone.scooter.speed).toBeCloseTo(TOP, 1); expect(gone.z).toBeLessThan(-10); expect(Math.abs(gone.x)).toBeLessThan(0.01);
    const after = ride(3, 0, 0, gone.scooter, gone); expect(after.scooter.speed).toBe(0); expect(Math.hypot(after.x - gone.x, after.z - gone.z)).toBeLessThan(6.5);
  });
  it('turns the way you push, in a wider bend the quicker it is, and never on the spot by a jerk', () => {
    const right = ride(2, 0, 1); expect(right.x).toBeGreaterThan(1); expect(Math.abs(around(right.face - Math.PI / 2))).toBeLessThan(0.1); expect(ride(2, 0, -1).x).toBeCloseTo(-right.x, 5);
    const scooter = wheels(); ride(3, 1, 0, scooter); let face = Math.PI, most = 0; for (let i = 0; i < 60; i++) { const next = scooter.step(0, 1, 0, face, STEP); most = Math.max(most, Math.abs(around(next - face)) / STEP); face = next; } expect(most).toBeLessThan(3.5);
  });
  it('brakes when you pull back, and then backs up slowly without turning round', () => {
    const { scooter } = ride(3, 1, 0); ride(0.8, -1, 0, scooter); expect(scooter.speed).toBeLessThanOrEqual(0);
    const back = ride(3, -1, 0); expect(back.scooter.speed).toBe(-BACK); expect(back.face).toBe(Math.PI); expect(back.z).toBeGreaterThan(1.5);
  });
  it('loses its speed against something it cannot go through', () => {
    const { scooter } = ride(3, 1, 0); scooter.held(0); expect(scooter.speed).toBeLessThan(0.5);
  });
  it('leans into the bend, and no further than it can', () => {
    expect(leaning(5, 1)).toBeGreaterThan(0.3); expect(leaning(5, -1)).toBeLessThan(-0.3); expect(leaning(7, 50)).toBe(1); expect(leaning(0, 3)).toBe(0);
  });
});

describe('a scooter on the wire', () => {
  it('is a third way to move, next to any emote, and never somebody who sits down', () => {
    const bytes = new Uint8Array(8), data = new DataView(bytes.buffer); data.setUint16(0, 7, true); data.setUint16(2, 64 * 50, true); data.setUint16(4, 64 * 50, true); bytes[7] = RIDING | 2 << 2;
    const [{ pose, emote }] = near(btoa(String.fromCharCode(...bytes))); expect(pose[3]).toBe(RIDING); expect(emote).toBe(2);
    expect(resting(1, 1.5, RIDING)).toBe(0); expect(resting(1, 1.5, 1)).toBe(1); expect(resting(1, 1.5, 2)).toBe(2);
  });
  it('is followed at its own speed, evenly, and ends where it stopped', () => {
    for (const bumpy of [0, 0.12]) {
      const way = trail(0, 0), line = { wait: 0.35 }, steps: number[] = []; let said = 0, last = 0;
      const where = (t: number): Pose => { const far = t < 1.5 ? t * t / 3 * TOP : Math.min((t - 0.75) * TOP, 30); return [far, 0, Math.PI / 2, RIDING]; };
      for (let t = 0; t < 9; t += STEP) { if (t >= said) { heard(way, line, where(t), t); said = t + 0.2 + bumpy * Math.sin(t * 9); } follow(way, line, STEP); if (t > 2.5 && t < 4) steps.push((way.x - last) / STEP); last = way.x; }
      expect(way.x).toBeCloseTo(30, 1); expect(Math.min(...steps)).toBeGreaterThan(TOP * 0.6); expect(Math.max(...steps)).toBeLessThan(TOP * 1.45);
    }
  });
});

describe('the scooter racks', () => {
  it('sends you off so that the camera behind you is clear of the sign', () => {
    for (const { x, z } of DOCKS) for (let turn = 0; turn < 6.28; turn += 0.3) for (const off of [2.5, 4]) {
      const at = [x + Math.sin(turn) * off, z + Math.cos(turn) * off] as const, way = leave(...at)!;
      for (let back = 0; back < 6; back += 0.25) expect(Math.hypot(at[0] - Math.sin(way) * back - x, at[1] - Math.cos(way) * back - z)).toBeGreaterThan(1.9);
    }
    expect(leave(20, 10)).toBe(null);
  });

  const file = gunzipSync(readFileSync('public/square/world.bin.gz')), { head } = open<{ lamps: [number, number][]; trees: number[][] }>(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
  it('stand in the open, clear of everything else', () => {
    for (const dock of DOCKS) {
      expect(out(dock.x, dock.z)).toBeLessThan(0.9);
      for (const { x, z, s } of corners) expect(Math.hypot(dock.x - x, dock.z - z) - dock.room - 3.5 * s).toBeGreaterThan(1.5);
      for (const one of [STAND, BUSKER, FLOOR, REVUE, CHESS, ...Object.values(ACTS), ...Object.values(STALLS), ...BENCHES.map(([x, z]) => ({ x, z, room: 1.3 }))]) expect(Math.hypot(dock.x - one.x, dock.z - one.z) - dock.room - one.room).toBeGreaterThan(1.5);
      for (const [x, z] of [...head.lamps, ...head.trees.map(([x, , z]) => [x, z])]) expect(Math.hypot(dock.x - x, dock.z - z)).toBeGreaterThan(dock.room + 0.5);
      const turn = heading(dock), [x, z] = settle(dock.x + Math.sin(turn) * 3, dock.z + Math.cos(turn) * 3, corners); expect(Math.hypot(x - dock.x, z - dock.z)).toBeCloseTo(3, 5);
    }
  });
});
