import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useReachedRows } from './use-reached-rows';

const rows = Array.from({ length: 200 }, (_, i) => i);
let near: (() => void) | null = null;
let root: Element | Document | null | undefined;

beforeEach(() => {
  near = null;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(run: IntersectionObserverCallback, options?: IntersectionObserverInit) {
      near = () => run([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      root = options?.root;
    }
    observe() {}
    disconnect() { near = null; }
  });
});
afterEach(() => vi.unstubAllGlobals());

function Row({ items = rows, atLeast }: { items?: number[]; atLeast?: number }) {
  const { shown, end } = useReachedRows(items, { atLeast });
  return <div data-testid="row">{shown.map(n => <button key={n}>{n}</button>)}{end}</div>;
}
const drawn = () => screen.getAllByRole('button').length;

it('draws what fits and the rest as somebody nears the end', () => {
  render(<Row />);
  expect(drawn()).toBe(36);
  expect(root).toBe(screen.getByTestId('row'));
  act(() => near!());
  expect(drawn()).toBe(96);
  act(() => near!());
  act(() => near!());
  expect(drawn()).toBe(200);
  expect(near).toBeNull();
  expect(screen.getByTestId('row').querySelector('[data-more-rows]')).toBeNull();
});

it('keeps the picked one, however far down it is', () => {
  render(<Row atLeast={150} />);
  expect(screen.getByRole('button', { name: '149' })).toBeInTheDocument();
  expect(drawn()).toBe(150);
});

it('a short row is there in full', () => {
  render(<Row items={rows.slice(0, 5)} />);
  expect(drawn()).toBe(5);
  expect(near).toBeNull();
});
