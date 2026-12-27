import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const escapes = vi.fn();
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') escapes(); };

// Each test loads the module afresh: the last one's listener must not answer too.
const wired: EventListener[] = [];
const listen = window.addEventListener.bind(window);

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, cb: EventListener, opts?: boolean) => {
    if (type === 'popstate') wired.push(cb);
    listen(type, cb, opts);
  }) as typeof window.addEventListener);
  escapes.mockClear();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
  window.history.replaceState({ idx: 0 }, '', '/#access_token=abc&refresh_token=def');
  document.addEventListener('keydown', onKey);
});
afterEach(() => {
  cleanup();
  document.removeEventListener('keydown', onKey);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  wired.splice(0).forEach((cb) => window.removeEventListener('popstate', cb));
});

describe('Android Back entry for open sheets', () => {
  it('keeps the sheet open when the address changes under it (sign-in return clearing its token)', async () => {
    const { OverlayOpenTracker } = await import('@/lib/overlay-open');
    render(<OverlayOpenTracker />);
    // What supabase-js does after reading the token: location.hash = ''.
    act(() => {
      window.history.pushState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });
    expect(escapes).not.toHaveBeenCalled();
    // A fresh Back entry now sits on the cleaned address.
    expect((window.history.state as Record<string, unknown>)?.__dehubOverlay).toBe(true);
  });

  it('still closes the top sheet on a real Back', async () => {
    const { OverlayOpenTracker } = await import('@/lib/overlay-open');
    render(<OverlayOpenTracker />);
    const href = window.location.href;
    act(() => {
      // Back off the entry: same address, the entry's state is gone.
      window.history.replaceState({ idx: 0 }, '', href);
      window.dispatchEvent(new PopStateEvent('popstate', { state: { idx: 0 } }));
    });
    expect(escapes).toHaveBeenCalledTimes(1);
  });
});

describe('Android Back entry for full-screen viewers', () => {
  const tick = () => act(async () => { await new Promise((done) => setTimeout(done, 30)); });
  const depth = () => (window.history.state as Record<string, unknown>)?.__riftnViewers;
  const setup = async () => {
    const { useBackCloses, OverlayOpenTracker } = await import('@/lib/overlay-open');
    const back = vi.fn();
    const Page = ({ open, sheet }: { open: boolean; sheet?: boolean }) => {
      useBackCloses(open, back);
      return sheet ? <OverlayOpenTracker /> : null;
    };
    return { back, Page };
  };

  it('Back closes the viewer and stays on the page under it', async () => {
    const { back, Page } = await setup();
    const view = render(<Page open />);
    await tick();
    expect(depth()).toBe(1);
    back.mockImplementation(() => view.rerender(<Page open={false} />));
    window.history.back();
    await tick();
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.history.state).toEqual({ idx: 0 });
  });

  it('closing it any other way takes the entry away again', async () => {
    const { back, Page } = await setup();
    const view = render(<Page open />);
    await tick();
    view.rerender(<Page open={false} />);
    await tick();
    expect(window.history.state).toEqual({ idx: 0 });
    expect(back).not.toHaveBeenCalled();
  });

  it('a sheet over the viewer closes first, then the viewer', async () => {
    const { back, Page } = await setup();
    const view = render(<Page open />);
    await tick();
    view.rerender(<Page open sheet />);
    await tick();
    window.history.back();
    await tick();
    expect(escapes).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
    view.rerender(<Page open />);
    await tick();
    expect(depth()).toBe(1);
    window.history.back();
    await tick();
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('a page opened from the viewer goes back to the page under it, not to nothing', async () => {
    const { Page } = await setup();
    const view = render(<Page open />);
    await tick();
    window.history.pushState({ idx: 1 }, '', '/someone');
    view.rerender(<Page open={false} />);
    await tick();
    expect(window.location.pathname).toBe('/someone');
    window.history.back();
    await tick();
    expect(window.history.state).toEqual({ idx: 0 });
  });
});
