import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRef, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { nothingHovers } from '@/lib/nothing-hovers';
import { useIsTouchDevice } from '@/hooks/use-touch-device';
import { useVisualViewportBox } from '@/hooks/use-keyboard-open';
import { useBlankPoster } from '@/hooks/use-blank-poster';
import { usePostTipCount, usePostTopGifts } from '@/hooks/use-post-tip-count';
import { FeedLinkPreviews } from '@/components/app/cards/FeedLinkPreviews';

const answer = vi.hoisted(() => ({ rows: [] as Array<{ token_id: string; amount: number }> }));
vi.mock('@/integrations/supabase/client', () => {
  const query = {
    from: () => query, select: () => query, in: () => query, is: () => query,
    order: () => Promise.resolve({ data: answer.rows, error: null }),
  };
  return { supabase: query };
});

const screenIs = (truths: Record<string, boolean>) => vi.stubGlobal('matchMedia', (query: string) => ({
  matches: truths[query] ?? false, addEventListener() {}, removeEventListener() {},
}));
const phone = { '(any-hover: none)': true, '(pointer: coarse)': true, '(max-width: 1023px)': true };

/** Counts how often the component using `hook` is drawn. */
function draws<T>(hook: () => T, wrapper?: (props: { children: ReactNode }) => JSX.Element) {
  let count = 0;
  const view = renderHook(() => { count++; return hook(); }, { wrapper });
  return { ...view, drawn: () => count };
}
function WithQueries({ children }: { children: ReactNode }) {
  const client = useRef(new QueryClient());
  return <QueryClientProvider client={client.current}>{children}</QueryClientProvider>;
}

beforeEach(() => { answer.rows = []; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('hover labels', () => {
  const label = (open?: boolean) => (
    <TooltipProvider delayDuration={0}>
      <Tooltip open={open}>
        <TooltipTrigger asChild><button className="badge" onClick={() => {}}>Whale</button></TooltipTrigger>
        <TooltipContent>Killer Whale</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );

  it('knows a phone, also one that reports a mouse it does not have', () => {
    screenIs(phone);
    expect(nothingHovers()).toBe(true);
    screenIs({ '(pointer: coarse)': true });
    vi.stubGlobal('screen', { width: 384, height: 832 });
    expect(nothingHovers()).toBe(true);
    vi.stubGlobal('screen', { width: 1280, height: 800 });
    expect(nothingHovers()).toBe(false);
    screenIs({});
    expect(nothingHovers()).toBe(false);
  });

  it('leaves the button as it is on a phone', () => {
    screenIs(phone);
    render(label());
    const button = screen.getByRole('button', { name: 'Whale' });
    const attributes = Object.fromEntries([...button.attributes].map(({ name, value }) => [name, value]));
    expect(attributes).toEqual({ class: 'badge', 'data-state': 'closed' });
    act(() => button.focus());
    expect(screen.queryByText('Killer Whale')).toBeNull();
  });

  it('still opens with a mouse or the keyboard', async () => {
    screenIs({});
    render(label());
    fireEvent.focus(screen.getByRole('button', { name: 'Whale' }));
    expect((await screen.findAllByText('Killer Whale')).length).toBeGreaterThan(0);
  });

  it('shows one the page opens by itself, on a phone too', () => {
    screenIs(phone);
    render(label(true));
    expect(screen.getAllByText('Killer Whale').length).toBeGreaterThan(0);
  });
});

describe('a post is not drawn again for nothing', () => {
  it('knows a phone from the first draw', () => {
    screenIs(phone);
    const { result, drawn } = draws(useIsTouchDevice);
    expect([result.current, drawn()]).toEqual([true, 1]);
  });

  it('keeps the closed comment sheet out of it', () => {
    expect(draws(() => useVisualViewportBox(false)).drawn()).toBe(1);
  });

  it('takes a poster with a picture in it as drawn', () => {
    const images: Array<{ onload?: () => void }> = [];
    vi.stubGlobal('Image', class { onload?: () => void; constructor() { images.push(this); } });
    const pixels = new Uint8ClampedArray(32 * 18 * 4);
    pixels.fill(255, 0, 40);
    const context = { drawImage() {}, getImageData: () => ({ data: pixels }) };
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as null);
    const { result, drawn } = draws(() => useBlankPoster('with-a-picture'));
    act(() => images[0].onload?.());
    expect([result.current, drawn()]).toEqual([false, 1]);
    spy.mockRestore();
  });

  it('draws the tips only when there are some', async () => {
    const settle = () => act(async () => { await new Promise(done => setTimeout(done, 90)); });
    const none = draws(() => [usePostTipCount('1').data, usePostTopGifts('1').length], WithQueries);
    await settle();
    expect([none.result.current, none.drawn()]).toEqual([[0, 0], 1]);
    answer.rows = [{ token_id: '2', amount: 40 }, { token_id: '2', amount: 2 }];
    const some = draws(() => usePostTipCount('2').data, WithQueries);
    await settle();
    expect([some.result.current, some.drawn()]).toEqual([42, 2]);
  });

  it('leaves a post with no link alone', () => {
    let count = 0;
    const text = { toString: () => { count++; return 'Good morning'; } };
    const Post = () => <FeedLinkPreviews text={String(text)} />;
    const { container } = render(<MemoryRouter><Post /></MemoryRouter>);
    expect(container.innerHTML).toBe('');
    expect(count).toBe(1);
  });
});
