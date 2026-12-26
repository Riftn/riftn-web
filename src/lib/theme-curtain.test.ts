import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { switchBehindCurtain } from './theme-curtain';

const curtain = () => document.querySelector<HTMLElement>('[data-theme-curtain]');

describe('theme switch curtain', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] }); });
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

  it('covers the screen before the theme changes and lifts afterwards', async () => {
    const change = vi.fn(() => { expect(curtain()?.style.opacity).toBe('1'); });
    const run = switchBehindCurtain('Loading', () => null, change);
    expect(curtain()).not.toBeNull();
    expect(change).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    await run;
    expect(change).toHaveBeenCalledTimes(1);
    expect(curtain()).toBeNull();
  });

  it('applies only the last of several quick picks, under one cover', async () => {
    const first = vi.fn(); const second = vi.fn();
    const runs = [switchBehindCurtain('Loading', () => null, first), switchBehindCurtain('Loading', () => null, second)];
    expect(document.querySelectorAll('[data-theme-curtain]')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(3000);
    await Promise.all(runs);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(curtain()).toBeNull();
  });

  it('never stays up for a stylesheet that does not arrive', async () => {
    const change = vi.fn();
    const run = switchBehindCurtain('Loading', () => new Promise(() => undefined), change);
    await vi.advanceTimersByTimeAsync(8000);
    await run;
    expect(change).toHaveBeenCalled();
    expect(curtain()).toBeNull();
  });
});
