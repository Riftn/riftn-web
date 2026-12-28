/**
 * The sign-in options are on screen with the sheet, before the code behind
 * them has loaded, and nothing done in that gap is lost.
 */
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import type { EarlySignIn } from './LoginOptions';

const gate = vi.hoisted(() => {
  let open = () => {};
  return { promise: new Promise<void>((done) => { open = done; }), open: () => open() };
});
const auth = vi.hoisted(() => ({
  walletPhase: 'none', isProcessingRedirect: false, loginIntent: 'login', requiresUsername: false, isConnecting: false,
  isAuthenticated: false, isLoading: false,
  connectWithEmail: vi.fn(async () => ({ alreadySent: false, retryInSeconds: 60 })), connectWithProvider: vi.fn(async () => {}),
  connectWithTelegram: vi.fn(async () => true), cancelEmailMagicLink: vi.fn(),
}));
vi.mock('@/contexts/AuthContext', async () => ({ AuthContext: (await import('react')).createContext(null), useAuth: () => auth, useIsConnecting: () => auth.isConnecting, useLoginSheet: () => auth }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }), Trans: () => null }));
vi.mock('@/hooks/use-surface-draft', async () => {
  const { useState: state } = await import('react');
  const kept: Record<string, string> = {};
  return { useSurfaceDraft: (key: string, first: string) => { const [v, set] = state(kept[key] ?? first); return [v, (next: string) => { kept[key] = next; set(next); }]; } };
});
vi.mock('@/hooks/use-keyboard-open', () => ({ useKeyboardSafeSheet: () => ({ style: null }) }));
vi.mock('@/lib/passkey-support', () => ({ checkPasskeySupport: async () => true, usePasskeySupport: () => true }));
vi.mock('./usePhoneCheck', () => ({ usePhoneCheck: () => ({ widget: null, check: async () => ({}) }) }));
vi.mock('./LoginShortsStack', () => ({ LoginShortsStack: () => null, warmLoginStack: vi.fn() }));
vi.mock('./LoginSavedProfiles', () => ({ LoginSavedProfiles: () => null }));
vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ children, open }: { children: ReactNode; open: boolean }) => (open ? <>{children}</> : null),
  DrawerContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DrawerHeader: ({ children }: { children: ReactNode }) => <header>{children}</header>,
  DrawerClose: ({ children, ...props }: { children: ReactNode; className?: string }) => <button type="button" {...props}>{children}</button>,
  DrawerTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
  warmDeferredSheets: vi.fn(),
}));
vi.mock('./LoginModalBody', async (real) => { await gate.promise; return real(); });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

const Sheet = ({ LoginModal }: { LoginModal: typeof import('../LoginModal').LoginModal }) => {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>open</button><LoginModal open={open} onOpenChange={setOpen} /></>;
};

it('draws every way in with the sheet, and carries out what was typed and tapped before its code arrived', async () => {
  const { LoginModal } = await import('../LoginModal');
  const { container } = render(<Sheet LoginModal={LoginModal} />);
  fireEvent.click(screen.getByRole('button', { name: 'open' }));

  // Same tick as the tap, with the body still on its way.
  for (const name of ['continueGoogle', 'continueApple', 'continuePhone', 'continuePasskey', 'continueTelegram', 'connectWallet', 'continueEmail']) {
    expect(screen.getByRole('button', { name: `loginModal.${name}` })).toBeEnabled();
  }
  const field = screen.getByLabelText('loginModal.emailPlaceholder');
  field.focus();
  fireEvent.change(field, { target: { value: 'someone@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'loginModal.continueEmail' }));
  expect(screen.getByText('loginModal.sendingLink')).toBeInTheDocument();
  expect(container.querySelector('[data-login-early]')).toBeTruthy();
  expect(auth.connectWithEmail).not.toHaveBeenCalled();

  // A press in progress is not swapped from under the finger.
  fireEvent.pointerDown(field);
  await act(async () => { gate.open(); await new Promise((r) => setTimeout(r, 400)); });
  expect(container.querySelector('[data-login-early]')).toBeTruthy();
  fireEvent.pointerUp(field);

  await waitFor(() => expect(auth.connectWithEmail).toHaveBeenCalledWith('someone@example.com'));
  expect(auth.connectWithEmail).toHaveBeenCalledTimes(1);
  expect(container.querySelector('[data-login-early]')).toBeNull();
  expect(await screen.findByLabelText('loginModal.enterCodeFromEmail')).toBeInTheDocument();
});

it.each([
  ['google', () => { expect(auth.connectWithProvider).toHaveBeenCalledWith('google'); }],
  ['apple', () => { expect(auth.connectWithProvider).toHaveBeenCalledWith('apple'); }],
  ['telegram', () => { expect(auth.connectWithTelegram).toHaveBeenCalledTimes(1); }],
  ['phone', () => { expect(screen.getByText('main>phone')).toBeInTheDocument(); }],
  ['wallets', () => { expect(screen.getByText('main>wallets')).toBeInTheDocument(); }],
] as const)('picks up an early %s tap once, when its code mounts', async (pick, check) => {
  gate.open();
  const { LoginModalBody } = await import('./LoginModalBody');
  const early = { current: { pick, typing: false } as EarlySignIn };
  function Body() {
    const [step, setStep] = useState<import('./steps').LoginStep>('main');
    return <><p>{`main>${step}`}</p><LoginModalBody open step={step} setStep={setStep} layout="stack" early={early} /></>;
  }
  render(<Body />);
  await waitFor(check);
  expect(early.current.pick).toBeNull();
});
