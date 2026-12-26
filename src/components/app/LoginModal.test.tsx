import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LoginModal } from './LoginModal';

const auth = vi.hoisted(() => ({
  walletPhase: 'none', isProcessingRedirect: false, loginIntent: 'signin', requiresUsername: false,
}));
vi.mock('@/contexts/AuthContext', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => auth, useIsConnecting: () => false, useLoginSheet: () => auth }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }), Trans: ({ defaults }: { defaults?: string }) => <>{defaults}</> }));
vi.mock('@/hooks/use-keyboard-open', () => ({ useKeyboardSafeSheet: () => ({ style: null }) }));
vi.mock('@/components/app/login/LoginModalBody', () => ({ LoginModalBody: () => <button>Sign in with Apple</button> }));
vi.mock('@/components/app/login/LoginProfileStep', () => ({ LoginProfileStep: () => <input aria-label="Username" /> }));
vi.mock('@/lib/passkey-support', () => ({ checkPasskeySupport: async () => true, usePasskeySupport: () => true }));
vi.mock('@/components/app/DeHubLoader', () => ({ ButtonLoader: () => <span>Loading</span> }));
vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ children, open, onOpenChange, dismissible }: { children: ReactNode; open: boolean; onOpenChange: (open: boolean) => void; dismissible: boolean }) => open ? (
    <section data-testid="sheet" data-dismissible={String(dismissible)}>
      <button onClick={() => onOpenChange(false)}>Close sheet</button>{children}
    </section>
  ) : null,
  DrawerContent: ({ children, ...props }: { children: ReactNode; className?: string; 'data-login-stack-sheet'?: string }) => <div {...props}>{children}</div>,
  DrawerHeader: ({ children }: { children: ReactNode }) => <header>{children}</header>,
  DrawerClose: ({ children, ...props }: { children: ReactNode; className?: string }) => <button type="button" {...props}>{children}</button>,
  DrawerTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  warmDeferredSheets: vi.fn(),
}));
vi.mock('@/components/ui/dialog', () => ({ Dialog: () => null, DialogContent: () => null, DialogTitle: () => null }));

beforeEach(() => {
  Object.assign(auth, { walletPhase: 'none', isProcessingRedirect: false, requiresUsername: false, loginIntent: 'login' });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('keeps the flat logo and stills under reduced motion even with a legacy preference', async () => {
  const match = window.matchMedia;
  window.matchMedia = (query: string) => ({
    ...match(query), matches: query === '(prefers-reduced-motion: reduce)',
  });
  localStorage.setItem('riftn.login.look', 'vhs');
  try {
    const { container } = render(<LoginModal open onOpenChange={vi.fn()} />);
    await screen.findByRole('button', { name: 'Sign in with Apple' });
    expect(container.querySelector('[data-login-stack]')).toHaveAttribute('data-paused');
    expect(container.querySelectorAll('.login-stack__logo-mark')).toHaveLength(1);
    expect(container.querySelector('.login-stack__still')).toBeTruthy();
    expect(container.querySelector('video')).toBeNull();
  } finally {
    window.matchMedia = match;
    localStorage.removeItem('riftn.login.look');
  }
});

it('opens the full-height sign-in sheet on phones without a Cancel footer', async () => {
  vi.stubGlobal('innerWidth', 390);
  const close = vi.fn();
  const { container } = render(<LoginModal open onOpenChange={close} />);
  await screen.findByRole('button', { name: 'Sign in with Apple' });
  expect(container.querySelector('[data-login-stack-sheet]')).toHaveClass('h-[100dvh]');
  expect(screen.getByText(/By continuing, you agree/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /cancel/i })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close sheet' }));
  expect(close).toHaveBeenCalledWith(false);
});

it.each([390, 820, 1280])('moves signup into the full-screen welcome flow at %i px and keeps the required profile from being abandoned', async (width) => {
  vi.stubGlobal('innerWidth', width);
  const close = vi.fn();
  const view = render(<LoginModal open onOpenChange={close} />);
  await screen.findByRole('button', { name: 'Sign in with Apple' });
  expect(screen.getByTestId('sheet')).toHaveAttribute('data-dismissible', 'true');
  auth.requiresUsername = true;
  view.rerender(<LoginModal open onOpenChange={close} />);
  await screen.findByRole('textbox', { name: 'Username' });
  // The profile step takes the whole screen, with no sheet to swipe or close.
  const flow = screen.getByRole('dialog');
  expect(flow).toHaveAttribute('data-welcome-flow');
  expect(screen.queryByTestId('sheet')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sign in with Apple' })).toBeNull();
  expect(close).not.toHaveBeenCalled();

  auth.requiresUsername = false;
  view.rerender(<LoginModal open onOpenChange={close} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Close sheet' }));
  expect(close).toHaveBeenCalledWith(false);
});

it('opens the account creation sheet from the sign-up action', async () => {
  vi.stubGlobal('innerWidth', 390);
  auth.loginIntent = 'signup';
  render(<LoginModal open onOpenChange={() => {}} />);
  expect(await screen.findByRole('heading', { name: 'creator.signUp' })).toBeInTheDocument();
});
