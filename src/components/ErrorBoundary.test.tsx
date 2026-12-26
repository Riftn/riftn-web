import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n/copy', () => ({ translateCopy: () => '' }));
vi.mock('@/components/TranslationText', () => ({ TranslationText: () => null }));
vi.mock('lucide-react', () => ({ AlertTriangle: () => null }));
vi.mock('@/components/ui/cut-icons/refresh', () => ({ default: () => null }));
vi.mock('@/components/ui/cut-icons/home', () => ({ default: () => null }));
vi.mock('@/components/ui/button', () => ({ Button: () => null }));
vi.mock('@/lib/assistant', () => ({ ASSISTANT_AVATAR: '' }));
const recovery = vi.hoisted(() => ({ result: 'reloading' as 'reloading' | 'exhausted' }));
vi.mock('@/lib/lazy-with-retry', () => ({
  CHUNK_RECOVERY_MAX_MS: 13_500,
  isChunkLoadError: (error: Error) => !error.message.startsWith('odd row'),
  recoverFromChunkError: () => recovery.result,
}));

import { ErrorBoundary, walledRow } from './ErrorBoundary';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); recovery.result = 'reloading'; });

it('keeps a recovery action visible if a chunk reload never navigates', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  function BrokenPage(): React.ReactNode {
    throw new Error('Failed to fetch dynamically imported module');
  }
  render(
    <ErrorBoundary fallback={<button>Reload page</button>}>
      <BrokenPage />
    </ErrorBoundary>,
  );
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument();
});

function StaleChunkPage(): React.ReactNode {
  throw new Error('Failed to fetch dynamically imported module');
}

it('shows a loading state, not the crash screen, while a stale tab reloads onto the new version', () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { container } = render(
    <ErrorBoundary>
      <StaleChunkPage />
    </ErrorBoundary>,
  );
  expect(container.querySelector('[data-chunk-recovering]')).not.toBeNull();
  expect(container.querySelector('h1')).toBeNull();
  // Still waiting while the recovery itself may be waiting for the file.
  act(() => { vi.advanceTimersByTime(13_500); });
  expect(container.querySelector('[data-chunk-recovering]')).not.toBeNull();
  expect(container.querySelector('h1')).toBeNull();
  // The reload never happened: the crash screen and its buttons take over.
  act(() => { vi.advanceTimersByTime(6_000); });
  expect(container.querySelector('[data-chunk-recovering]')).toBeNull();
  expect(container.querySelector('h1')).not.toBeNull();
});

it('goes straight to the crash screen once both reloads already failed', () => {
  recovery.result = 'exhausted';
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { container } = render(
    <ErrorBoundary>
      <StaleChunkPage />
    </ErrorBoundary>,
  );
  expect(container.querySelector('[data-chunk-recovering]')).toBeNull();
  expect(container.querySelector('h1')).not.toBeNull();
});

describe('walledRow', () => {
  const Row = walledRow(function Row({ item }: { item: { id: number; text: string } }) {
    if (item.text.includes('%')) throw new Error(`odd row ${item.id}`);
    return <p>{item.text}</p>;
  }, (props) => props.item, 'Row');

  const list = (texts: string[]) => texts.map((text, id) => <Row key={id} item={{ id, text }} />);

  it('leaves out the row that cannot be drawn and keeps the list', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(<div>{list(['first', 'riftn.com/%', 'last'])}</div>);
    expect(container.innerHTML).toBe('<div><p>first</p><p>last</p></div>');
  });

  it('draws the row again once what it shows has changed', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, rerender } = render(<div>{list(['first', 'riftn.com/%'])}</div>);
    expect(container.innerHTML).toBe('<div><p>first</p></div>');
    rerender(<div>{list(['first', 'edited'])}</div>);
    expect(container.innerHTML).toBe('<div><p>first</p><p>edited</p></div>');
  });
});
