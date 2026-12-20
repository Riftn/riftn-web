import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setSignInSheetState } from '@/lib/sign-in-handoff';
import { SignInHandoff } from './SignInHandoff';

const auth = vi.hoisted(() => ({
  isAuthenticated: false,
  requiresUsername: false,
  user: null as { address: string; username: string; avatarImageUrl?: string } | null,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/app/BadgeIcon', () => ({ BadgeIcon: () => null }));
vi.mock('@/lib/media-url', () => ({ buildAvatarUrl: (_address: string, url: string) => url }));
vi.mock('@/lib/arrival-look', () => ({
  useArrivalLook: () => 'rift',
  ARRIVAL_INTRO_MS: { rift: 1100 },
}));

const sheet = Symbol('login-sheet');

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(auth, { isAuthenticated: false, requiresUsername: false, user: null });
});

afterEach(() => {
  cleanup();
  setSignInSheetState(sheet, null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['missing', 'broken', 'slow'] as const)('shows the initial for a %s avatar', (photo) => {
  const request = { onload: null as (() => void) | null, onerror: null as (() => void) | null, src: '' };
  vi.stubGlobal('Image', vi.fn(function () { return request; }));
  const view = render(<SignInHandoff />);
  act(() => setSignInSheetState(sheet, 'waiting'));
  act(() => vi.advanceTimersByTime(1500));

  auth.isAuthenticated = true;
  auth.user = { address: 'alice', username: 'alice', avatarImageUrl: photo === 'missing' ? undefined : '/avatar.png' };
  act(() => setSignInSheetState(sheet, 'closed'));
  view.rerender(<SignInHandoff />);
  if (photo === 'broken') act(() => request.onerror?.());

  act(() => vi.advanceTimersByTime(photo === 'slow' ? 650 : 1));
  const status = screen.getByRole('status', { name: 'alice' });
  expect(status).toHaveAttribute('data-phase', 'open');
  expect(status.querySelector('.signin-rift__initial')).toHaveTextContent('A');
  expect(status.querySelector('img')).toBeNull();

  if (photo === 'slow') {
    act(() => request.onload?.());
    expect(status.querySelector('img')).toHaveAttribute('src', '/avatar.png');
  }
});

it.each([390, 1280])('holds the blackout through sheet dismissal and reveal at %i px', (width) => {
  vi.stubGlobal('innerWidth', width);
  const view = render(<SignInHandoff />);
  act(() => setSignInSheetState(sheet, 'waiting'));
  const status = screen.getByRole('status');
  const veil = status.querySelector<HTMLElement>('.signin-rift__veil')!;
  const frame = status.querySelector<HTMLElement>('.signin-rift__frame')!;
  const square = (x: number, y: number, size: number): DOMRect => ({
    x, y, left: x, top: y, right: x + size, bottom: y + size, width: size, height: size, toJSON: () => ({}),
  });
  frame.getBoundingClientRect = () => square(120, 240, 120);
  expect(veil.style.opacity).toBe('1');

  act(() => setSignInSheetState(sheet, 'closed'));
  auth.isAuthenticated = true;
  auth.user = { address: 'alice', username: 'alice' };
  view.rerender(<SignInHandoff />);
  expect(status).toHaveAttribute('data-phase', 'arriving');
  expect(veil.style.opacity).toBe('1');
  act(() => vi.advanceTimersByTime(1100));
  expect(status).toHaveAttribute('data-phase', 'open');
  act(() => vi.advanceTimersByTime(930));
  // The destination hasn't mounted yet, so the app must still be hidden.
  expect(veil.style.opacity).toBe('1');
  expect(frame.style.transform).toBe('');

  const destination = document.createElement('div');
  destination.setAttribute('data-own-avatar', width < 768 ? 'profile-tab' : '');
  destination.style.visibility = 'visible';
  destination.getBoundingClientRect = () => square(12, 16, 40);
  view.container.appendChild(destination);
  act(() => vi.advanceTimersByTime(100));
  expect(status).toHaveAttribute('data-phase', 'flying');
  expect(frame.style.transform).toContain('translate(');
  expect(veil.style.opacity).toBe('0');
  expect(destination.style.visibility).toBe('hidden');
  act(() => vi.advanceTimersByTime(520));
  expect(destination.style.visibility).toBe('visible');
  act(() => vi.advanceTimersByTime(200));
  expect(screen.queryByRole('status')).toBeNull();
});

it('keeps the veil opaque during retries and exits when no landing target mounts', () => {
  const view = render(<SignInHandoff />);
  act(() => setSignInSheetState(sheet, 'waiting'));
  act(() => vi.advanceTimersByTime(1500));
  auth.isAuthenticated = true;
  auth.user = { address: 'alice', username: 'alice' };
  act(() => setSignInSheetState(sheet, 'closed'));
  view.rerender(<SignInHandoff />);
  act(() => vi.advanceTimersByTime(1));
  const status = screen.getByRole('status', { name: 'alice' });
  act(() => vi.advanceTimersByTime(1100));
  expect(status).toHaveAttribute('data-phase', 'open');
  expect(status.querySelector<HTMLElement>('.signin-rift__veil')!.style.opacity).toBe('1');
  act(() => vi.advanceTimersByTime(800));
  expect(status).toHaveAttribute('data-phase', 'leaving');
  act(() => vi.advanceTimersByTime(260));
  expect(screen.queryByRole('status')).toBeNull();
});

it('ends reduced-motion sign-in without a reveal timer or avatar flight', () => {
  const match = window.matchMedia;
  window.matchMedia = (query) => ({ ...match(query), matches: true });
  try {
    const view = render(<SignInHandoff />);
    act(() => setSignInSheetState(sheet, 'waiting'));
    expect(screen.getByRole('status')).toHaveTextContent('loginModal.signingIn');
    auth.isAuthenticated = true;
    auth.user = { address: 'alice', username: 'alice' };
    act(() => setSignInSheetState(sheet, 'closed'));
    view.rerender(<SignInHandoff />);
    expect(screen.queryByRole('status')).toBeNull();
  } finally {
    window.matchMedia = match;
  }
});

it('clears the waiting animation after closing a signed-in wallet sheet', () => {
  auth.isAuthenticated = true;
  auth.user = { address: 'alice', username: 'alice' };
  render(<SignInHandoff />);
  act(() => setSignInSheetState(sheet, 'waiting'));
  expect(screen.getByRole('status')).toHaveAttribute('data-phase', 'waiting');

  act(() => setSignInSheetState(sheet, 'closed'));
  act(() => vi.advanceTimersByTime(600));
  expect(screen.getByRole('status')).toHaveAttribute('data-phase', 'leaving');
  act(() => vi.advanceTimersByTime(260));
  expect(screen.queryByRole('status')).toBeNull();
});

it('continues a redirect that was waiting before the handoff mounted', () => {
  setSignInSheetState(sheet, 'waiting');
  const view = render(<SignInHandoff />);
  act(() => vi.advanceTimersByTime(1500));
  auth.isAuthenticated = true;
  auth.user = { address: 'alice', username: 'alice' };
  act(() => setSignInSheetState(sheet, 'closed'));
  view.rerender(<SignInHandoff />);
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('status', { name: 'alice' })).toHaveAttribute('data-phase', 'open');
});
