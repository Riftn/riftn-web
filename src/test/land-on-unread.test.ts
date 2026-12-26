import { afterEach, expect, it, vi } from 'vitest';
import { landOnUnread } from '@/lib/land-on-unread';

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

function chat(markerAt: number | null) {
  const list = document.createElement('div');
  if (markerAt !== null) {
    const marker = document.createElement('div');
    marker.dataset.chatUnreadMarker = '';
    list.append(marker);
    marker.getBoundingClientRect = () => ({ top: 100 + markerAt - list.scrollTop }) as DOMRect;
  }
  list.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
  document.body.append(list);
  return list;
}

it('puts the unread line just under the top edge', () => {
  const list = chat(2700);
  list.scrollTop = 13000;
  landOnUnread(list, 8);
  expect(list.scrollTop).toBe(2692);
  expect(list.style.display).toBe('');
});

it('stays put without one', () => {
  const list = chat(null);
  list.scrollTop = 500;
  landOnUnread(list, 8);
  expect(list.scrollTop).toBe(500);
});
