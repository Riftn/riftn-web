import { act, cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AfterSignIn } from './AfterSignIn';
import { askSignIn } from '@/lib/ask-sign-in';

const auth = vi.hoisted(() => ({
  openLoginModal: vi.fn(), isLoading: false, isAuthenticated: false, walletAddress: null as string | null,
  isConnecting: false, isProcessingRedirect: false, requiresUsername: false,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth, useIsConnecting: () => auth.isConnecting, useLoginSheet: () => ({ isLoginModalOpen: false }) }));
vi.mock('@/lib/two-factor-login', () => ({ useTwoFactorPrompt: () => null }));

const tree = () => <MemoryRouter><AfterSignIn /></MemoryRouter>;

beforeEach(() => {
  auth.openLoginModal.mockClear();
  auth.isLoading = false;
  auth.isAuthenticated = false;
});
afterEach(cleanup);

it('opens the sign-in sheet for code that has no auth context of its own', () => {
  render(tree());
  act(() => askSignIn({ path: '/arcade/gods-eye' }));
  expect(auth.openLoginModal).toHaveBeenCalledWith({ path: '/arcade/gods-eye' });
});

it('never asks someone who is signed in', () => {
  auth.isAuthenticated = true;
  render(tree());
  act(() => askSignIn());
  expect(auth.openLoginModal).not.toHaveBeenCalled();
});

it('waits for a saved session, then asks only if there was none', () => {
  auth.isLoading = true;
  const view = render(tree());
  act(() => askSignIn());
  expect(auth.openLoginModal).not.toHaveBeenCalled();
  auth.isLoading = false;
  view.rerender(tree());
  expect(auth.openLoginModal).toHaveBeenCalledTimes(1);

  auth.openLoginModal.mockClear();
  auth.isLoading = true;
  view.rerender(tree());
  act(() => askSignIn());
  auth.isLoading = false;
  auth.isAuthenticated = true;
  view.rerender(tree());
  expect(auth.openLoginModal).not.toHaveBeenCalled();
});
