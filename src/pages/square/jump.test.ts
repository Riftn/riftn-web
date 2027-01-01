import { expect, it } from 'vitest';
import { createJump } from './jump';

it.each([30, 60, 120])('lands without a second airborne impulse at %i fps', fps => {
  for (const clearance of [0, 0.28, 2]) {
    const jump = createJump();
    jump.start();
    let height = 0, peak = 0;
    for (let frame = 0; frame < fps; frame++) {
      if (frame === 3 && clearance) jump.start();
      height = jump.step(1 / fps, clearance);
      expect(height).toBeGreaterThanOrEqual(0);
      expect(height).toBeLessThanOrEqual(clearance);
      peak = Math.max(peak, height);
    }
    expect(peak).toBeCloseTo(Math.min(clearance, 2 / 3), 2);
    expect(height).toBe(0);
  }
});
