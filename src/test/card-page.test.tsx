import { act, render, screen } from '@testing-library/react';
import { useContext, useRef, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardPage } from '@/components/app/feeds/CardPage';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { useCardHold } from '@/hooks/use-card-hold';

const drawn = vi.fn();
function Card({ id, held = false }: { id: string; held?: boolean }) {
  const shown = useContext(CachedPageActiveContext);
  useCardHold(held);
  drawn(id, shown);
  return <span data-testid={id}>{shown ? 'shown' : 'hidden'}</span>;
}
function Row({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  return <div ref={row}><CardPage card={row}>{children}</CardPage></div>;
}
const cards = <><Row><video /><Card id="a" /></Row><Row><video /><Card id="b" /></Row></>;
const page = (shown: boolean, children: ReactNode = cards, visible = shown) =>
  <div data-page-visible={visible || undefined}><CachedPageActiveContext.Provider value={shown}>{children}</CachedPageActiveContext.Provider></div>;
const text = (id: string) => screen.getByTestId(id).textContent;

describe('feed cards on a page that was left', () => {
  let idle: (() => void)[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    idle = [];
    drawn.mockClear();
    vi.stubGlobal('requestIdleCallback', (run: () => void) => { idle.push(run); return idle.length; });
  });
  afterEach(() => { vi.runAllTimers(); while (idle.length) idle.shift()!(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  const pause = () => act(() => { idle.shift()?.(); });

  it('hears it one card at a time, once the phone is quiet', () => {
    const view = render(page(true));
    view.rerender(page(false));
    expect([text('a'), text('b')]).toEqual(['shown', 'shown']);
    act(() => { vi.advanceTimersByTime(4000); });
    pause();
    expect([text('a'), text('b')]).toEqual(['hidden', 'shown']);
    pause();
    expect([text('a'), text('b')]).toEqual(['hidden', 'hidden']);
  });

  it('leaves a card without a film or song be for a minute', () => {
    const words = (shown: boolean) => page(shown, <Row><Card id="a" /></Row>);
    const view = render(words(true));
    view.rerender(words(false));
    act(() => { vi.advanceTimersByTime(59_000); });
    pause();
    expect(text('a')).toBe('shown');
    act(() => { vi.advanceTimersByTime(1000); });
    pause();
    expect(text('a')).toBe('hidden');
  });

  it('draws nothing again when the reader is back before that', () => {
    const view = render(page(true));
    drawn.mockClear();
    view.rerender(page(false));
    view.rerender(page(true));
    act(() => { vi.advanceTimersByTime(4000); });
    pause();
    expect(drawn).not.toHaveBeenCalled();
  });

  it('shows a card at once on the way back after it was told', () => {
    const view = render(page(true));
    view.rerender(page(false));
    act(() => { vi.advanceTimersByTime(4000); });
    pause(); pause();
    view.rerender(page(true));
    expect([text('a'), text('b')]).toEqual(['shown', 'shown']);
  });

  it('tells a card with something open at once', () => {
    const open = (shown: boolean) => page(shown, <><Row><Card id="a" held /></Row><Row><Card id="b" /></Row></>);
    const view = render(open(true));
    view.rerender(open(false));
    expect([text('a'), text('b')]).toEqual(['hidden', 'shown']);
  });

  it('tells a card at once when its film plays on in a page that stays on screen', () => {
    const film = (shown: boolean) => page(shown, <><Row><video data-testid="film" /><Card id="a" /></Row><Row><Card id="b" /></Row></>, true);
    const view = render(film(true));
    Object.defineProperty(screen.getByTestId('film'), 'paused', { value: false });
    view.rerender(film(false));
    expect([text('a'), text('b')]).toEqual(['hidden', 'shown']);
  });
});
