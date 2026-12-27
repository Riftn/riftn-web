import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useCardVolume, volumeKeyOwner } from '@/components/app/video/video-volume-keys';
import { getMediaVolume } from '@/lib/video-preferences';

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

function frame() {
  const element = document.createElement('div');
  element.dataset.videoVolumeFrame = '';
  document.body.append(element);
  return element;
}

function arrow(key = 'ArrowUp', options: KeyboardEventInit = {}) {
  return new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true, ...options });
}

it('routes both arrows to the hovered card over a different focused card', () => {
  const first = frame();
  const second = frame();
  expect(volumeKeyOwner(arrow(), second, false, false)).toBeNull();
  fireEvent.mouseOver(second);
  for (const key of ['ArrowUp', 'ArrowDown']) {
    const event = arrow(key);
    expect(volumeKeyOwner(event, first, true, false)).toBeNull();
    expect(volumeKeyOwner(event, second, false, false)).toBe('hover');
  }
  fireEvent.mouseOut(second);
  expect(volumeKeyOwner(arrow(), second, false, false)).toBeNull();
  expect(volumeKeyOwner(arrow(), first, true, false)).toBe('focus');
});

it('leaves fullscreen in control and ignores other keys, modifiers and consumed events', () => {
  const first = frame();
  const second = frame();
  fireEvent.mouseOver(second);
  first.dataset.videoFullscreen = 'true';
  expect(volumeKeyOwner(arrow(), first, false, true)).toBe('focus');
  expect(volumeKeyOwner(arrow(), second, true, false)).toBeNull();
  delete first.dataset.videoFullscreen;
  const consumed = arrow();
  consumed.preventDefault();
  for (const event of [consumed, arrow('ArrowLeft'), arrow('ArrowDown', { shiftKey: true }), arrow('ArrowUp', { ctrlKey: true })]) {
    expect(volumeKeyOwner(event, second, false, false)).toBeNull();
  }
});

it('leaves typing and focused controls alone', () => {
  const card = frame();
  fireEvent.mouseOver(card);
  for (const tag of ['input', 'textarea', 'button', 'select', 'div']) {
    const control = card.appendChild(document.createElement(tag));
    if (tag === 'div') control.setAttribute('role', 'slider');
    const event = arrow();
    control.dispatchEvent(event);
    expect(volumeKeyOwner(event, card, false, false)).toBeNull();
  }
});

it('keeps a hover change local even with another instance of the same video', () => {
  const shared = getMediaVolume();
  const first = renderHook((id) => useCardVolume(id), { initialProps: 'a' });
  const second = renderHook(() => useCardVolume('a'));
  act(() => first.result.current.changeVolume(0.3, true));
  expect(first.result.current.volume).toBe(0.3);
  expect(second.result.current.volume).toBe(shared);
  expect(getMediaVolume()).toBe(shared);
  first.rerender('b');
  expect(first.result.current.volume).toBe(shared);
});
