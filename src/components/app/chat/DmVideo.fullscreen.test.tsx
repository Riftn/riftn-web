import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { DmVideoBubble } from './DmVideo';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, o?: { defaultValue?: string }) => o?.defaultValue ?? _ }) }));

const play = vi.fn(() => Promise.resolve());
const full = vi.fn(() => Promise.resolve());
beforeEach(() => {
  play.mockClear(); full.mockClear();
  HTMLMediaElement.prototype.play = play as never;
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLElement.prototype.requestFullscreen = full as never;
});

it('opens a chat video full screen without the tap also pausing it', () => {
  render(<DmVideoBubble messageId="1" src="a.mp4" mine={false} />);
  fireEvent.click(screen.getByLabelText('Full screen'));
  expect(full).toHaveBeenCalledTimes(1);
  expect(play).toHaveBeenCalledTimes(1);
});

it('keeps a view-once video and a turned one in the chat', () => {
  const { rerender } = render(<DmVideoBubble messageId="2" src="a.mp4" mine={false} destruct={{ mode: 'view' } as never} />);
  expect(screen.queryByLabelText('Full screen')).toBeNull();
  rerender(<DmVideoBubble messageId="2" src="a.mp4" mine={false} options={{ rotate: 90 } as never} />);
  expect(screen.queryByLabelText('Full screen')).toBeNull();
});
