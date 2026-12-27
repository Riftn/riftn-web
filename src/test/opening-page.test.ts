import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const slices = vi.hoisted(() => vi.fn());
vi.mock('scheduler', () => ({ unstable_forceFrameRate: slices }));
import { openingPage } from '@/lib/opening-page';

const phone = (yes: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: yes }));

describe('openingPage', () => {
  beforeEach(() => { vi.useFakeTimers(); slices.mockClear(); phone(true); });
  afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('draws in longer slices and goes back by itself', () => {
    openingPage();
    expect(slices.mock.calls).toEqual([[40]]);
    vi.advanceTimersByTime(3000);
    expect(slices.mock.calls).toEqual([[40], [0]]);
  });

  it('goes back with the first touch, once', () => {
    openingPage();
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new Event('pointerdown'));
    vi.advanceTimersByTime(5000);
    expect(slices.mock.calls).toEqual([[40], [0]]);
  });

  it('leaves computers alone', () => {
    phone(false);
    openingPage();
    expect(slices).not.toHaveBeenCalled();
  });
});
