import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LoadsAhead } from './LoadsAhead';

let report: (inRange: boolean) => void = () => {};
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(done: (entries: { isIntersecting: boolean }[]) => void) {
      report = (inRange) => done([{ isIntersecting: inRange }]);
    }
    observe() {}
    disconnect() { report = () => {}; }
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const reach = () => act(async () => { report(true); });

const end = (read: () => void, busy = false, shown?: number) => (
  <LoadsAhead onReach={read} busy={busy} shown={shown}><button onClick={read}>Load more</button></LoadsAhead>
);

it('goes on by itself and keeps the button', async () => {
  const read = vi.fn();
  render(end(read));
  await reach();
  expect(read).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Load more' })).toBeTruthy();
});

it('leaves a page that failed to the button', async () => {
  const read = vi.fn();
  render(end(read, true));
  await reach();
  expect(read).not.toHaveBeenCalled();
  screen.getByRole('button').click();
  expect(read).toHaveBeenCalledTimes(1);
});

it('looks again once more rows are drawn', async () => {
  const more = vi.fn();
  const { rerender } = render(end(more, false, 20));
  await reach();
  rerender(end(more, false, 40));
  await reach();
  expect(more).toHaveBeenCalledTimes(2);
});
