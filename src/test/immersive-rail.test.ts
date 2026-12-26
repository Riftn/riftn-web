import { describe, expect, it } from 'vitest';
import { followSelection, railDelta } from '../lib/immersive-rail';

const rect = (left: number, width: number) => ({ left, width, right: left + width } as DOMRect);

describe('Immersive filter visibility', () => {
  it('tracks the newest selected category and disconnects on route changes', async () => {
    const row = document.createElement('div');
    row.innerHTML = '<button aria-pressed="true"></button><button></button>';
    Object.defineProperty(row, 'clientWidth', { value: 390 });
    row.getBoundingClientRect = () => rect(0, 390);
    row.children[0].getBoundingClientRect = () => rect(50, 60);
    row.children[1].getBoundingClientRect = () => rect(370, 60);
    const moves: number[] = [];
    row.scrollBy = (options?: ScrollToOptions | number) => {
      if (typeof options === 'object') moves.push(options.left ?? 0);
    };
    const stop = followSelection(row, row, 8);
    row.children[1].setAttribute('aria-pressed', 'true');
    await Promise.resolve();
    stop();
    row.children[1].setAttribute('data-active', 'true');
    await Promise.resolve();
    expect(moves).toEqual([48]);
  });


  it('clears either desktop arrow without moving a visible selection', () => {
    const row = rect(240, 880);
    expect(railDelta(row, rect(260, 64), 36, true)).toBe(-16);
    expect(railDelta(row, rect(1040, 72), 36, false)).toBe(28);
    expect(railDelta(row, rect(510, 72), 36, false)).toBe(0);
  });

  it('reveals the last phone filter and aligns oversized translations to their reading edge', () => {
    expect(railDelta(rect(0, 390), rect(362, 58), 8, false)).toBe(38);
    expect(railDelta(rect(0, 390), rect(-60, 470), 8, false)).toBe(-68);
    expect(railDelta(rect(0, 390), rect(-60, 470), 8, true)).toBe(28);
  });
});
