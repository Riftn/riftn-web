import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useShareControls } from './useShareControls';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function Stage({ scope, pinned = false }: { scope: string | null; pinned?: boolean }) {
  const { target, hidden } = useShareControls(scope);
  return <>{!pinned && target}{!hidden && <span>Dock</span>}</>;
}

it('toggles from the share only and resets when pinned or replaced', () => {
  const view = render(<Stage scope={null} />);
  expect(screen.queryByRole('button')).toBeNull();
  view.rerender(<Stage scope="one" />);
  const toggle = () => fireEvent.click(screen.getByRole('button'), { detail: 0 });
  toggle();
  expect(screen.queryByText('Dock')).toBeNull();
  toggle();
  expect(screen.getByText('Dock')).toBeTruthy();
  toggle();
  view.rerender(<Stage scope="one" pinned />);
  expect(screen.getByText('Dock')).toBeTruthy();
  view.rerender(<Stage scope="one" />);
  toggle();
  view.rerender(<Stage scope="two" />);
  expect(screen.getByText('Dock')).toBeTruthy();
});

it('ignores a drag and a cancelled gesture, then accepts two taps', () => {
  const view = render(<Stage scope="one" />);
  const button = view.container.querySelector('button')!;
  const pointer = (type: string, x: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x });
    Object.defineProperty(event, 'isPrimary', { value: true });
    fireEvent(button, event);
  };
  const click = () => fireEvent.click(button, { detail: 1, clientX: 8 });
  pointer('pointerdown', 8);
  pointer('pointermove', 50);
  click();
  expect(view.container.textContent).toBe('Dock');
  pointer('pointerdown', 8);
  pointer('pointercancel', 8);
  click();
  expect(view.container.textContent).toBe('Dock');
  pointer('pointerdown', 8);
  click();
  expect(view.container.textContent).toBe('');
  pointer('pointerdown', 8);
  click();
  expect(view.container.textContent).toBe('Dock');
});
