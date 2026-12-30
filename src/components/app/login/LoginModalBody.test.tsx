import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LoginModalBody } from './LoginModalBody';
import type { LoginStep } from './steps';
import { PasskeyLoginError } from '@/lib/passkey-login';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('./usePhoneCheck', () => ({ usePhoneCheck: () => ({ widget: null, check: async () => ({ deviceId: 'd', turnstileToken: 't' }) }) }));
const loginMethods = vi.hoisted(() => ({ loginMethodsEnabled: vi.fn(async () => true)}));
vi.mock('@/lib/login-methods', () => loginMethods);
vi.mock('@/lib/wallet-runtime', () => ({
  useWalletRuntime: () => ({ isConnected: false, connectors: [], connectAsync: vi.fn(), disconnectAsync: vi.fn() }),
}));
vi.mock('@/components/app/WagmiScope', () => ({ WagmiScope: ({ children }: any) => children }));
vi.mock('@/lib/passkey-support', () => ({ usePasskeySupport: () => true }));
const auth = vi.hoisted(() => ({
  isConnecting: false,
  isAuthenticated: false,
  cancelEmailMagicLink: vi.fn(),
  connectWithEmail: vi.fn(),
  verifyEmailOtp: vi.fn(),
  connectWithSMS: vi.fn(),
  verifyPhoneOtp: vi.fn(),
  connectWithWallet: vi.fn(),
  supabaseUserId: null as string | null,
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth, useIsConnecting: () => auth.isConnecting }));
vi.mock('@/hooks/use-surface-draft', () => ({ useSurfaceDraft: (_key: string, value: string) => useState(value) }));
vi.mock('@/lib/web3auth', () => ({ getWalletDeepLink: vi.fn(), isMobileDevice: () => false, isWalletInAppBrowser: () => false }));
vi.mock('@/lib/passkey-login', () => ({ PasskeyCancelledError: class extends Error {}, PasskeyLoginError: class extends Error {}, PasskeyUnsupportedError: class extends Error {} }));
vi.mock('./LoginSavedProfiles', () => ({ LoginSavedProfiles: () => null }));
vi.mock('./LoginWalletsStep', () => ({
  warmWalletKit: vi.fn(),
  LoginWalletsStep: ({ onWalletConnect }: { onWalletConnect: (wallet: 'metamask', connect: () => void) => void }) => (
    <button onClick={() => onWalletConnect('metamask', () => {})}>MetaMask</button>
  ),
}));

function SheetBody({ layout = 'default', initialStep = 'main' }: { layout?: 'default' | 'stack'; initialStep?: LoginStep }) {
  const [step, setStep] = useState<LoginStep>(initialStep);
  return <LoginModalBody open step={step} setStep={setStep} layout={layout} />;
}
afterEach(() => {
  cleanup();
  auth.supabaseUserId = null;
  auth.isAuthenticated = false;
  auth.connectWithWallet.mockReset();
});

it('keeps the wallet picker open and explains how to switch when MetaMask returns the current account', async () => {
  auth.isAuthenticated = true;
  auth.connectWithWallet.mockResolvedValue('same-account');
  render(<SheetBody initialStep="wallets" />);

  fireEvent.click(await screen.findByRole('button', { name: 'MetaMask' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('loginModal.sameWalletAccount');
  expect(screen.getByRole('button', { name: 'MetaMask' })).toBeEnabled();
});

it.each(['default', 'stack'] as const)('keeps Telegram before Wallet when availability probing fails in %s layout', (layout) => {
  render(<SheetBody layout={layout} />);
  const telegram = screen.getByRole('button', { name: 'loginModal.continueTelegram' });
  const wallet = screen.getByRole('button', { name: 'loginModal.connectWallet' });
  expect(telegram.compareDocumentPosition(wallet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('Import Wallet immediately replaces sign-in options with the secret form', async () => {
  render(<SheetBody />);
  fireEvent.click(screen.getByRole('button', { name: 'copy.a865110e919b' }));
  expect(await screen.findByRole('textbox')).toHaveAttribute('autocomplete', 'off');
  expect(screen.queryByRole('button', { name: 'loginModal.continueGoogle' })).toBeNull();
});

it.each(['default', 'stack'] as const)('offers no old-account migration in %s layout', (layout) => {
  render(<SheetBody layout={layout} />);
  expect(screen.getByRole('button', { name: 'loginModal.continueGoogle' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'loginModal.migrateAccount' })).toBeNull();
  expect(screen.queryByText('loginModal.migrateIntentHint')).toBeNull();
});

it('a profile on another wallet gets a support message and a way out, nothing to recover with', () => {
  auth.supabaseUserId = 'user-1';
  render(<SheetBody initialStep="wallet-restore" />);
  expect(screen.getByText('loginModal.restoreContactSupport')).toBeInTheDocument();
  expect(screen.getAllByRole('button').map(button => button.textContent)).toEqual(['loginModal.useAnotherLogin']);
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('prompts and focuses the email field when continuing without an address', () => {
  render(<SheetBody layout="stack" />);
  const email = screen.getByPlaceholderText('loginModal.emailPlaceholder');
  fireEvent.click(screen.getByRole('button', { name: 'loginModal.continueEmail' }));
  expect(email).toHaveFocus();
  expect(screen.getAllByText('loginModal.emailPlaceholder').some(element => element.tagName === 'P')).toBe(true);
});

it('switches phone and fingerprint in place, swapping their slot for Email, without losing the email draft or provider row', () => {
  const view = render(<SheetBody layout="stack" />);
  const email = screen.getByPlaceholderText('loginModal.emailPlaceholder');
  const google = screen.getByRole('button', { name: 'loginModal.continueGoogle' });
  fireEvent.change(email, { target: { value: 'person@example.com' } });

  fireEvent.click(screen.getByRole('button', { name: 'loginModal.continuePhone' }));
  expect(screen.queryByPlaceholderText('loginModal.emailPlaceholder')).toBeNull();
  expect(view.container.querySelector('[data-login-method="phone"]')).toContainElement(
    screen.getByPlaceholderText('loginModal.phonePlaceholder'),
  );
  expect(screen.getByRole('button', { name: 'loginModal.continueGoogle' })).toBe(google);
  // The Phone slot became Email; no extra Email line above the field.
  expect(screen.queryByRole('button', { name: 'loginModal.continuePhone' })).toBeNull();
  expect(screen.getAllByRole('button', { name: 'loginModal.continueEmail' })).toHaveLength(1);

  fireEvent.click(screen.getByRole('button', { name: 'loginModal.continuePasskey' }));
  expect(screen.getByRole('button', { name: 'loginModal.continuePhone' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'loginModal.continuePasskey' })).toBeNull();
  expect(screen.queryByPlaceholderText('loginModal.phonePlaceholder')).toBeNull();
  expect(view.container.querySelector('[data-login-method="passkey"]')).toContainElement(
    screen.getByRole('button', { name: 'loginModal.passkeySignIn' }),
  );
  expect(screen.getByRole('button', { name: 'loginModal.continueGoogle' })).toBe(google);

  fireEvent.click(screen.getByRole('button', { name: 'loginModal.continueEmail' }));
  expect(screen.getByPlaceholderText('loginModal.emailPlaceholder')).toHaveValue('person@example.com');
  expect(screen.queryByRole('button', { name: 'loginModal.passkeySignIn' })).toBeNull();
});

it.each(['default', 'stack'] as const)('keeps biometric sign-in on the existing-account path in %s layout', layout => {
  render(<SheetBody layout={layout} initialStep="passkey" />);
  expect(screen.getByRole('button', { name: 'loginModal.passkeySignIn' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'loginModal.passkeyCreate' })).toBeNull();
});

it.each([
  ['email-waiting', '012345', auth.verifyEmailOtp],
  ['email-waiting', '٠١٢٣٤٥', auth.verifyEmailOtp],
  ['phone-code', '۰۱۲۳۴۵', auth.verifyPhoneOtp],
] as const)('passes all six digits to verification on %s for %s', async (step, input, verify) => {
  verify.mockClear();
  render(<SheetBody initialStep={step} />);
  const field = screen.getByRole('textbox');
  await act(async () => { fireEvent.change(field, { target: { value: input } }); });
  expect((field as HTMLInputElement).value).toBe('012345');
  // The email code goes in by itself. The text code waits for the button while
  // its passkey offer is unanswered.
  if (step === 'phone-code') {
    expect(verify).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(field.closest('form')!.querySelector('button[type="submit"]')!);
    });
  }
  expect(verify).toHaveBeenCalledTimes(1);
  expect(verify.mock.calls[0][1]).toBe('012345');
});

it('checks a text code by itself once the passkey offer is taken', async () => {
  auth.verifyPhoneOtp.mockClear();
  render(<SheetBody initialStep="phone-code" />);
  fireEvent.click(screen.getByRole('checkbox'));
  await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: '012345' } }); });
  expect(auth.verifyPhoneOtp).toHaveBeenCalledTimes(1);
  expect(auth.verifyPhoneOtp.mock.calls[0].slice(1)).toEqual(['012345', true]);
});

it.each(['65', '654321'])('submits a pasted email code in place of %s', async (previous) => {
  auth.verifyEmailOtp.mockClear();
  render(<SheetBody initialStep="email-waiting" />);
  const field = screen.getByRole('textbox') as HTMLInputElement;
  await act(async () => { fireEvent.change(field, { target: { value: previous } }); });
  auth.verifyEmailOtp.mockClear();
  // The browser inserts clipboard text at the caret unless paste is handled.
  const text = '012 345';
  await act(async () => {
    if (fireEvent.paste(field, { clipboardData: { getData: () => text } })) {
      fireEvent.change(field, { target: { value: field.value + text } });
    }
  });
  expect(auth.verifyEmailOtp.mock.calls.map(call => call[1])).toEqual(['012345']);
});

it('checks a code once while it is being checked, and says so when it was wrong', async () => {
  let fail: (reason: Error) => void = () => {};
  auth.verifyEmailOtp.mockReset().mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
  render(<SheetBody initialStep="email-waiting" />);
  const field = screen.getByRole('textbox') as HTMLInputElement;
  await act(async () => { fireEvent.change(field, { target: { value: '012345' } }); });
  await act(async () => { fireEvent.submit(field.form!); });
  expect(auth.verifyEmailOtp).toHaveBeenCalledTimes(1);
  await act(async () => { fail(new Error('Token has expired or is invalid')); });
  expect(screen.getByText('loginModal.codeExpiredOrReplaced')).toBeInTheDocument();
  expect(field.value).toBe('012345');
  auth.verifyEmailOtp.mockReset();
});

it('keeps the code on a limited email resend and clears it after replacement', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2020-01-01'));
  try {
    auth.connectWithEmail.mockReset()
      .mockResolvedValueOnce({ alreadySent: false, retryInSeconds: 60 })
      .mockResolvedValueOnce({ alreadySent: true, retryInSeconds: 60 })
      .mockResolvedValueOnce({ alreadySent: false, retryInSeconds: 60 });
    render(<SheetBody initialStep="email" />);
    const address = screen.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(address, { target: { value: 'person@example.com' } });
    await act(async () => { fireEvent.submit(address.form!); });
    act(() => { vi.advanceTimersByTime(60000); });
    const field = screen.getByRole('textbox') as HTMLInputElement;
    await act(async () => { fireEvent.change(field, { target: { value: '012345' } }); });
    const resend = screen.getByRole('button', { name: 'loginModal.resendEmailCode' });
    await act(async () => { fireEvent.click(resend); });
    expect(field.value).toBe('012345');
    expect((resend as HTMLButtonElement).disabled).toBe(true);
    act(() => { vi.advanceTimersByTime(60000); });
    await act(async () => { fireEvent.click(resend); });
    expect(field.value).toBe('');
    expect(auth.connectWithEmail).toHaveBeenCalledTimes(3);
  } finally {
    vi.useRealTimers();
  }
});

const sendText = async () => {
  fireEvent.change(screen.getByPlaceholderText('loginModal.phonePlaceholder'), { target: { value: '+34600111340' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'loginModal.continue' })); });
};

it('offers the email backup when the text cannot be sent, and says nothing about which address', async () => {
  auth.connectWithSMS.mockRejectedValueOnce(new Error('no'));
  render(<SheetBody initialStep="phone" />);
  expect(screen.queryByText('loginModal.codeByEmail')).toBeNull();
  await sendText();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'loginModal.codeByEmail' })); });
  expect(auth.connectWithSMS).toHaveBeenLastCalledWith('+34600111340', { deviceId: 'd', turnstileToken: 't' }, 'email');
  expect(screen.getByText('loginModal.codeByEmailSent')).toBeInTheDocument();
  expect(screen.queryByText('+34600111340')).toBeNull();
});

it('waits until the text is late before offering another way', async () => {
  vi.useFakeTimers();
  try {
    auth.connectWithSMS.mockResolvedValueOnce(undefined);
    render(<SheetBody initialStep="phone" />);
    await sendText();
    expect(screen.queryByText('loginModal.noText')).toBeNull();
    await act(async () => { vi.advanceTimersByTime(31_000); });
    expect(screen.getByRole('button', { name: 'loginModal.codeByEmail' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'loginModal.continueTelegram' })).toBeEnabled();
  } finally {
    vi.useRealTimers();
  }
});

it.each(['default', 'stack'] as const)('goes on to sign-up when the fingerprint has no account in %s layout', async layout => {
  const connect = vi.fn(async (mode: string) => {
    if (mode === 'signin') throw Object.assign(new PasskeyLoginError('no account'), { code: 'UNKNOWN_CREDENTIAL' });
  });
  Object.assign(auth, { connectWithPasskey: connect });
  render(<SheetBody layout={layout} initialStep="passkey" />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'loginModal.passkeySignIn' })); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'loginModal.passkeyCreate' })); });
  expect(connect).toHaveBeenLastCalledWith('signup');

  fireEvent.click(screen.getByRole('button', { name: 'loginModal.haveAccount' }));
  expect(screen.queryByRole('button', { name: 'loginModal.passkeyCreate' })).toBeNull();
});
