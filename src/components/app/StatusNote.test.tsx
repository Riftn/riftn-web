import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusNote } from './StatusNote';

describe('StatusNote', () => {
  it('shows the title and the words without a box around them', () => {
    render(<StatusNote title="Keep this safe" role="alert">Anyone with these words can open your wallet.</StatusNote>);
    const note = screen.getByRole('alert');
    expect(note).toHaveTextContent('Keep this safe');
    expect(note).toHaveTextContent('Anyone with these words can open your wallet.');
    expect(note.className).not.toMatch(/\b(bg|border|rounded)-/);
  });

  it('is amber for care and red for a failure', () => {
    const { container, rerender } = render(<StatusNote>Check the address</StatusNote>);
    expect(container.querySelector('svg')!.getAttribute('class')).toContain('text-amber-400');
    rerender(<StatusNote tone="error">That did not go through</StatusNote>);
    expect(container.querySelector('svg')!.getAttribute('class')).toContain('text-red-400');
  });
});
