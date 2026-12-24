import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { autoChaptersShown } from '@/lib/watch-chapters';

vi.mock('@/hooks/use-video-transcript', () => ({
  useVideoTranscript: () => ({ transcript: { status: 'ready', chapters: [{ start: 0, title: 'Worked out' }, { start: 9, title: 'Second' }] } }),
}));
vi.mock('@/components/app/post-stage/VideoMoments', () => ({ useVideoSecond: () => 0 }));

import WatchChapters from '@/components/app/post-stage/WatchChapters';

const show = (description: string, auto: boolean) =>
  render(<WatchChapters video={{ id: '1', description } as never} player={{ duration: 30 } as never} auto={auto} />);

it('is on until the creator turns it off', () => {
  expect(autoChaptersShown(undefined)).toBe(true);
  expect(autoChaptersShown({ autoChapters: 'shown' })).toBe(true);
  expect(autoChaptersShown({ autoChapters: 'hidden' })).toBe(false);
});

it('drops only the automatic chapters when it is off', () => {
  const on = show('', true);
  expect(screen.getByText('Worked out')).toBeTruthy();
  on.unmount();
  expect(show('', false).container.innerHTML).toBe('');
  show('0:00 Mine\n0:08 Also mine', false);
  expect(screen.getByText('Mine')).toBeTruthy();
});
