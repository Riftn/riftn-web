import { describe, expect, it, vi } from 'vitest';
import { bindMouseDrag } from '@/hooks/use-wheel-sideways';

function pointer(target: EventTarget, type: string, x: number, y = 0, pointerType = 'mouse') {
  target.dispatchEvent(Object.assign(new MouseEvent(type, {
    bubbles: true, clientX: x, clientY: y, buttons: 1,
  }), { pointerType, pointerId: 1 }));
}

describe('Build filter row mouse dragging', () => {
  it('leaves touch and vertical gestures alone', () => {
    const row = document.createElement('div');
    Object.defineProperty(row, 'scrollWidth', { value: 300 });
    row.setPointerCapture = vi.fn();
    const release = bindMouseDrag(row);

    pointer(row, 'pointerdown', 80, 0, 'touch');
    pointer(window, 'pointermove', 40, 0, 'touch');
    pointer(row, 'pointerdown', 80);
    pointer(window, 'pointermove', 75, 20);
    pointer(window, 'pointermove', 40);
    release();
    expect(row.setPointerCapture).not.toHaveBeenCalled();
    expect(row.scrollLeft).toBe(0);
  });

  it('captures horizontal drags from a chip and releases listeners on cleanup', () => {
    const row = document.createElement('div');
    const chip = row.appendChild(document.createElement('button'));
    Object.defineProperties(row, { clientWidth: { value: 100 }, scrollWidth: { value: 300 } });
    row.setPointerCapture = vi.fn();
    const release = bindMouseDrag(row);

    pointer(chip, 'pointerdown', 80);
    pointer(window, 'pointermove', 77);
    expect(row.setPointerCapture).not.toHaveBeenCalled();
    pointer(window, 'pointermove', 40);
    expect(row.setPointerCapture).toHaveBeenCalledWith(1);
    expect(row.scrollLeft).toBe(40);
    release();
    pointer(window, 'pointermove', 20);
    expect(row.scrollLeft).toBe(40);
  });
});
