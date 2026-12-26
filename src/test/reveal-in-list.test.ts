import { describe, expect, it, vi } from 'vitest';
import { revealInList } from '@/lib/focus-scroll';

const box = (top: number, height: number) => ({ top, height, bottom: top + height }) as DOMRect;

describe('showing the comment just sent', () => {
  const run = (rowTop: number, rowHeight: number) => {
    const list = document.createElement('div');
    const row = document.createElement('div');
    list.scrollTop = 0;
    list.getBoundingClientRect = () => box(100, 300);
    row.getBoundingClientRect = () => box(rowTop, rowHeight);
    row.scrollIntoView = vi.fn();
    list.scrollTo = vi.fn() as never;
    revealInList(list, row);
    expect(row.scrollIntoView).not.toHaveBeenCalled();
    return vi.mocked(list.scrollTo as (o: ScrollToOptions) => void).mock.calls[0]?.[0]?.top;
  };
  it('leaves the list alone when the row already shows', () => expect(run(200, 60)).toBeUndefined());
  it('scrolls the list just enough for a row below its fold', () => expect(run(420, 60)).toBe(88));
  it('shows a row taller than the box from its top', () => expect(run(250, 500)).toBe(142));
});
