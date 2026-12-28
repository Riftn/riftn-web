import { motion } from 'framer-motion';
import { reelPlayerStyle } from '@/lib/immersive-viewer';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { immersiveShortsEntry, initialSlide } from '@/lib/immersive-shorts';
import { ImmersiveSearchProvider, PageSearch, SearchHost, useImmersivePage } from '@/components/app/navigation/ImmersiveSearch';

vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'immersive' }) }));
afterEach(cleanup);

it('owns direct and pinned entries without taking over normal posts or Scroller', () => {
  expect(immersiveShortsEntry('immersive', '/shorts/', '')).toEqual({ id: undefined });
  expect(immersiveShortsEntry('immersive', '/app', '?short=42')).toEqual({ id: '42' });
  expect(immersiveShortsEntry('immersive', '/app/post/42', '?short=42')).toBeNull();
  expect(immersiveShortsEntry('scroller', '/shorts', '')).toBeNull();
  expect(immersiveShortsEntry('immersive', '/app', '')).toBeNull();
});

it('waits for the requested slide instead of playing an unrelated result', () => {
  expect(initialSlide([])).toBe(-1);
  expect(initialSlide(['a'])).toBe(0);
  expect(initialSlide(['a'], 'b')).toBe(-1);
  expect(initialSlide(['a', 'b'], 'b')).toBe(1);
});

function Layout({ path }: { path?: string }) {
  return <ImmersiveSearchProvider path={path}>
    <SearchHost />
    <PageSearch path="/stores"><input aria-label="Listings" /></PageSearch>
    {path && <PageSearch path="/settings"><input aria-label="Settings" /></PageSearch>}
    <Presentation />
  </ImmersiveSearchProvider>;
}

function Presentation() {
  return <span>{useImmersivePage() ? 'Immersive' : 'Default'}</span>;
}

it('keeps presentation through resize and gives only the active page the desktop toolbar', () => {
  const view = render(<Layout />);
  expect(screen.getByLabelText('Listings').closest('[data-im-search]')).toBeNull();
  expect(screen.getByText('Immersive')).toBeTruthy();
  view.rerender(<Layout path="/stores" />);
  expect(screen.getByLabelText('Listings').closest('[data-im-search]')).toBeTruthy();
  expect(screen.queryByLabelText('Settings')).toBeNull();
  view.rerender(<Layout path="/settings" />);
  expect(screen.queryByLabelText('Listings')).toBeNull();
  expect(screen.getByLabelText('Settings')).toBeTruthy();
  view.rerender(<Layout />);
  expect(screen.getByText('Immersive')).toBeTruthy();
  expect(screen.getAllByRole('textbox')).toHaveLength(1);
});

it('sizes the same reel before the next animation frame across resize and comments changes', () => {
  const player = (phone: boolean, comments = false, fullscreen = false, mini = false) =>
    <motion.div initial={false} style={reelPlayerStyle(phone, comments, fullscreen, mini)} />;
  const view = render(player(false));
  const node = view.container.firstElementChild as HTMLElement;
  for (const [props, height] of [
    [player(true), '100%'],
    [player(true, true), '25%'],
    [player(true, true, true), '100%'],
    [player(true, true, false, true), '100%'],
    [player(false, true), ''],
    [player(true), '100%'],
    [player(false), ''],
  ] as const) {
    view.rerender(props);
    expect(view.container.firstElementChild).toBe(node);
    expect(node.style.height).toBe(height);
  }
});
