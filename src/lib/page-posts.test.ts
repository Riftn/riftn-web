import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdPageRow, pageRow, takePageRow } from './page-posts';

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('the row a page is about, asked for before the app', () => {
  afterEach(() => { vi.useRealTimers(); window.history.replaceState(null, '', '/'); void takePageRow(); });

  it('is there for the first drawing once it has come', async () => {
    window.history.replaceState(null, '', '/stages/60');
    holdPageRow(Promise.resolve({ short_id: 60 }));
    expect(pageRow()).toBeUndefined();
    await settle();
    expect(pageRow()).toEqual({ short_id: 60 });
  });

  it('can be waited for, by one', async () => {
    window.history.replaceState(null, '', '/stages/60');
    holdPageRow(Promise.resolve({ short_id: 60 }));
    await expect(takePageRow()).resolves.toEqual({ short_id: 60 });
    expect(takePageRow()).toBeNull();
  });

  it('belongs to that address only, and not for long', async () => {
    window.history.replaceState(null, '', '/stages/60');
    holdPageRow(Promise.resolve({ short_id: 60 }));
    await settle();
    window.history.replaceState(null, '', '/stages/61');
    expect(pageRow()).toBeUndefined();
    window.history.replaceState(null, '', '/stages/60');
    const now = performance.now();
    vi.spyOn(performance, 'now').mockReturnValue(now + 60_000);
    expect(pageRow()).toBeUndefined();
    vi.restoreAllMocks();
  });
});
