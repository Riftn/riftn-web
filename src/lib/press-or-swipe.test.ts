import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { afterFeedRests } from '@/lib/feed-scroll-activity';
import { warmOnPress, whenPressed } from '@/lib/press-or-swipe';

const send = (type: string) => window.dispatchEvent(new Event(type));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.runAllTimers(); vi.useRealTimers(); });

it('does the work as the finger lifts, or once it has stayed put', () => {
  const work = vi.fn();
  whenPressed('touch', work);
  expect(work).not.toHaveBeenCalled();
  send('pointerup');
  expect(work).toHaveBeenCalledTimes(1);
  whenPressed('touch', work);
  vi.advanceTimersByTime(150);
  expect(work).toHaveBeenCalledTimes(2);
  send('pointerup');
  expect(work).toHaveBeenCalledTimes(2);
});

it('answers a mouse at once', () => {
  const work = vi.fn();
  whenPressed('mouse', work);
  expect(work).toHaveBeenCalledTimes(1);
});

it('does nothing for a swipe, or waits until the feed has come to rest', () => {
  const press = vi.fn(), code = vi.fn();
  whenPressed('touch', press);
  warmOnPress('touch', code);
  send('touchstart');
  send('pointercancel');
  for (let i = 0; i < 10; i++) { vi.advanceTimersByTime(100); send('scroll'); }
  expect(code).not.toHaveBeenCalled();
  send('touchend');
  vi.advanceTimersByTime(400);
  expect(code).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1200);
  expect(code).toHaveBeenCalledTimes(1);
  expect(press).not.toHaveBeenCalled();
  // Every later swipe over a post asks for nothing more.
  warmOnPress('touch', code);
  send('pointercancel');
  vi.advanceTimersByTime(3000);
  expect(code).toHaveBeenCalledTimes(1);
});

it('starts at rest even when nothing ever scrolled, and can be called off', () => {
  const work = vi.fn(), dropped = vi.fn();
  afterFeedRests(work);
  afterFeedRests(dropped)();
  vi.advanceTimersByTime(2000);
  expect(work).toHaveBeenCalledTimes(1);
  expect(dropped).not.toHaveBeenCalled();
});
