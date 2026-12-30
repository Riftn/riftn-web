import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { petArt } from '@/components/app/pet/pet-art';
import { petFloats, petStep, petUniforms } from '@/components/app/pet/pet-rigs';
import { parsePet, PET_COLORS, PET_LOOKS, PET_STAGES, petPalette } from '@/lib/api/dehub/stream-pet';

const stages = PET_STAGES.map((_, i) => i);
/** A whole minute of a pet's day, thirty times a second. */
const minute = Array.from({ length: 1800 }, (_, i) => i / 30);

describe('pet looks', () => {
  it('has every painting on disk', () => {
    const missing: string[] = [];
    for (const look of PET_LOOKS)
      for (const color of look === 'halo' ? PET_COLORS : (['violet'] as const))
        for (const stage of stages)
          for (const kind of ['full', 'asleep', 'small'] as const) {
            const file = `public${petArt(look, color, stage, kind).split('?')[0]}`;
            if (!existsSync(file)) missing.push(file);
          }
    expect(missing).toEqual([]);
  });

  it('keeps pets from before the eggs, and looks it does not know, as halo cats', () => {
    expect(parsePet({ owner: '0xa', color: 'mint' })).toMatchObject({ look: 'halo', color: 'mint' });
    expect(parsePet({ owner: '0xa', look: 'phoenix' })?.look).toBe('halo');
    expect(parsePet({ owner: '0xa', look: 'wolf' })?.look).toBe('wolf');
    expect(petPalette({ look: 'dragon', color: 'mint' })).not.toEqual(petPalette({ look: 'halo', color: 'mint' }));
  });

  it('sends the shader the same number of values for every pet', () => {
    const count = (look: (typeof PET_LOOKS)[number], stage: number) => Object.values(petUniforms(look, stage, 420, 380, 1.9, false)).map((v) => v.length);
    for (const look of PET_LOOKS) for (const stage of stages) expect(count(look, stage)).toEqual([2, 20, 20, 20, 28, 28, 28, 4, 3, 28, 3, 2, 4, 3, 3]);
  });

  it('turns round smoothly: as painted at one end, the other side at the other, and never folded over', () => {
    for (const look of PET_LOOKS)
      for (const stage of stages) {
        const at = (turned: number) => petUniforms(look, stage, 420, 380, 1, false, 0, 0, turned);
        expect(at(1).uTurn[2]).toBeLessThan(-1);
        expect(at(-1).uTurn[2]).toBeGreaterThan(1);
        // Untouched when it stands: nothing moved, nothing narrower.
        for (const side of [at(1).uOld, at(-1).uNew]) expect(side).toEqual([at(1).uTurn[0], 1, 1]);
        // Half of each side meets in the front view.
        expect(at(0).uTurn[2]).toBeCloseTo(0);
        expect(at(0).uOld).toEqual(at(0).uNew);
        for (let turned = -1; turned <= 1; turned += 0.1) for (const side of [at(turned).uOld, at(turned).uNew]) expect(Math.min(side[1], side[2])).toBeGreaterThan(0);
      }
  });
});

describe('pet walks', () => {
  it('walks on its legs: they swing on the way and stand still at home, and it never leaves the ground', () => {
    for (const look of PET_LOOKS)
      for (const stage of stages.slice(1).filter((s) => !petFloats(look, s))) {
        const steps = minute.map((s) => petStep(look, stage, s, 400));
        expect(Math.max(...steps.map((p) => p.stride))).toBeGreaterThan(1);
        for (const p of steps) if (p.x === 0) expect(p.going).toBe(0);
        expect(-Math.min(...steps.map((p) => p.y))).toBeLessThan(10);
        const legs = (going: number) => {
          const u = petUniforms(look, stage, 420, 380, 1, false, 0.3, going);
          return [...u.uLeg.filter((_, i) => i % 4 === 0), ...u.uB.filter((_, i) => i % 4 === 0)].filter(Boolean).length;
        };
        expect(legs(1)).toBeGreaterThan(legs(0));
      }
  });

  it('goes further the more it has grown', () => {
    for (const look of PET_LOOKS) {
      const reach = stages.map((stage) => -Math.min(...minute.map((s) => petStep(look, stage, s, 400).x)));
      expect(reach[0]).toBeCloseTo(0);
      for (const stage of stages.slice(1)) expect(reach[stage]).toBeGreaterThan(reach[stage - 1]);
    }
  });

  it('never leaves the room it has, sinks into the ground, or jumps', () => {
    for (const look of PET_LOOKS)
      for (const stage of stages) {
        const steps = minute.map((s) => petStep(look, stage, s, 90));
        for (const [i, p] of steps.entries()) {
          expect(p.x).toBeGreaterThanOrEqual(-90);
          expect(p.x).toBeLessThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(petFloats(look, stage) ? -2 : 0);
          if (i) expect(Math.hypot(p.x - steps[i - 1].x, p.y - steps[i - 1].y)).toBeLessThan(12);
        }
      }
  });
});
