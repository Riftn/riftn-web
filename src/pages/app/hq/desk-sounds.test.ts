import { describe, expect, it } from 'vitest';
import { hearing } from './desk-sounds';

const desk = { x: 0, z: 0 };
describe('how a desk sounds', () => {
  it('gets louder as you walk up and is silent from across the room', () => {
    const steps = [8, 6, 4, 2, 1].map(z => hearing({ x: 0, z, turn: 0 }, desk));
    expect(steps[0]).toMatchObject({ near: 0, wide: 0 });
    for (let i = 1; i < steps.length; i++) expect(steps[i].wide).toBeGreaterThan(steps[i - 1].wide);
    expect(steps[1].near).toBe(0);
    expect(steps[4].near).toBe(1);
  });
  it('comes from the side the desk is on, whichever way you face', () => {
    expect(hearing({ x: -3, z: 0, turn: 0 }, desk).side).toBeGreaterThan(0.5);
    expect(hearing({ x: 3, z: 0, turn: 0 }, desk).side).toBeLessThan(-0.5);
    expect(hearing({ x: -3, z: 0, turn: Math.PI }, desk).side).toBeLessThan(-0.5);
  });
});
