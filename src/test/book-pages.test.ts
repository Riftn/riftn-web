import { describe, expect, it, vi } from 'vitest';
import { isRtlBook, pageOfAnchor } from '@/lib/book-pages';

const pages = [
  [{ para: 0, start: 0, end: 400 }],
  [{ para: 0, start: 400, end: 520 }, { para: 1, start: 0, end: 90 }],
  [{ para: 1, start: 90, end: 300 }],
];

describe('book pages', () => {
  it('finds the page a word is on after the text size changes', () => {
    expect(pageOfAnchor(pages, 0, 0)).toBe(0);
    expect(pageOfAnchor(pages, 0, 399)).toBe(0);
    expect(pageOfAnchor(pages, 0, 400)).toBe(1);
    expect(pageOfAnchor(pages, 1, 20)).toBe(1);
    expect(pageOfAnchor(pages, 1, 90)).toBe(2);
    expect(pageOfAnchor(pages, 9, 0)).toBe(2);
  });

  it('turns Arabic and Hebrew books from the other side', () => {
    expect(isRtlBook('ar')).toBe(true);
    expect(isRtlBook('he-IL')).toBe(true);
    expect(isRtlBook('en')).toBe(false);
    expect(isRtlBook('tr')).toBe(false);
  });
});

describe('saving your place', () => {
  it('sends a share of the chapter, so one percent is not "finished"', async () => {
    vi.resetModules();
    const calls: unknown[] = [];
    vi.doMock('@/lib/api/dehub/core', async (real) => ({
      ...(await real<Record<string, unknown>>()),
      apiCall: (_u: string, o: { body?: unknown }) => { calls.push(o?.body); return Promise.resolve({ result: {} }); },
    }));
    const { booksApi } = await import('@/lib/api/dehub/books');
    await booksApi.progress('b', 3, 1).catch(() => undefined);
    expect(JSON.stringify(calls[0])).toContain('0.01');
  });
});
