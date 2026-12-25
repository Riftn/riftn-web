import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EditPostSheet } from './EditPostSheet';

vi.mock('@/lib/overlay-open', () => ({ OverlayOpenTracker: () => null }));
vi.mock('@/lib/body-scroll-lock', () => ({ lockDocumentScroll: () => () => {} }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps the active edit field above Save without resetting the draft or scrolling the page', () => {
  vi.useFakeTimers();
  const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 });
  vi.stubGlobal('visualViewport', viewport);
  vi.stubGlobal('innerHeight', 800);
  const props = {
    open: true, onClose: vi.fn(), onSave: vi.fn(), saving: false, busy: false,
    title: 'Edit', saveLabel: 'Save', cancelLabel: 'Cancel', closeLabel: 'Close',
    tabs: [{ id: 'post', label: 'Post', content: <>
      <input id="edit-title" defaultValue="Existing title" />
      <textarea id="edit-description" defaultValue="Existing description" />
    </> }],
  };
  const view = render(<EditPostSheet {...props} />);
  const body = document.querySelector<HTMLElement>('[data-ep-body]')!;
  const title = body.querySelector('input')!;
  const description = body.querySelector('textarea')!;
  body.scrollTop = 90;
  document.body.scrollTop = 475;
  const rect = (top: number, height: number) => ({ top, bottom: top + height, height } as DOMRect);
  body.getBoundingClientRect = () => rect(160 + viewport.offsetTop, viewport.height - 220);
  title.getBoundingClientRect = () => rect(160 + viewport.offsetTop + 112 - body.scrollTop, 40);
  description.getBoundingClientRect = () => rect(160 + viewport.offsetTop + 260 - body.scrollTop, 100);
  const frame = () => act(() => { vi.advanceTimersByTime(48); });
  frame();
  description.focus();
  fireEvent.change(description, { target: { value: 'Unsaved description' } });
  description.setSelectionRange(3, 8);
  viewport.height = 420;
  viewport.offsetTop = 68;
  viewport.dispatchEvent(new Event('resize'));
  frame();
  expect(description.getBoundingClientRect().bottom).toBeLessThanOrEqual(body.getBoundingClientRect().bottom);
  expect(document.activeElement).toBe(description);
  expect([description.selectionStart, description.selectionEnd]).toEqual([3, 8]);
  const offset = body.scrollTop;
  viewport.offsetTop = 22;
  viewport.dispatchEvent(new Event('scroll'));
  frame();
  expect(body.scrollTop).toBe(offset);
  title.focus();
  title.setSelectionRange(2, 4);
  frame();
  expect(title.getBoundingClientRect().top).toBeGreaterThanOrEqual(body.getBoundingClientRect().top);
  expect([title.selectionStart, title.selectionEnd]).toEqual([2, 4]);
  body.scrollTop = 180;
  view.rerender(<EditPostSheet {...props} tabs={[...props.tabs]} />);
  frame();
  expect(body.scrollTop).toBe(180);
  expect(document.activeElement).toBe(title);
  expect(description.value).toBe('Unsaved description');
  expect(document.body.scrollTop).toBe(475);
  expect(props.onSave).not.toHaveBeenCalled();
  expect(props.onClose).not.toHaveBeenCalled();
  view.unmount();
  document.body.scrollTop = 0;
});
