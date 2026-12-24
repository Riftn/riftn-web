import { describe, expect, it } from 'vitest';
import { advance, directions, nextStep, orient, placeGift, steer, swipe, takeOff, type Flight } from './flight';

const { up, down, left, right } = directions;

describe('Santa Dash', () => {
  it('previews a buffered turn across the seam without consuming it', () => {
    const g = takeOff(false);
    g.body = [[1, 0], [0, 0], [0, 22], [1, 22]];
    steer(g, up);
    expect(nextStep(g)).toMatchObject({ head: [1, 22], tangled: false });
    expect(g.queue).toEqual([up]);
    g.body.push([2, 22]);
    expect(nextStep(g).tangled).toBe(true);
    expect(advance(g)).toBe('crash');
  });

  it('starts with a reachable gift and awards exactly one point and one sack', () => {
    for (const wide of [true, false]) for (const dir of [up, down, left, right]) {
      const flight = takeOff(wide, dir);
      for (let i = 0; i < 3; i++) expect(advance(flight)).toBe('move');
      expect(advance(flight)).toBe('gift');
      expect(flight.score).toBe(1);
      expect(flight.body).toHaveLength(4);
      expect(flight.body).not.toContainEqual(flight.gift);
    }
  });

  it('uses the dominant swipe axis and checks reversals against queued turns', () => {
    expect(swipe(-9, 10)).toBeNull();
    expect(swipe(12, -20)).toEqual(up);
    expect(swipe(-31, 23)).toEqual(left);
    const g = takeOff(false);
    for (const dir of [left, up, down, up, left, down]) steer(g, dir);
    expect(g.queue).toEqual([up, left]);
    advance(g);
    advance(g);
    expect(g.body[0]).toEqual([5, 10]);
  });

  it('wraps on both axes and preserves a complete run across rotations', () => {
    const g = takeOff(true);
    g.body = [[0, 0], [1, 0], [2, 0]];
    g.dir = left;
    advance(g);
    expect(g.body[0]).toEqual([22, 0]);
    steer(g, up);
    advance(g);
    expect(g.body[0]).toEqual([22, 12]);
    steer(g, left);
    const before = JSON.stringify(g);
    expect(orient(g, false)).toBe(true);
    expect(g.body[0]).toEqual([12, 0]);
    expect(orient(g, false)).toBe(false);
    orient(g, true);
    expect(JSON.stringify(g)).toBe(before);
  });

  const loop = (): Flight => ({
    ...takeOff(true), body: [[2, 1], [2, 2], [1, 2], [1, 1], [1, 0]], dir: left,
  });

  it('can turn onto the vacating tail, but crashes into a solid sack', () => {
    const g = loop();
    expect(advance(g)).toBe('crash');
    g.body.pop();
    expect(advance(g)).toBe('move');
  });

  it('earns a single shield every five gifts and sheds the crossed tail on impact', () => {
    const g = takeOff(true);
    for (let n = 1; n <= 5; n++) {
      g.gift = [g.body[0][0] + 1, g.body[0][1]];
      expect(advance(g)).toBe(n < 5 ? 'gift' : 'star');
    }
    expect(g.shield).toBe(true);
    Object.assign(g, { body: loop().body, dir: left, gift: [7, 8] });
    expect(advance(g)).toBe('save');
    expect(g.body).toEqual([[1, 1], [2, 1], [2, 2], [1, 2]]);
    expect(g.shield).toBe(false);
    expect(g.score).toBe(5);
    expect(g.gift).toEqual([7, 8]);
  });

  it('uses the last free cell even near the head and lets a full board win', () => {
    const g = { ...takeOff(true), cols: 2, rows: 2 };
    g.body = [[0, 0], [0, 1], [1, 1]];
    g.gift = placeGift(g);
    expect(g.gift).toEqual([1, 0]);
    expect(advance(g)).toBe('win');
    expect(g.gift).toBeNull();
    expect(g.score).toBe(1);
  });
});
