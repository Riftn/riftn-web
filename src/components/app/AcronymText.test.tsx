import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { renderChatTextWithLinks, renderTextWithLinks } from './TranslatableText';

afterEach(cleanup);

describe('social acronym definitions', () => {
  it.each([renderTextWithLinks, renderChatTextWithLinks])(
    'keeps formatting, links and ordinary words intact',
    (renderText) => {
      const { container } = render(
        <TooltipProvider>
          <p>{renderText('**ICYMI**: TL;DR, lol. A goat saw #ICYMI, @icyMi and https://riftn.com/ICYMI.')}</p>
        </TooltipProvider>,
      );

      expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['ICYMI', 'TL;DR', 'lol']);
      expect(container.querySelector('strong')?.textContent).toBe('ICYMI');
      expect(container.textContent).toContain('A goat saw');
      expect(container.querySelector('a[href*="riftn.com/ICYMI"],a[href="/ICYMI"]')).not.toBeNull();
    },
  );

  it('opens on tap without opening the parent card and dismisses on repeat tap', () => {
    const openCard = vi.fn();
    render(<TooltipProvider><div onClick={openCard}>{renderTextWithLinks('ICYMI')}</div></TooltipProvider>);
    const term = screen.getByRole('button', { name: 'ICYMI' });

    const tap = () => {
      const down = createEvent.pointerDown(term);
      Object.defineProperty(down, 'pointerType', { value: 'touch' });
      fireEvent(term, down);
      fireEvent.click(term);
    };

    tap();
    expect(screen.getByRole('tooltip').textContent).toContain('In case you missed it');
    expect(openCard).not.toHaveBeenCalled();

    tap();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('opens on pointer hover and keyboard focus', async () => {
    render(<TooltipProvider delayDuration={0}>{renderTextWithLinks('ICYMI and TLDR')}</TooltipProvider>);

    fireEvent.pointerMove(screen.getByRole('button', { name: 'ICYMI' }));
    expect((await screen.findByRole('tooltip')).textContent).toContain('In case you missed it');

    fireEvent.focus(screen.getByRole('button', { name: 'TLDR' }));
    expect(screen.getByRole('tooltip').textContent).toContain('Too long; didn’t read');
  });
});
