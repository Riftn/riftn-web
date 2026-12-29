import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Slider } from '@/components/ui/slider';

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

describe('a slider with one thing to pick', () => {
  it('stands at the start of its track and cannot be moved', () => {
    const { container } = render(<Slider aria-label="How many" value={[1]} min={1} max={1} />);
    expect(screen.getByRole('slider', { name: 'How many' })).toHaveAttribute('aria-valuenow', '1');
    expect(container.innerHTML).not.toContain('NaN');
    expect(container.firstElementChild).toHaveAttribute('data-disabled');
  });

  it('keeps its own range otherwise', () => {
    const { container } = render(<Slider aria-label="How many" value={[2]} min={1} max={5} />);
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuemax', '5');
    expect(container.firstElementChild).not.toHaveAttribute('data-disabled');
  });
});
