import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveTimelineTrack } from './LiveTimeline';
import type { TimeshiftSnap } from '@/lib/live/timeshift';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, fallback: string) => fallback }) }));

function setup(first: Partial<TimeshiftSnap> = {}) {
  let snap: TimeshiftSnap = { behind: 0, ratio: 1, windowSec: 180, paused: false, ...first };
  let tell = () => {};
  const timeshift = {
    snapshot: () => snap,
    subscribe: (listener: () => void) => { tell = listener; return () => {}; },
    prepare: vi.fn(), lookAt: vi.fn(), seek: vi.fn(), jump: vi.fn(() => true), goLive: vi.fn(), togglePlay: vi.fn(),
  };
  render(<LiveTimelineTrack timeshift={timeshift} />);
  document.querySelector<HTMLElement>('[data-live-track]')!.getBoundingClientRect = () => ({ left: 0, width: 100 }) as DOMRect;
  const move = (next: Partial<TimeshiftSnap>) => act(() => { snap = { ...snap, ...next }; tell(); });
  return { timeshift, slider: screen.getByRole('slider'), label: () => document.querySelector('[data-live-time]')!, move };
}
const pointer = (target: Element | Window, type: string, clientX: number, pointerType = 'touch') => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, button: 0 });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  act(() => { target.dispatchEvent(event); });
};

describe('live timeline', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('gets ready on touch and goes once, where the finger lets go', () => {
    const { timeshift, slider, label } = setup();
    pointer(slider, 'pointerdown', 90);
    expect(timeshift.prepare).toHaveBeenCalled();
    pointer(window, 'pointermove', 70);
    pointer(window, 'pointermove', 50);
    expect(label().textContent).toBe('−1:30');
    expect(timeshift.seek).not.toHaveBeenCalled();
    pointer(window, 'pointerup', 50);
    expect(timeshift.seek).toHaveBeenCalledOnce();
    expect(timeshift.seek).toHaveBeenCalledWith(0.5);
  });

  it('shows the spot while the finger rests on it, and does not go twice', () => {
    const { timeshift, slider } = setup();
    pointer(slider, 'pointerdown', 50);
    act(() => { vi.advanceTimersByTime(200); });
    pointer(window, 'pointermove', 50);
    act(() => { vi.advanceTimersByTime(200); });
    const before = timeshift.seek.mock.calls.length;
    pointer(window, 'pointerup', 50);
    expect(timeshift.seek).toHaveBeenCalledTimes(before);
  });

  it('takes the red end as live', () => {
    const { timeshift, slider } = setup({ behind: 60, ratio: 0.66 });
    pointer(slider, 'pointerdown', 98);
    pointer(window, 'pointerup', 98);
    expect(timeshift.goLive).toHaveBeenCalledOnce();
    expect(timeshift.seek).not.toHaveBeenCalled();
  });

  it('says it is loading until the picture is there', () => {
    const { slider, label, move } = setup();
    move({ behind: 60, ratio: 2 / 3, loading: true });
    expect(slider.getAttribute('aria-busy')).toBe('true');
    expect(label().textContent).toBe('−1:00');
    expect(label().querySelector('.animate-spin')).not.toBeNull();
    move({ loading: false });
    expect(slider.getAttribute('aria-busy')).toBeNull();
    expect(label().className).toContain('opacity-0');
  });

  it('steps with the arrow keys', () => {
    const { timeshift, slider } = setup();
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(timeshift.jump).toHaveBeenCalledWith(-10);
  });
});
