import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { WhoPanel } from './InPrivate';
import type { SquareLine } from './useSquare';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('times each visitor separately and leaves replacement actions open', () => {
  vi.useFakeTimers();
  const close = vi.fn();
  const panel = (n: number, name: string) => <WhoPanel who={{ n, name }} head={{ current: () => {} }}
    square={{ me: { signedIn: true } } as SquareLine} refused={why => why}
    onWhisper={vi.fn()} signIn={vi.fn()} onClose={close} />;
  const view = render(panel(1, ''));
  vi.advanceTimersByTime(1500);
  view.rerender(panel(2, 'Guest 12AF'));
  vi.advanceTimersByTime(1999);
  expect(close).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(close).toHaveBeenCalledTimes(1);
  view.rerender(panel(3, ''));
  vi.advanceTimersByTime(1000);
  view.rerender(panel(3, '@ava'));
  vi.advanceTimersByTime(3000);
  expect(close).toHaveBeenCalledTimes(1);
  expect(view.getAllByRole('button')).toHaveLength(2);
});
