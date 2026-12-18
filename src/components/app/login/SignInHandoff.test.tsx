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
