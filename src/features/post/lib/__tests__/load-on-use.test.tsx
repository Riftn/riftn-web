import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failedQuietly } from '@/lib/lazy-with-retry';
import { loadOnUse } from '../load-on-use';

const seen: boolean[] = [];
function Sheet({ isOpen, words = 'Sheet' }: { isOpen: boolean; words?: string }) {
  seen.push(isOpen);
  return <div>{words} {isOpen ? 'open' : 'closed'}</div>;
}
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

describe('loadOnUse', () => {
  beforeEach(() => { vi.useFakeTimers(); seen.length = 0; });
  afterEach(() => { vi.useRealTimers(); });

  it('asks for nothing until it is used, and stays once it was', async () => {
    const load = vi.fn(async () => Sheet);
    const Part = loadOnUse(load, { used: (p: { isOpen: boolean }) => p.isOpen });
    const view = render(<Part isOpen={false} />);
    await flush();
    expect(load).not.toHaveBeenCalled();
    expect(view.container).toBeEmptyDOMElement();

    view.rerender(<Part isOpen />);
    await flush();
    expect(screen.getByText('Sheet open')).toBeInTheDocument();
    view.rerender(<Part isOpen={false} />);
    expect(screen.getByText('Sheet closed')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('draws a sheet closed first, so it can slide in', async () => {
    const Part = loadOnUse(async () => Sheet, { used: (p: { isOpen: boolean }) => p.isOpen, closed: { isOpen: false } });
    render(<Part isOpen />);
    await flush();
    expect(seen[0]).toBe(false);
    expect(screen.getByText('Sheet open')).toBeInTheDocument();
  });

  it('is there at once when it was fetched before', async () => {
    const Part = loadOnUse(async () => Sheet);
    await Part.preload();
    render(<Part isOpen />);
    expect(screen.getByText('Sheet open')).toBeInTheDocument();
  });

  it('asks again when the line drops, and shows what is waiting meanwhile', async () => {
    const dropped = new Error('Failed to fetch dynamically imported module: /assets/Sheet.js');
    const load = vi.fn(async () => Sheet);
    load.mockRejectedValueOnce(dropped);
    const Part = loadOnUse(load, { waiting: <p>Coming</p> });
    render(<Part isOpen />);
    await flush();
    expect(screen.getByText('Coming')).toBeInTheDocument();
    // Nothing reloads the page under a half-written post.
    expect(failedQuietly(dropped)).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
    expect(screen.getByText('Sheet open')).toBeInTheDocument();
  });

  it('leaves a file that never comes to the usual recovery', async () => {
    const errors = [1, 2, 3, 4].map((n) => new Error(`Failed to fetch dynamically imported module: ${n}`));
    const load = vi.fn(async () => Sheet);
    errors.forEach((error) => load.mockRejectedValueOnce(error));
    const Part = loadOnUse(load);
    render(<Part isOpen />);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(errors.map(failedQuietly)).toEqual([true, true, true, false]);
  });
});
