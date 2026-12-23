import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { getActivityShelfPreferences, setActivityBarHidden } from '@/lib/activity-shelf-preferences';
import { selectTodayBackground, setTodayBarHidden } from '@/lib/today-bar';
import { TodayBar, TodayCreateButton } from './TodayBar';
// Loaded up front so the first menu does not wait on its chunk.
import './TodayBarPicker';

vi.mock('react-i18next', async original => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (_key: string, fallback?: string | { defaultValue?: string }) => (typeof fallback === 'string' ? fallback : fallback?.defaultValue) ?? _key }) }));

beforeEach(() => act(() => { setActivityBarHidden(true); setTodayBarHidden(false); selectTodayBackground(-1); }));

const bar = () => {
  render(<TodayBar paused={false}><button type="button">Ask</button></TodayBar>);
  return screen.getByRole('button', { name: 'Ask' });
};

it('opens the small menu on a right click and brings the activity bar back', async () => {
  fireEvent.contextMenu(bar(), { clientX: 40, clientY: 40 });
  const show = await screen.findByRole('menuitem', { name: 'Show activity bar' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('menuitem', { name: 'Hide What’s on today?' })).toBeTruthy();
  fireEvent.click(show);
  expect(getActivityShelfPreferences().hidden).toBe(false);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
});

it('keeps the background choices inside the menu', async () => {
  act(() => selectTodayBackground(0));
  fireEvent.contextMenu(bar(), { clientX: 40, clientY: 40 });
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Bar background' }));
  expect(await screen.findByRole('button', { name: 'Original' })).toBeTruthy();
});

it('leaves a right click on the round + to the activity bar around it', () => {
  const row = vi.fn();
  render(<div onContextMenu={row}><TodayCreateButton menuOpen={false} label="Create" onCreate={() => {}}>+</TodayCreateButton></div>);
  fireEvent.contextMenu(screen.getByRole('button', { name: 'Create' }));
  expect(row).toHaveBeenCalledTimes(1);
});

it('stays open while another list scrolls by itself, and closes when the page scrolls', async () => {
  fireEvent.contextMenu(bar(), { clientX: 40, clientY: 40 });
  await screen.findByRole('menu');
  const chat = document.body.appendChild(document.createElement('div'));
  fireEvent.scroll(chat);
  expect(screen.getByRole('menuitem', { name: 'Show activity bar' })).toBeTruthy();
  fireEvent.scroll(document);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  chat.remove();
});
