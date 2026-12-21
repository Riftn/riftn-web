import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ChristmasIntro from './ChristmasIntro';

vi.mock('./christmasScene', () => ({ playChristmasScene: () => () => {} }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => 'ltr' } }),
}));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('waits 4.5 seconds before fading and ignores unrelated keys', () => {
  const done = vi.fn();
  render(<ChristmasIntro onDone={done} />);
  const intro = screen.getByRole('button');
  fireEvent.keyDown(window, { key: 'Shift' });
  act(() => { vi.advanceTimersByTime(4499); });
  expect(intro).not.toHaveAttribute('data-leaving');
  act(() => { vi.advanceTimersByTime(1); });
  expect(intro).toHaveAttribute('data-leaving');
  expect(done).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(350); });
  expect(done).toHaveBeenCalledOnce();
});

it('fades on a click anywhere on the intro and finishes only once', () => {
  const done = vi.fn();
  render(<ChristmasIntro onDone={done} />);
  const intro = screen.getByRole('button');
  fireEvent.click(intro);
  expect(intro).toHaveAttribute('data-leaving');
  act(() => { vi.advanceTimersByTime(350); });
  expect(done).toHaveBeenCalledOnce();
  act(() => { vi.advanceTimersByTime(5000); });
  expect(done).toHaveBeenCalledOnce();
});

it('shows the localized greeting while the scene loads and keeps the original deadline', async () => {
  vi.setSystemTime(new Date(2026, 11, 25));
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const stop = vi.fn();
  const playChristmasScene = vi.fn(() => stop);
  vi.doMock('./christmasScene', async () => {
    await pending;
    return { playChristmasScene };
  });
  const done = vi.fn();
  render(<ChristmasIntro onDone={done} />);
  const intro = screen.getByRole('button', { name: 'settings.christmasIntroGreeting' });
  expect(intro).toHaveTextContent('settings.christmasIntroGreeting');
  act(() => { vi.advanceTimersByTime(1200); });
  expect(intro).not.toHaveAttribute('data-ready');
  await act(async () => { release(); await vi.dynamicImportSettled(); });
  expect(intro).toHaveAttribute('data-ready');
  expect(playChristmasScene).toHaveBeenCalledWith(
    intro.querySelector('canvas'), 'golden-spiral', 'settings.christmasIntroGreeting', false,
  );
  act(() => { vi.advanceTimersByTime(3300); });
  expect(intro).toHaveAttribute('data-leaving');
  expect(stop).toHaveBeenCalledOnce();
  vi.doUnmock('./christmasScene');
});

it('never starts a late scene after the countdown was skipped', async () => {
  vi.setSystemTime(new Date(2026, 11, 24));
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const playChristmasScene = vi.fn();
  vi.doMock('./christmasScene', async () => {
    await pending;
    return { playChristmasScene };
  });
  const done = vi.fn();
  render(<ChristmasIntro onDone={done} />);
  fireEvent.click(screen.getByText('settings.christmasIntroCountdown'));
  act(() => { vi.advanceTimersByTime(350); });
  expect(done).toHaveBeenCalledOnce();
  await act(async () => { release(); await vi.dynamicImportSettled(); });
  expect(playChristmasScene).not.toHaveBeenCalled();
  vi.doUnmock('./christmasScene');
});
