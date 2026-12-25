import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PHONE_PAGE_LEAD, useNextPageAhead } from '@/hooks/use-next-page-ahead';

let margin = '';
let report: (inRange: boolean) => void = () => {};
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(done: (entries: { isIntersecting: boolean }[]) => void, options: { rootMargin: string }) {
      margin = options.rootMargin;
      report = (inRange) => done([{ isIntersecting: inRange }]);
    }
    observe() {}
    disconnect() { report = () => {}; }
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function List({ read, reading = false, more = true }: { read: () => Promise<unknown>; reading?: boolean; more?: boolean }) {
  return <div ref={useNextPageAhead({ hasNextPage: more, isFetchingNextPage: reading, fetchNextPage: read, near: 400 })} />;
}
const scroll = () => act(() => { window.dispatchEvent(new Event('scroll')); });
const reach = () => act(async () => { report(true); });

it('stays close until the reader scrolls, then reads far ahead', () => {
  render(<List read={async () => {}} />);
  expect(margin).toBe('0px 0px 400px 0px');
  scroll();
  expect(margin).toBe(`0px 0px ${PHONE_PAGE_LEAD}px 0px`);
});

it('asks for one page at a time and stops at the last one', async () => {
  let land: () => void = () => {};
  const read = vi.fn(() => new Promise<void>((done) => { land = done; }));
  const { rerender } = render(<List read={read} />);
  await reach();
  await reach();
  expect(read).toHaveBeenCalledTimes(1);
  await act(async () => { land(); });
  rerender(<List read={read} reading />);
  rerender(<List read={read} />);
  await reach();
  expect(read).toHaveBeenCalledTimes(2);
  await act(async () => { land(); });
  rerender(<List read={read} more={false} />);
  await reach();
  expect(read).toHaveBeenCalledTimes(2);
});

it('takes a break when page after page brings nothing, until the next scroll', async () => {
  const read = vi.fn(async () => {});
  render(<List read={read} />);
  for (let i = 0; i < 12; i += 1) await reach();
  expect(read).toHaveBeenCalledTimes(6);
  scroll();
  await reach();
  expect(read).toHaveBeenCalledTimes(7);
});
