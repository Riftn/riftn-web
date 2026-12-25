import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swallowReleaseClick } from './swallow-release-click';

describe('the click that ends a hold', () => {
  const row = document.createElement('button');
  const pressed = vi.fn();
  row.addEventListener('click', pressed);
  const pointer = (type: string) => row.dispatchEvent(new Event(type, { bubbles: true }));
  const click = (detail = 1) => row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
  beforeEach(() => { vi.useFakeTimers(); document.body.append(row); pressed.mockClear(); });
  afterEach(() => { pointer('pointerdown'); row.remove(); vi.useRealTimers(); });

  it('does not press the menu row that opened under the finger', () => {
    swallowReleaseClick();
    pointer('pointerup');
    click();
    expect(pressed).not.toHaveBeenCalled();
  });

  it('lets the very next tap through', () => {
    swallowReleaseClick();
    pointer('pointerup');
    click();
    pointer('pointerdown');
    pointer('pointerup');
    click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('waits as long as the finger stays down, then gives up when no click comes', () => {
    swallowReleaseClick();
    vi.advanceTimersByTime(5000);
    pointer('pointerup');
    vi.advanceTimersByTime(400);
    click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('never blocks a key press', () => {
    swallowReleaseClick();
    click(0);
    expect(pressed).toHaveBeenCalledTimes(1);
  });
});
