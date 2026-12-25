import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PremiumMark } from './PremiumMark';

vi.mock('@/hooks/use-premium-status', () => ({ useIsPremium: (address?: string | null) => address === '0xpaid' }));

describe('PremiumMark', () => {
  it('draws nothing for someone without Premium', () => {
    const { container } = render(<PremiumMark address="0xother" />);
    expect(container.innerHTML).toBe('');
  });

  it('explains itself on a tap without opening the row it sits in', async () => {
    const openRow = vi.fn();
    render(<MemoryRouter><div onClick={openRow}><PremiumMark address="0xpaid" /></div></MemoryRouter>);
    fireEvent.click(document.querySelector('[data-premium-mark]')!);
    const more = await screen.findByRole('link');
    expect(more.getAttribute('href')).toBe('/premium');
    fireEvent.click(more);
    expect(openRow).not.toHaveBeenCalled();
  });
});
