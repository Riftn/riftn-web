import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PHONE_PAGE_LEAD, useNextPageAhead } from '@/hooks/use-next-page-ahead';

let margin = '';
let root: Element | null | undefined;
let watches = 0;
let report: (inRange: boolean) => void = () => {};
beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class {
    constructor(done: (entries: { isIntersecting: boolean }[]) => void, options: { rootMargin: string; root?: Element | null }) {
      margin = options.rootMargin;
      root = options.root;
      watches += 1;
      report = (inRange) => done([{ isIntersecting: inRange }]);
    }
    observe() {}
    disconnect() { report = () => {}; }
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function List({ read, reading = false, more = true, shown }: { read: () => Promise<unknown>; reading?: boolean; more?: boolean; shown?: number }) {
  return <div ref={useNextPageAhead({ hasNextPage: more, isFetchingNextPage: reading, fetchNextPage: read, near: 400, shown })} />;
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

/** A box as tall on screen as `height`, holding `content` px of rows. */
const box = (height: number, content: number) => (node: HTMLElement | null) => {
  if (!node) return;
  Object.defineProperty(node, 'clientHeight', { value: height, configurable: true });
  Object.defineProperty(node, 'scrollHeight', { value: content, configurable: true });
};

it('watches the sheet a list scrolls in', () => {
  const { getByTestId } = render(
    <div data-testid="sheet" ref={box(500, 4000)} style={{ overflowY: 'auto' }}><div><List read={async () => {}} /></div></div>,
  );
  expect(root).toBe(getByTestId('sheet'));
});

it('never watches the page itself, or a box as tall as its list: their end is always near', () => {
  render(<div ref={box(9000, 9000)} style={{ overflowY: 'auto' }}><List read={async () => {}} /></div>);
  expect(root).toBeNull();
  cleanup();
  render(<div ref={box(9000, 9100)} style={{ overflowY: 'auto' }}><List read={async () => {}} /></div>);
  expect(root).toBeNull();
});

it('looks again after drawing more of a list that is already here', () => {
  const read = async () => {};
  const { rerender } = render(<List read={read} shown={20} />);
  const before = watches;
  rerender(<List read={read} shown={20} />);
  expect(watches).toBe(before);
  rerender(<List read={read} shown={40} />);
  expect(watches).toBe(before + 1);
});

it('goes on after a page that was dropped while it was still being read', async () => {
  const lands: (() => void)[] = [];
  const read = vi.fn(() => new Promise<void>((done) => { lands.push(done); }));
  render(<List read={read} />);
  await reach();
  await reach();
  expect(read).toHaveBeenCalledTimes(1);
  const before = watches;
  await act(async () => { lands[0](); });
  expect(watches).toBe(before + 1);
  await reach();
  expect(read).toHaveBeenCalledTimes(2);
});
