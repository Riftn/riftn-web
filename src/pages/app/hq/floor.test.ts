import { describe, expect, it } from 'vitest';
import { beside, desks, lounge, nearby, plants, route, walkable } from './floor';

const arrival = { x: 1.2, z: 5.6 };

describe('HQ navigation', () => {
  it('opens on a clear floor with nobody in the way', () => {
    expect(walkable(arrival.x, arrival.z)).toBe(true);
    expect(nearby(arrival.x, arrival.z)).toBe(-1);
  });
  it('lets a visitor reach the front of every desk on foot', () => {
    desks.forEach((desk, i) => {
      const spot = beside(i, -1.45, 1.75);
      expect(walkable(desk.x, desk.z)).toBe(false);
      expect(walkable(spot.x, spot.z)).toBe(true);
      expect(nearby(spot.x, spot.z)).toBe(i);
      expect(route(arrival, spot).at(-1)).toMatchObject(spot);
    });
  });
  it('blocks the windows, plants, sofa and coffee table', () => {
    for (const side of [-1, 1]) {
      expect(walkable(side * 13, 0)).toBe(false);
      expect(walkable(0, side * 9.5)).toBe(false);
    }
    for (const { x, z } of plants) expect(walkable(x, z)).toBe(false);
    expect(walkable(lounge.x, lounge.z)).toBe(false);
    expect(walkable(lounge.x, lounge.z - 2.6)).toBe(false);
  });
  it('walks around the lounge instead of through it', () => {
    const path = route(arrival, { x: 1.1, z: -3.2 });
    expect(path.length).toBeGreaterThan(1);
    let from = arrival;
    for (const to of path) {
      for (let k = 0; k <= 20; k++) expect(walkable(from.x + (to.x - from.x) * k / 20, from.z + (to.z - from.z) * k / 20)).toBe(true);
      from = to;
    }
    expect(route(arrival, desks[0])).toEqual([]);
  });
});
