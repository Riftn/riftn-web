import { expect, it, vi } from 'vitest';
import { bindMenuWheel } from './menu-wheel';

it('turns from tiles and gaps, leaves scrollable children alone and cleans up', () => {
  const panel = document.createElement('div');
  panel.innerHTML = '<button>Tile</button><div style="overflow-y:auto"><span>Row</span></div>';
  document.body.append(panel);
  const move = vi.fn();
  const stop = bindMenuWheel(panel, move);
  Object.defineProperty(panel.lastElementChild!, 'scrollHeight', { value: 500 });
  const wheel = (node: Element, ctrlKey = false) => node.dispatchEvent(new WheelEvent('wheel', {
    deltaY: 100, bubbles: true, cancelable: true, ctrlKey,
  }));
  expect(wheel(panel.querySelector('span')!)).toBe(true);
  expect(wheel(panel, true)).toBe(true);
  expect(move).not.toHaveBeenCalled();
  expect(wheel(panel.firstElementChild!)).toBe(false);
  expect(wheel(panel)).toBe(false);
  expect(move).toHaveBeenCalledExactlyOnceWith(1);
  stop();
  expect(wheel(panel)).toBe(true);
  panel.remove();
});
