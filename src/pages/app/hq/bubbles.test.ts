import { describe, expect, it } from 'vitest';
import { lifts } from './bubbles';

const box = (x: number, y: number, width = 0.4, height = 0.1) => ({ x, y, width, height });

describe('speech bubbles', () => {
  it('stack up instead of covering each other or a name', () => {
    const bubbles = [box(0, 0), box(0.1, 0.05), box(0.2, 0.02), box(1, 0)], raised = lifts([box(0, 0.05, 0.2, 0.05)], bubbles);
    const shown = [box(0, 0.05, 0.2, 0.05), ...bubbles.map((bubble, i) => ({ ...bubble, y: bubble.y + raised[i] }))];
    shown.forEach((a, i) => shown.slice(i + 1).forEach(b =>
      expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || a.y >= b.y + b.height || b.y >= a.y + a.height).toBe(true)));
    expect(raised[3]).toBe(0);
  });

  it('leave room for one that is still on its way down', () => {
    const [first, second] = lifts([], [box(0, 0), box(0.1, 0.2)], [0.2], 0.1);
    expect(first).toBeCloseTo(0.18);
    expect(0.2 + second).toBeGreaterThan(first + 0.1);
  });
});
