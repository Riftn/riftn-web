import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { VideoSoundButton } from './VideoSoundButton';

it('says when the sound is off, and waits while the silent copy is made', () => {
  const toggle = vi.fn();
  const view = render(<VideoSoundButton media={{}} onToggle={toggle} />);
  expect(screen.queryByRole('status')).toBeNull();
  fireEvent.click(screen.getByRole('button'));
  expect(toggle).toHaveBeenCalledTimes(1);
  view.rerender(<VideoSoundButton media={{ soundPending: true }} onToggle={toggle} />);
  expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  view.rerender(<VideoSoundButton media={{ soundOriginal: new File([], 'a.mp4') }} onToggle={toggle} />);
  expect(screen.getByRole('status').textContent).toBe('Sound off');
  expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true');
});
