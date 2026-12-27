import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ImmersiveChatList } from './ImmersiveChatList';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, label: string) => label }) }));
afterEach(cleanup);

function setup() {
  render(<div data-im-inbox><ImmersiveChatList>Inbox</ImmersiveChatList><section /></div>);
  const list = screen.getByText('Inbox');
  const divider = screen.getByRole('separator');
  const width = () => list.style.getPropertyValue('--chat-list-width');
  Object.defineProperty(list, 'offsetWidth', { get: () => parseInt(width(), 10) || 350 });
  return { divider, width };
}

it('drags from the existing width and stops when the pointer is released', () => {
  const { divider, width } = setup();
  const capture = vi.fn();
  Object.defineProperty(divider, 'setPointerCapture', { value: capture });
  const pointer = (type: string, clientX: number) => fireEvent(divider, Object.assign(
    new MouseEvent(type, { bubbles: true, clientX }), { isPrimary: true, pointerId: 7 },
  ));
  expect(width()).toBe('');
  pointer('pointerdown', 510);
  expect(capture).toHaveBeenCalledWith(7);
  pointer('pointermove', 550);
  expect(width()).toBe('390px');
  pointer('lostpointercapture', 550);
  pointer('pointermove', 700);
  expect(width()).toBe('390px');
  fireEvent.doubleClick(divider);
  expect(width()).toBe('');
});

it('resizes by keyboard and restores the theme width', () => {
  const { divider, width } = setup();
  fireEvent.keyDown(divider, { key: 'ArrowRight' });
  expect(width()).toBe('358px');
  fireEvent.keyDown(divider, { key: 'Home' });
  fireEvent.keyDown(divider, { key: 'ArrowLeft' });
  expect(width()).toBe('280px');
  fireEvent.keyDown(divider, { key: 'Enter' });
  expect(width()).toBe('');
});
