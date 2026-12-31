import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusWord } from './StatusWord';

describe('StatusWord', () => {
  it('is a plain word unless it needs care, and never a box', () => {
    render(<><StatusWord>Paid</StatusWord><StatusWord tone="wait">Awaiting payment</StatusWord><StatusWord tone="bad">Rejected</StatusWord></>);
    expect(screen.getByText('Paid').className).toContain('text-white/60');
    expect(screen.getByText('Awaiting payment').className).toContain('text-amber-300');
    expect(screen.getByText('Rejected').className).toContain('text-red-300');
    for (const word of ['Paid', 'Awaiting payment', 'Rejected']) expect(screen.getByText(word).className).not.toMatch(/\bbg-|rounded|border/);
  });
});
