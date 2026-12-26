import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Toaster } from 'sonner';
import { showFestiveInviteToast } from './FestiveInviteToast';

it('switches to Winter Drops and back to the theme they had', async () => {
  const setTheme = vi.fn();
  render(<Toaster />);
  act(() => { showFestiveInviteToast('hazy', setTheme); });
  const toggle = await screen.findByRole('switch');
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  expect(setTheme).not.toHaveBeenCalled();

  fireEvent.click(toggle);
  expect(setTheme).toHaveBeenLastCalledWith('winter');
  expect((await screen.findByRole('switch')).getAttribute('aria-checked')).toBe('true');

  fireEvent.click(screen.getByRole('switch'));
  expect(setTheme).toHaveBeenLastCalledWith('hazy');
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
});
