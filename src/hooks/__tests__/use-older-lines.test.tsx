import { act, cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { holdUntilRead, useOlderLines } from '@/hooks/use-older-lines';

const LINE = 70;
const VIEW = 650;
let onIPhone = false;
let api: ReturnType<typeof useOlderLines>;

/** Lines are numbered from the newest, 0, back. The oldest drawn one is on top. */
function Chat({ count, load, loading = false, more = true, chat = 'a', search = false }: {
  count: number; load: () => unknown; loading?: boolean; more?: boolean; chat?: string; search?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  api = useOlderLines(box, {
    chat, line: '[data-line]', oldest: search ? null : `${chat}${count - 1}`, hasOlder: more, loadingOlder: loading, loadOlder: load, near: 100,
  });
  return (
    <div data-box ref={box} onScroll={api.onScroll}>
      {api.shift}
      {Array.from({ length: count }, (_, i) => count - 1 - i).map((n) => <p key={n} data-line={n}>{n}</p>)}
    </div>
  );
}

const box = () => document.querySelector<HTMLElement>('[data-box]')!;
const line = (n: number) => document.querySelector<HTMLElement>(`[data-line="${n}"]`)!;
const shifted = () => parseFloat((box().firstElementChild as HTMLElement).style.marginBottom) || 0;
const scrollTo = (top: number) => act(() => { box().scrollTop = top; box().dispatchEvent(new Event('scroll')); });
const drag = (top: number) => { act(() => api.onReader()); scrollTo(top); };

beforeEach(() => {
  onIPhone = false;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date'] });
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
  vi.stubGlobal('CSS', { supports: (name: string) => (name === 'overflow-anchor' ? !onIPhone : onIPhone) });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(VIEW);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => document.querySelectorAll('[data-line]').length * LINE + shifted());
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const at = [...document.querySelectorAll('[data-line]')].indexOf(this);
    const top = at < 0 ? 0 : at * LINE + shifted() - box().scrollTop;
    return { top, bottom: top + LINE, height: LINE, width: 300 } as DOMRect;
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('reads nothing more on opening, and well ahead once the reader scrolls', () => {
  const load = vi.fn(async () => {});
  render(<Chat count={30} load={load} />);
  scrollTo(1450);
  expect(load).not.toHaveBeenCalled();
  drag(1400);
  expect(load).toHaveBeenCalledTimes(1);
  scrollTo(1300);
  expect(load).toHaveBeenCalledTimes(1);
});

it('keeps the line being read in place when older ones land above it', () => {
  const load = vi.fn(async () => {});
  const { rerender } = render(<Chat count={30} load={load} />);
  drag(700);
  // The glide went on while they were on their way.
  scrollTo(200);
  const was = line(26).getBoundingClientRect().top;
  rerender(<Chat count={60} load={load} />);
  expect(line(26).getBoundingClientRect().top).toBe(was);
  expect(box().scrollTop).toBe(200 + 30 * LINE);
});

it('lets a reader who waits at the very top go on', async () => {
  const load = vi.fn(async () => {});
  const { rerender } = render(<Chat count={30} load={load} />);
  drag(90);
  scrollTo(0);
  rerender(<Chat count={60} load={load} />);
  expect(line(29).getBoundingClientRect().top).toBe(0);
  // Nothing scrolls by itself here: it asks again on its own.
  await act(async () => { vi.advanceTimersByTime(100); });
  expect(load).toHaveBeenCalledTimes(2);
});

it('shifts the lines under an iPhone glide and moves the list once it is at rest', async () => {
  onIPhone = true;
  const load = vi.fn(async () => {});
  const { rerender } = render(<Chat count={30} load={load} />);
  drag(700);
  const was = line(20).getBoundingClientRect().top;
  rerender(<Chat count={60} load={load} />);
  expect(box().scrollTop).toBe(700);
  expect(line(20).getBoundingClientRect().top).toBe(was);
  await act(async () => { vi.advanceTimersByTime(400); });
  expect(shifted()).toBe(0);
  expect(box().scrollTop).toBe(700 + 30 * LINE);
  expect(line(20).getBoundingClientRect().top).toBe(was);
});

it('stops after three pages that draw nothing, and waits before asking a server that failed', async () => {
  const load = vi.fn(async () => { throw new Error('no'); });
  render(<Chat count={5} load={load} />);
  await act(async () => { api.onReader(); });
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => { vi.advanceTimersByTime(600); });
  act(() => api.onReader());
  expect(load).toHaveBeenCalledTimes(1);
  await act(async () => { vi.advanceTimersByTime(2100); });
  act(() => api.onReader());
  expect(load).toHaveBeenCalledTimes(2);
});

it('does not read ahead while only the matches of a search are drawn, and starts over in another chat', () => {
  const load = vi.fn(async () => {});
  const { rerender } = render(<Chat count={30} load={load} search />);
  scrollTo(900);
  drag(700);
  expect(load).not.toHaveBeenCalled();
  rerender(<Chat count={40} load={load} chat="b" />);
  scrollTo(1500);
  expect(load).not.toHaveBeenCalled();
  expect(box().scrollTop).toBe(1500);
});

it('holds the place too when a page is drawn in two goes', () => {
  const load = vi.fn(async () => {});
  const { rerender } = render(<Chat count={30} load={load} />);
  drag(300);
  const was = line(24).getBoundingClientRect().top;
  rerender(<Chat count={35} load={load} />);
  expect(line(24).getBoundingClientRect().top).toBe(was);
  rerender(<Chat count={65} load={load} />);
  expect(line(24).getBoundingClientRect().top).toBe(was);
});

it('goes on when a page came in out of sight', async () => {
  const load = vi.fn(async () => {});
  const { rerender } = render(<Chat count={30} load={load} loading />);
  drag(0);
  expect(load).not.toHaveBeenCalled();
  rerender(<Chat count={30} load={load} />);
  expect(load).toHaveBeenCalledTimes(1);
});

it('keeps hold of the next page when the one before it ends late', async () => {
  let end = () => {};
  const load = vi.fn(() => new Promise<void>((done) => { end = done; }));
  const { rerender } = render(<Chat count={30} load={load} />);
  drag(500);
  const endFirst = end;
  rerender(<Chat count={60} load={load} />);
  drag(400);
  expect(load).toHaveBeenCalledTimes(2);
  await act(async () => { endFirst(); });
  await act(async () => { vi.advanceTimersByTime(3000); });
  expect(box().style.overflowAnchor).toBe('none');
  scrollTo(300);
  expect(load).toHaveBeenCalledTimes(2);
});

it('keeps the line a chat was opened on while cards open above it, until the reader scrolls', async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const tall = new Map<Element, number>();
  const height = (el: Element) => LINE + (tall.get(el) ?? 0);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const all = [...document.querySelectorAll('[data-line]')];
    const at = all.indexOf(this);
    if (at < 0) return { top: 0, bottom: 0, height: 0, width: 300 } as DOMRect;
    const top = all.slice(0, at).reduce((sum, el) => sum + height(el), 0) - box().scrollTop;
    return { top, bottom: top + height(this), height: height(this), width: 300 } as DOMRect;
  });
  const openCard = async (n: number) => {
    tall.set(line(n), 53);
    line(n).append(document.createElement('i'));
    await act(async () => {});
  };
  render(<Chat count={30} load={async () => {}} more={false} />);
  // Opened on line 19, with the last of line 20 still showing above it.
  scrollTo(10 * LINE - 8);
  holdUntilRead(box());
  expect(line(19).getBoundingClientRect().top).toBe(8);
  await openCard(25);
  await openCard(20);
  expect(line(19).getBoundingClientRect().top).toBe(8);
  // What opens below it pushes down what is below.
  await openCard(18);
  expect(line(19).getBoundingClientRect().top).toBe(8);
  expect(box().style.overflowAnchor).toBe('none');
  scrollTo(box().scrollTop);
  expect(box().style.overflowAnchor).toBe('none');
  drag(box().scrollTop - 60);
  expect(box().style.overflowAnchor).toBe('');
});
