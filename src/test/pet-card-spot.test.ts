import { describe, expect, it } from 'vitest';
import { CARD_WIDTH, petCardSpot } from '@/components/app/pet/pet-card-spot';

const fits = (area: { width: number; height: number }, spot: ReturnType<typeof petCardSpot>, height: number) => {
  expect(spot.left).toBeGreaterThanOrEqual(0);
  expect(spot.top).toBeGreaterThanOrEqual(0);
  expect(spot.left + spot.width).toBeLessThanOrEqual(area.width);
  expect(spot.top + Math.min(height, spot.maxHeight)).toBeLessThanOrEqual(area.height);
};

describe('where the pet card opens', () => {
  it('sits above the pet when there is room', () => {
    const spot = petCardSpot({ width: 1000, height: 600 }, { x: 872, y: 420, size: 128 }, 265);
    expect(spot).toEqual({ left: 1000 - CARD_WIDTH, top: 147, width: CARD_WIDTH, maxHeight: 412 });
  });

  it('opens beside a full-size pet on a short live, inside the picture', () => {
    const area = { width: 616, height: 336 };
    const spot = petCardSpot(area, { x: 494, y: 174, size: 122 }, 265);
    expect(spot.left + spot.width).toBeLessThanOrEqual(494 - 8);
    fits(area, spot, 265);
  });

  it('goes to the right of a pet dropped on the left', () => {
    const area = { width: 366, height: 281 };
    const spot = petCardSpot(area, { x: 0, y: 150, size: 100 }, 265);
    expect(spot.left).toBe(108);
    fits(area, spot, 265);
  });

  it('never leaves the live, wherever the pet is dropped', () => {
    for (const width of [296, 336, 366, 616]) {
      for (const height of [220, 281, 480]) {
        for (const x of [0, 0.3, 0.5, 1]) {
          for (const y of [0, 0.5, 1]) {
            const area = { width, height };
            fits(area, petCardSpot(area, { x: x * (width - 121), y: y * (height - 121), size: 121 }, 265), 265);
          }
        }
      }
    }
  });
});
