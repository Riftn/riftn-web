import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { QualityRows } from './QualityRows';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, label: string) => label }) }));
const state = vi.hoisted(() => ({ selected: 0, choices: [2160, 1440, 720] }));
vi.mock('@/lib/hls-vod', () => ({
  videoQuality: () => state,
  readNativeChoices: async () => {},
  selectVideoQuality: (_el: HTMLVideoElement, size: number) => { state.selected = size; },
}));

it('shows only available choices, selects a full row and returns to Auto in one menu', () => {
  render(<QualityRows video={document.createElement('video')} />);
  const open = () => fireEvent.click(screen.getByRole('button', { name: /Quality/ }));
  open();
  expect(screen.queryByText('1080p')).toBeNull();
  expect(screen.getByRole('button', { name: 'Auto', pressed: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: '1440p' }).classList.contains('w-full')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '2160p (4K)' }));
  expect(screen.queryByText('1440p')).toBeNull();
  open();
  expect(screen.getByRole('button', { name: '2160p (4K)', pressed: true })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Auto' }));
  expect(state.selected).toBe(0);
  expect(screen.getAllByRole('button')).toHaveLength(1);
});
