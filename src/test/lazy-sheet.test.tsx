import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { lazySheet } from '@/lib/lazy-sheet';

describe('lazySheet', () => {
  it('brings its code with the first open and stays mounted after closing', async () => {
    const load = vi.fn(async () => ({ default: ({ open, name }: { open: boolean; name: string }) => <p>{name} {open ? 'open' : 'closed'}</p> }));
    const Sheet = lazySheet(load);
    const { rerender, container } = render(<Sheet open={false} name="Plans" />);
    expect(container).toBeEmptyDOMElement();
    expect(load).not.toHaveBeenCalled();
    rerender(<Sheet open name="Plans" />);
    expect(await screen.findByText('Plans open')).toBeInTheDocument();
    rerender(<Sheet open={false} name="Plans" />);
    expect(screen.getByText('Plans closed')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
