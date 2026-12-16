import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ChristmasIntro from './ChristmasIntro';

vi.mock('./christmasScene', () => ({ playChristmasScene: () => () => {} }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { dir: () => 'ltr' } }),
}));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('waits five seconds before fading and ignores unrelated keys', () => {
  const done = vi.fn();
  render(<ChristmasIntro onDone={done} />);
  const intro = screen.getByRole('button');
  fireEvent.keyDown(window, { key: 'Shift' });
  act(() => { vi.advanceTimersByTime(4999); });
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
