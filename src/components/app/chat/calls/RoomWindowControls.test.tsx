import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dragRoomSize, readRoomSize } from '@/lib/room-window';
import { RoomWindowControls } from './RoomWindowControls';

const MAX = { width: 1600, height: 900 };

function room() {
  const view = render(<div className="call-stage"><div className="call-stage__win"><RoomWindowControls /></div></div>);
  const stage = view.container.querySelector<HTMLElement>('.call-stage')!;
  const win = view.container.querySelector<HTMLElement>('.call-stage__win')!;
  Object.defineProperty(win, 'offsetWidth', { value: 800 });
  Object.defineProperty(win, 'offsetHeight', { value: 500 });
  return { ...view, stage, grip: view.container.querySelector<HTMLElement>('[data-corner="se"]')! };
}

beforeEach(() => {
  localStorage.clear();
  HTMLElement.prototype.setPointerCapture = vi.fn();
  Object.assign(window, { innerWidth: 1680, innerHeight: 938 });
});
afterEach(() => { vi.restoreAllMocks(); });

it('keeps the corner under the pointer and inside the screen', () => {
  expect(dragRoomSize({ width: 800, height: 500 }, 50, 30, 1, 1, MAX)).toEqual({ width: 900, height: 560 });
  expect(dragRoomSize({ width: 800, height: 500 }, -50, -30, -1, -1, MAX)).toEqual({ width: 900, height: 560 });
  expect(dragRoomSize({ width: 800, height: 500 }, 9999, -9999, 1, 1, MAX)).toEqual({ width: 1600, height: 440 });
});

it('remembers a dragged size and a double click brings the usual one back', () => {
  const first = room();
  // jsdom has no PointerEvent with coordinates; a mouse event of that name carries them.
  const point = (type: string, clientX: number, clientY: number) =>
    fireEvent(first.grip, new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }));
  point('pointerdown', 0, 0);
  point('pointermove', 50, 30);
  point('pointerup', 50, 30);
  expect(readRoomSize()).toEqual({ width: 900, height: 560 });
  first.unmount();
  const again = room();
  expect(again.stage.style.getPropertyValue('--room-own-w')).toBe('900px');
  fireEvent.doubleClick(again.grip);
  expect(again.stage.dataset.roomSized).toBeUndefined();
  expect(readRoomSize()).toBeNull();
});

it('fills the screen and goes back with the same button or Esc', () => {
  const { stage } = room();
  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
  expect(stage.dataset.roomFull).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }));
  expect(stage.dataset.roomFull).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Full screen' }));
  fireEvent(document, new Event('fullscreenchange'));
  expect(stage.dataset.roomFull).toBeUndefined();
});
