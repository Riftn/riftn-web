import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { usePhoneCheck } from './usePhoneCheck';
import '@/styles/login-stack.css';
/**
 * Everything inside the login sheet below the header.
 *
 * Split out of LoginModal so the sheet itself — the drawer, the backdrop, the
 * header, the options, the terms footer — can ship in the entry bundle and
 * slide up on the same frame as the click, while what the options do arrives
 * behind it. See the note at the top of LoginModal.tsx.
 *
 * No wagmi in here: wallet state is read through lib/wallet-runtime, and only
 * the wallet step itself loads it. Importing it here once made every sign-in
 * option wait for the wallet code to download and run.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, Loader2, Fingerprint } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";

import X from "@/components/ui/cut-icons/close";

import { DeHubPageLoader } from '@/components/app/DeHubLoader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { getWalletBrowserName, getWalletDeepLink, isMobileDevice, isWalletInAppBrowser } from '@/lib/web3auth';
import { embeddedBrowserApp, systemBrowserUrl } from '@/lib/embedded-browser';
import { isChunkLoadError, recoverFromChunkError } from '@/lib/lazy-with-retry';
import { clearWagmiStorage } from '@/lib/wagmi-session';
import { useWalletRuntime } from '@/lib/wallet-runtime';
import { usePasskeySupport } from '@/lib/passkey-support';
import { connectorMatchesWallet } from '@/lib/wallet-connectors';
import { PasskeyCancelledError, PasskeyLoginError, PasskeyUnsupportedError } from '@/lib/passkey-login';
import { LoginSavedProfiles } from './LoginSavedProfiles';
import { GoogleIcon, TelegramIcon } from './login-icons';
import { LoginEmailForm, LoginOptionList, LoginOptionRow, focusAtEnd, useLoginEmail, type EarlySignIn, type LoginOption } from './LoginOptions';
import { LoginWalletsStep, warmWalletKit, type DiscoveredWallet, type WalletId } from './LoginWalletsStep';
import { type LoginStep, isInlineLoginStep } from './steps';
import { createLogger } from '@/lib/logger';
import { suggestEmailFix } from '@/lib/email-typo';
import { loginMethodsEnabled } from '@/lib/login-methods';
import { toE164Phone } from '@/lib/phone-e164';
import { toast } from 'sonner';
import { PROFILE_MOVED_EVENT, WALLET_SIGNUP_BLOCKED_EVENT } from '@/lib/api/dehub/auth';

/**
 * The last email code sent from this page, kept outside the component so that
 * closing and reopening the sheet, or "Wrong email? Go back", cannot quietly
 * send a second code. Every new code replaces the previous one, so a second
 * send while the first email is still on its way makes that first code fail.
 */
let lastEmailCode: { email: string; resendAt: number } | null = null;

function normalizeCodeDigits(value: string) {
  return value
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/\D/g, '');
}

function loginCodeDigits(value: string) {
  return normalizeCodeDigits(value).slice(0, 6);
}

// The server lets one number have a text every 90 seconds.
const SMS_WAIT_SECONDS = 90;
const SMS_LATE_SECONDS = 30;

const flowLog = createLogger('LoginFlow');

// Both wallet-setup steps pull the whole wallet-core stack (mnemonic
// derivation, WebCrypto, the encrypted store, biometrics). Nobody reaches them
// without first completing an identity, and the sheet holds the site loader
// over that gap anyway — so the code arrives during the gap, not before it.
const WalletCreateStep = React.lazy(() =>
  import('@/components/app/wallet-setup/WalletCreateStep').then(m => ({ default: m.WalletCreateStep })),
);
const WalletUnlockStep = React.lazy(() =>
  import('@/components/app/wallet-setup/WalletUnlockStep').then(m => ({ default: m.WalletUnlockStep })),
);
const LoginImportWalletStep = React.lazy(() =>
  import('./LoginImportWalletStep').then(m => ({ default: m.LoginImportWalletStep })),
);

/** The wallets that already have a button of their own. */
const NAMED_WALLETS: WalletId[] = ['metamask', 'phantom', 'trust'];

interface LoginModalBodyProps {
  signingUp?: boolean;
  /** Whether the sheet is open — the field reset hangs off this. */
  open: boolean;
  step: LoginStep;
  setStep: React.Dispatch<React.SetStateAction<LoginStep>>;
  /**
   * `stack`: the phone sheet's email-first list under the Shorts Stack hero
   * (email field up front, the other ways in as round buttons, crypto as a
   * row of links). Desktop keeps the default list.
   */
  layout?: 'default' | 'stack';
  /** What was tapped or being typed on the sheet before this code was here. */
  early?: MutableRefObject<EarlySignIn>;
}

export function LoginModalBody({ open, step, setStep, layout = 'default', signingUp = false, early }: LoginModalBodyProps) {
  const {
    connectWithProvider, connectWithEmail, cancelEmailMagicLink, verifyEmailOtp, connectWithSMS, verifyPhoneOtp,
    connectWithTelegram, connectWithPasskey, connectWithWallet, completeSmartWalletLogin, setWagmiAuthIntent, isConnecting,
    supabaseUserId, disconnect, isAuthenticated, switchToProfile, closeLoginModal,
  } = useAuth();
  const {
    isConnected: isWagmiAlreadyConnected,
    address: wagmiCurrentAddress,
    connectors: allConnectors,
    disconnectAsync: wagmiDisconnectAsync,
    connectAsync,
  } = useWalletRuntime();
  const { t } = useTranslation();

  /**
   * The wallets actually installed here, minus the ones that already have a
   * named button.
   *
   * wagmi discovers these over EIP-6963 (`multiInjectedProviderDiscovery` is on
   * by default) and has been doing so all along — the sheet just dropped them
   * and offered three fixed names. Anyone running Rabby, Coinbase Wallet, OKX
   * or Brave had to guess that "MetaMask" would reach their wallet, which it
   * does only when that extension happens to win the injection race.
   *
   * `injected` is the deliberately-hidden in-app-browser fallback (see
   * lib/wagmi.ts) and never belongs in a list of choices.
   */
  const discoveredWallets = useMemo<DiscoveredWallet[]>(() => {
    const seen = new Set<string>();
    return allConnectors
      .filter(connector => {
        if (connector.type !== 'injected') return false;
        if (connector.id === 'injected') return false;
        // One extension reaches wagmi twice — as the curated RainbowKit
        // connector and as its own EIP-6963 announcement — and the two carry
        // different ids, so the match has to go through the shared mapping
        // (which also checks the name) rather than an id comparison. Without
        // it Trust announces as `com.trustwallet.app` and gets a second row
        // directly under its own button.
        if (NAMED_WALLETS.some(wallet => connectorMatchesWallet(connector, wallet))) return false;
        const key = connector.name.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map(connector => ({
        id: connector.id,
        name: connector.name,
        icon: connector.icon,
      }));
  }, [allConnectors]);

  const [email, setEmail] = useLoginEmail();
  const [emailCode, setEmailCode] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailNotice, setEmailNotice] = useState('');
  const [emailResendAt, setEmailResendAt] = useState(() => lastEmailCode?.resendAt ?? 0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  // "Did you mean name@gmail.com?" for a misspelled provider. Shown once per
  // typed address; pressing Continue again sends to it as typed.
  const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);
  const emailTypoShownForRef = useRef<string | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const [phone, setPhone] = useSurfaceDraft("src/components/app/login/LoginModalBody.tsx:phone", '');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [addPhonePasskey, setAddPhonePasskey] = useState(false);
  const [recentPhone, setRecentPhone] = useState({ number: '', until: 0 });
  const phoneCheck = usePhoneCheck(open && (step === 'phone' || step === 'phone-code'));
  const smsWait = recentPhone.number === toE164Phone(phone)
    ? Math.max(0, Math.ceil((recentPhone.until - nowMs) / 1000)) : 0;
  useEffect(() => {
    if (!open || (step !== 'phone' && step !== 'phone-code') || recentPhone.until <= Date.now()) {
      setNowMs(Date.now());
      return;
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      if (Date.now() >= recentPhone.until) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, step, recentPhone.until]);
  const [activeProvider, setActiveProvider] = useState<string | null>(null);
  const [walletAccountUnchanged, setWalletAccountUnchanged] = useState(false);
  useEffect(() => {
    if (!isConnecting) {
      setActiveProvider((provider) => provider === 'google' || provider === 'apple' ? null : provider);
    }
  }, [isConnecting]);
  // Set to the app's name ('' when unnamed) after Google was tapped inside a
  // social app's built-in browser, where Google refuses to sign anyone in.
  const [googleBlockedIn, setGoogleBlockedIn] = useState<string | null>(null);
  // Set when the server refused to open an account for the wallet just
  // signed with because it has no on-chain history. Shown on the options list
  // so the next tap is one of the ways in that work.
  const [walletSignupBlocked, setWalletSignupBlocked] = useState(false);
  const [profileMovedMessage, setProfileMovedMessage] = useState<string | null>(null);
  const passkeyAvailable = usePasskeySupport();
  const [passkeyError, setPasskeyError] = useState('');
  // A different passkey or sign-in method may still open the existing profile.
  const [passkeyUnknown, setPasskeyUnknown] = useState(false);
  useEffect(() => {
    if (open && (emailError || phoneError || passkeyError)) {
      flowLog.trace?.('error-visible', { screen: step, surface: 'login-sheet' });
    }
  }, [open, step, emailError, phoneError, passkeyError]);

  // Clear what was typed once the sheet is shut. The step itself is reset by
  // the shell; this is the other half of the old handleClose, and doing it on
  // a closed sheet means nothing flashes on the way out.
  useEffect(() => {
    if (open) return;
    setWalletAccountUnchanged(false);
    setEmail('');
    setEmailCode('');
    setEmailError('');
    setPhone('');
    setPhoneCode('');
    setPhoneError('');
    setPasskeyError('');
    setPasskeyUnknown(false);
    setActiveProvider(null);
  }, [open, setEmail, setPhone]);

  // Once the connector has agreed, the wallet list is done: what happens next
  // is a signature request, and everything on that screen either does nothing
  // (the buttons are disabled) or actively misleads — the "Connected · 0x…"
  // banner appears at exactly the moment the signature goes out, so a login
  // that was working read as a login that had bounced back to the picker.
  // Swap it for the same "Signing you in…" loader the social/email resume
  // uses, and put the list back if the attempt ends without a session.
  //
  // Gated on `open` so the revert can't fire on the way out: a successful login
  // drops isConnecting and closes the sheet in the same commit, and without
  // this the wallet list would flash back for the length of the exit animation.
  useEffect(() => {
    if (!open) return;
    if (step === 'wallets' && isConnecting && isWagmiAlreadyConnected && wagmiCurrentAddress) {
      setStep('wallet-signing');
    } else if (step === 'wallet-signing' && !isConnecting) {
      // Functional, so it only reverts a sheet still on the loader. A brand-new
      // wallet account is routed to 'profile' by LoginModal's layout effect in
      // the same commit that drops isConnecting; a plain setStep('wallets')
      // here landed after it and left the new account stranded on the wallet
      // list until a refresh.
      setStep((s) => (s === 'wallet-signing' ? 'wallets' : s));
    }
  }, [open, step, isConnecting, isWagmiAlreadyConnected, wagmiCurrentAddress, setStep]);

  // Escape hatch from the wallet-unlock/create dead-end: sign out of the
  // half-established identity (clears the Supabase session + pending flag so it
  // doesn't loop back to unlock) and return to the login options, modal open.
  const handleWalletLogout = async () => {
    await disconnect();
    setStep('main');
    setEmail('');
    setEmailCode('');
    setEmailError('');
    setPhone('');
    setPhoneCode('');
    setPhoneError('');
    setActiveProvider(null);
  };

  // Restores that account's stored session and reloads. Resolves without
  // reloading only when the snapshot could not be restored, in which case
  // switchToProfile has already opened the sheet on a real login.
  const handleSwitchProfile = (id: string) => {
    void switchToProfile(id);
  };

  const handleSocialLogin = async (provider: 'google' | 'apple', anyway = false) => {
    if (provider === 'google' && !anyway) {
      const app = embeddedBrowserApp() ?? (isWalletInAppBrowser() ? getWalletBrowserName() ?? '' : null);
      if (app !== null) {
        setGoogleBlockedIn(app);
        return;
      }
    }
    setGoogleBlockedIn(null);
    setActiveProvider(provider);
    try {
      // Full-page OAuth redirect — the modal reopens at the wallet step on return.
      await connectWithProvider(provider);
    } catch (error) {
      console.error(`${provider} login failed:`, error);
      setActiveProvider(null);
    }
  };

  // Resolves `true` once the redirect is under way, and the spinner stays up
  // over it — the browser is leaving, and a row that snaps back to its idle
  // label in that gap reads as a click that did nothing.
  const handleTelegramLogin = async () => {
    setActiveProvider('telegram');
    try {
      if (await connectWithTelegram()) return;
    } catch (error) {
      console.error('Telegram login failed:', error);
    }
    setActiveProvider(null);
  };

  const handlePasskey = async (mode: 'signin' | 'signup') => {
    setPasskeyError('');
    setActiveProvider(mode === 'signup' ? 'passkey-signup' : 'passkey-signin');
    try {
      await connectWithPasskey(mode);
    } catch (error) {
      if (error instanceof PasskeyCancelledError) {
        // Dismissing the OS sheet isn't a failure — no message.
      } else if (error instanceof PasskeyUnsupportedError) {
        setPasskeyError(t('loginModal.passkeyUnsupported', "This device can't sign in with a fingerprint or face. Use another option."));
      } else if (error instanceof PasskeyLoginError && error.code === 'UNKNOWN_CREDENTIAL') {
        setPasskeyUnknown(true);
        setPasskeyError(t('loginModal.passkeyFailed', 'Fingerprint sign-in failed. Please try again.'));
      } else if (error instanceof PasskeyLoginError && error.code === 'ALREADY_REGISTERED') {
        setPasskeyError(t('loginModal.passkeyAlreadyRegistered', 'That fingerprint already has an account. Use Sign in instead.'));
      } else if (isChunkLoadError(error) && recoverFromChunkError(error) === 'reloading') {
        // A tab from before a deploy: reloading fetches the passkey code again.
      } else {
        console.error('Passkey login failed:', error);
        setPasskeyError(error instanceof Error && error.message
          ? error.message
          : t('loginModal.passkeyFailed', 'Fingerprint sign-in failed. Please try again.'));
      }
    } finally {
      setActiveProvider(null);
    }
  };

  const handleEmailSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setEmailError('');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setEmailError(email.trim() ? t('loginModal.invalidEmail') : t('loginModal.emailPlaceholder'));
      emailInputRef.current?.focus();
      return;
    }

    const typed = email.trim();
    const fix = suggestEmailFix(typed);
    if (fix && emailTypoShownForRef.current !== typed) {
      emailTypoShownForRef.current = typed;
      setEmailSuggestion(fix);
      return;
    }
    setEmailSuggestion(null);

    const address = typed.toLowerCase();
    if (lastEmailCode && lastEmailCode.email === address && Date.now() < lastEmailCode.resendAt) {
      // A code to this address is already on its way and is the live one.
      setEmailResendAt(lastEmailCode.resendAt);
      setEmailNotice(t('loginModal.codeAlreadySent', 'We already sent a code to this email. Use that one, it can take a minute to arrive.'));
      setStep('email-waiting');
      return;
    }

    setActiveProvider('email');
    try {
      const sent = await connectWithEmail(typed);
      rememberEmailCode(address, sent.retryInSeconds);
      setEmailNotice(sent.alreadySent
        ? t('loginModal.codeAlreadySent', 'We already sent a code to this email. Use that one, it can take a minute to arrive.')
        : '');
      setStep('email-waiting');
    } catch (error) {
      console.error('Email login failed:', error);
    } finally {
      setActiveProvider(null);
    }
  };

  const rememberEmailCode = (address: string, retryInSeconds: number) => {
    const resendAt = Date.now() + retryInSeconds * 1000;
    lastEmailCode = { email: address, resendAt };
    setEmailResendAt(resendAt);
    setNowMs(Date.now());
  };

  const handleEmailResend = async () => {
    setEmailError('');
    setEmailNotice('');
    setActiveProvider('email-resend');
    try {
      const address = email.trim().toLowerCase();
      const sent = await connectWithEmail(email.trim());
      rememberEmailCode(address, sent.retryInSeconds);
      if (!sent.alreadySent) setEmailCode('');
      setEmailNotice(sent.alreadySent
        ? t('loginModal.codeAlreadySent', 'We already sent a code to this email. Use that one, it can take a minute to arrive.')
        : t('loginModal.newCodeSent', 'New code sent. Only the code in the newest email works now.'));
    } catch (error) {
      console.error('Email code resend failed:', error);
    } finally {
      setActiveProvider(null);
    }
  };

  const emailResendIn = Math.max(0, Math.ceil((emailResendAt - nowMs) / 1000));
  const emailResendCounting = emailResendIn > 0;
  useEffect(() => {
    if (step !== 'email-waiting' || !emailResendCounting) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [step, emailResendCounting]);

  const verifyingEmailCode = useRef(false);
  const submitEmailCode = async (code: string) => {
    if (verifyingEmailCode.current) return;
    setEmailError('');
    if (!/^\d{6}$/.test(code)) {
      setEmailError(t('loginModal.invalidCode', 'Enter the 6-digit code from your email'));
      return;
    }
    verifyingEmailCode.current = true;
    setActiveProvider('email-code');
    try {
      await verifyEmailOtp(email.trim(), code);
    } catch (error: any) {
      console.error('Email OTP verification failed:', error);
      // Supabase says "Token has expired or is invalid" both for a typo and for
      // a code a newer email replaced; the second is the common one.
      setEmailError(/expired or is invalid/i.test(String(error?.message ?? ''))
        ? t('loginModal.codeExpiredOrReplaced', 'That code has expired or a newer one replaced it. Use the code in the newest email.')
        : error?.message || t("copy.d0a5eff9cf29", { defaultValue: "Invalid code. Please try again." }));
    } finally {
      verifyingEmailCode.current = false;
      setActiveProvider(null);
    }
  };

  const handleEmailCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitEmailCode(emailCode.trim());
  };

  // The sixth digit signs them in: typed, pasted or filled in by the keyboard.
  const handleEmailCodeChange = (value: string) => {
    const code = loginCodeDigits(value);
    setEmailCode(code);
    if (code.length === 6 && code !== emailCode) void submitEmailCode(code);
  };

  // The text never came: offer the email or Telegram linked to the account,
  // straight away when it could not be sent, else once it is clearly late.
  const [emailBackup, setEmailBackup] = useState(false);
  const [codeByEmail, setCodeByEmail] = useState(false);
  useEffect(() => {
    if (!open || step !== 'phone') return;
    let cancelled = false;
    void loginMethodsEnabled().then(on => { if (!cancelled) setEmailBackup(on); });
    return () => { cancelled = true; };
  }, [open, step]);
  const textIsLate = smsWait <= SMS_WAIT_SECONDS - SMS_LATE_SECONDS;

  const handlePhoneByEmail = async () => {
    setPhoneError('');
    setActiveProvider('phone-email');
    try {
      const number = toE164Phone(phone);
      await connectWithSMS(number, await phoneCheck.check(), 'email');
      setPhone(number);
      setPhoneCode('');
      setAddPhonePasskey(false);
      setCodeByEmail(true);
      setStep('phone-code');
    } catch {
      setPhoneError(t('loginModal.phoneCheckFailed', 'Could not send a code. Try again or use another sign-in method.'));
    } finally {
      setActiveProvider(null);
    }
  };

  const handlePhoneSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setPhoneError('');

    const e164Regex = /^\+[1-9]\d{6,14}$/;
    const number = toE164Phone(phone);
    if (!e164Regex.test(number)) {
      setPhoneError(t('loginModal.invalidPhone', 'Enter your number with country code, e.g. +14155552671'));
      return;
    }

    setActiveProvider('phone');
    try {
      if (recentPhone.number === number && Date.now() < recentPhone.until) return;
      const proof = await phoneCheck.check();
      await connectWithSMS(number, proof);
      const now = Date.now();
      setNowMs(now);
      setRecentPhone({ number, until: now + SMS_WAIT_SECONDS * 1000 });
      setCodeByEmail(false);
      setPhoneCode('');
      setAddPhonePasskey(false);
      setPhone(number);
      setStep('phone-code');
    } catch (error) {
      setPhoneError(t('loginModal.phoneCheckFailed', 'Could not send a code. Try again or use another sign-in method.'));
    } finally {
      setActiveProvider(null);
    }
  };

  const submitPhoneCode = async (code: string) => {
    setPhoneError('');
    if (!/^\d{6}$/.test(code)) {
      setPhoneError(t('loginModal.invalidCode', 'Enter the 6-digit code we texted you'));
      return;
    }
    setActiveProvider('phone');
    try {
      await verifyPhoneOtp(phone.trim(), code, addPhonePasskey);
    } catch (error: any) {
      console.error('Phone OTP verification failed:', error);
      setPhoneError(error?.message || t("copy.d0a5eff9cf29", { defaultValue: "Invalid code. Please try again." }));
    } finally {
      setActiveProvider(null);
    }
  };

  const handlePhoneCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPhoneCode(phoneCode.trim());
  };

  // Same as the email code, unless the passkey offer is still unanswered under
  // the field: then Continue is the answer to both.
  const passkeyOffer = passkeyAvailable && !codeByEmail;
  const handlePhoneCodeChange = (value: string) => {
    const code = loginCodeDigits(value);
    setPhoneCode(code);
    if (code.length === 6 && code !== phoneCode && !activeProvider && (!passkeyOffer || addPhonePasskey)) void submitPhoneCode(code);
  };

  // Drop the wallet currently attached without touching the Riftn session —
  // `disconnect()` from the auth context is a full sign-out, which is not what
  // someone standing at the login sheet is asking for. wagmi's disconnect also
  // revokes the site's permission where the wallet supports it, so the next
  // connect offers the account picker rather than silently reusing the account
  // that was already approved.
  const handleUseDifferentWallet = async () => {
    setWagmiAuthIntent(false);
    setActiveProvider(null);
    clearWagmiStorage();
    try {
      await wagmiDisconnectAsync();
    } catch { /* already gone */ }
  };

  // A brand-new wallet cannot open an account, and it will still be brand new
  // on the next tap — so leave the wallet list for the options that can, with
  // the reason on screen, and let go of the wallet so its Continue button is
  // not sitting there to be tapped again.
  useEffect(() => {
    const onBlocked = () => {
      toast.dismiss('wallet-signup-blocked');
      setWalletSignupBlocked(true);
      setStep('main');
      void handleUseDifferentWallet();
    };
    window.addEventListener(WALLET_SIGNUP_BLOCKED_EVENT, onBlocked);
    return () => window.removeEventListener(WALLET_SIGNUP_BLOCKED_EVENT, onBlocked);
    // handleUseDifferentWallet only reads stable setters and the wagmi hooks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setStep]);

  // This wallet's profile moved to a Google/email/phone login. Signing with
  // the wallet again gets the same answer, so go back to the options (where
  // that login is) with the reason on screen, and let go of the wallet.
  useEffect(() => {
    const onMoved = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      if (!message) return;
      setProfileMovedMessage(message);
      setStep('main');
      void handleUseDifferentWallet();
    };
    window.addEventListener(PROFILE_MOVED_EVENT, onMoved);
    return () => window.removeEventListener(PROFILE_MOVED_EVENT, onMoved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setStep]);

  const profileMovedNotice = profileMovedMessage ? (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-white/15 bg-white/10 p-3 text-sm text-white">
      <Wallet className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0 space-y-1">
        <p className="font-medium">{t('loginModal.profileMovedTitle', 'Your profile moved')}</p>
        <p className="text-white/70">{profileMovedMessage}</p>
      </div>
      <button
        type="button"
        onClick={() => setProfileMovedMessage(null)}
        aria-label={t('common.close', 'Close')}
        className="p-1 -m-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  const handleWalletConnect = async (wallet: WalletId, _connect: () => void) => {
    setActiveProvider(wallet);
    setWalletAccountUnchanged(false);

    // Trust Wallet answers its own open_url deep link with "Deep Link is not
    // supported" on iPhone, so a Safari user could never get in. Its
    // WalletConnect hand-off opens the Trust app to approve and comes back
    // to this page, signed in here.
    if (wallet === 'trust' && isMobileDevice() && !isWalletInAppBrowser()) {
      setWagmiAuthIntent(true, 'trust');
      _connect();
      return;
    }

    // Mobile: Use deep link to open wallet app and load dapp in its in-app browser.
    if (isMobileDevice() && !isWalletInAppBrowser()) {
      const deepLink = getWalletDeepLink(wallet);
      if (deepLink) {
        window.location.href = deepLink;
        return;
      }
    }

    // Use connectWithWallet (wagmi connectAsync) instead of RainbowKit's connect()
    // because RainbowKit's connect can become stale after a disconnect cycle.
    // connectWithWallet resolves to false (never rejects — it catches its own
    // errors and shows its own toast) on failure, so reset our local spinner
    // state here — without this, activeProvider stays stuck on this wallet
    // until the next click, since nothing else in this component learns the
    // attempt failed.
    connectWithWallet(wallet as any).then((success) => {
      if (success !== true) setActiveProvider(null);
      if (success === 'same-account') setWalletAccountUnchanged(true);
    });
  };

  const handleWalletConnectConnect = (connect: () => void) => {
    setActiveProvider('walletconnect');
    setWagmiAuthIntent(true, 'walletconnect');
    connect();
  };

  const handleDiscoveredWalletConnect = (connectorId: string) => {
    // Same path as the named buttons — connectWithWallet resolves a connector
    // id it doesn't recognise as a wallet name by matching the id directly.
    void handleWalletConnect(connectorId as WalletId, () => {});
  };

  // Google answers "Access blocked" inside Instagram, TikTok, Facebook and
  // the like, and the person is stranded on its error page. Say so before
  // sending them there, and offer the way out: the phone's own browser.
  const renderGoogleBlockedNotice = () => {
    if (googleBlockedIn === null) return null;
    const escape = systemBrowserUrl(window.location.href);
    const copyLink = async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        toast.success(t('toasts.link_copied', 'Link copied!'));
      } catch { /* clipboard blocked in this browser */ }
    };
    return (
      <div role="alert" className="flex items-start gap-2 rounded-xl border border-white/15 bg-white/10 p-3 text-sm text-white">
        <span className="shrink-0"><GoogleIcon /></span>
        <div className="flex-1 min-w-0 space-y-2">
          <p className="font-medium">
            {googleBlockedIn
              ? t('loginModal.googleInAppTitle', "Google won't sign in inside {{app}}", { app: googleBlockedIn })
              : t('loginModal.googleInAppTitleUnnamed', "Google won't sign in inside this app")}
          </p>
          <p className="text-white/70">
            {t('loginModal.googleInAppBody', 'Open Riftn in your browser to use Google, or sign in with email here.')}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {escape ? (
              <a href={escape} className="font-semibold underline underline-offset-4">
                {t('loginModal.openInBrowser', 'Open in browser')}
              </a>
            ) : null}
            <button type="button" onClick={copyLink} className="font-semibold underline underline-offset-4">
              {t('loginModal.copyLink', 'Copy link')}
            </button>
            <button type="button" onClick={() => handleSocialLogin('google', true)} className="text-white/60 underline underline-offset-4">
              {t('loginModal.tryAnyway', 'Try anyway')}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setGoogleBlockedIn(null)}
          aria-label={t('common.close', 'Close')}
          className="p-1 -m-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  };

  const renderMainStep = () => (
    <div className="space-y-4">
      {/* Signed-out only. Over a live session this sheet is "Add a profile",
          where the accounts already on the device are the one thing it is not
          offering to do. */}
      {!isAuthenticated && (
        <LoginSavedProfiles disabled={isConnecting} onSwitch={handleSwitchProfile} />
      )}
      {profileMovedNotice}
      {walletSignupBlocked && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-white/15 bg-white/10 p-3 text-sm text-white">
          <Wallet className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0 space-y-1">
            <p className="font-medium">{t('loginModal.walletBlockedTitle', 'This wallet is brand new')}</p>
            <p className="text-white/70">
              {t('loginModal.walletBlockedBody', 'New wallets need a balance or a past transaction to open an account. Sign up with one of the options below, then connect this wallet from Settings.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWalletSignupBlocked(false)}
            aria-label={t('common.close', 'Close')}
            className="p-1 -m-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {renderGoogleBlockedNotice()}
      <LoginOptionList active={activeOption} busy={isConnecting} passkey={passkeyAvailable} onPick={pickOption} onWalletIntent={warmWalletKit} />
    </div>
  );

  const createWithPasskey = signingUp && !passkeyUnknown;
  const renderPasskeyStep = (compact = false) => (
    <div className="space-y-4">
      {!compact && <p className="text-white/60 text-sm">
        {t('loginModal.passkeyIntro', 'Your fingerprint or face is your account. Nothing to remember, nothing to type.')}
      </p>}
      <Button
        onClick={() => handlePasskey(createWithPasskey ? 'signup' : 'signin')}
        disabled={isConnecting}
        className="w-full h-12 bg-white text-black hover:bg-white/90 rounded-xl flex items-center justify-center gap-3"
      >
        {activeProvider === (createWithPasskey ? 'passkey-signup' : 'passkey-signin') ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <Fingerprint className="w-5 h-5" />
        )}
        <span>{createWithPasskey ? t('loginModal.passkeyCreate', 'Create a new account') : t('loginModal.passkeySignIn', 'Sign in with Bio')}</span>
      </Button>
      {!createWithPasskey ? (
        <Button
          variant="outline"
          disabled={isConnecting}
          className="w-full h-12 rounded-xl"
          onClick={() => {
            setPasskeyError('');
            setPasskeyUnknown(false);
            setStep('main');
          }}
        >
          {t('loginModal.useAnotherLogin', 'Use a different login')}
        </Button>
      ) : (
        <Button
          onClick={() => handlePasskey('signin')}
          disabled={isConnecting}
          variant="outline"
          className="w-full h-12 bg-transparent hover:bg-white/5 text-white rounded-xl flex items-center justify-center gap-3 border-white/10"
        >
          {activeProvider === 'passkey-signin' ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Fingerprint className="w-5 h-5" />
          )}
          <span>{t('loginModal.passkeySignIn', 'Sign in with Bio')}</span>
        </Button>
      )}
      {passkeyError && (
        <p className="text-red-400 text-sm">{passkeyError}</p>
      )}
      {!compact && <p className="text-white/40 text-xs">
        {t('loginModal.passkeyBackupHint', "Your account lives in this device's passkey. On most phones it syncs with your Google or Apple account, and you can add a password backup in Settings.")}
      </p>}
    </div>
  );

  // Phone sheet, options step. Same handlers as the default list; only the
  // order and weight change: email is the field on screen, every other way in
  // is one tap below it.
  const inlineLayout = layout === 'stack' && isInlineLoginStep(step);
  const chooseInlineStep = (next: LoginStep) => {
    cancelEmailMagicLink();
    setStep(next);
  };

  const activeOption = activeProvider === 'google' || activeProvider === 'apple' || activeProvider === 'telegram' ? activeProvider : null;
  const pickOption = (option: LoginOption) => {
    if (option === 'google' || option === 'apple') void handleSocialLogin(option);
    else if (option === 'telegram') void handleTelegramLogin();
    else if (inlineLayout) chooseInlineStep(option === 'email' ? 'main' : option);
    else setStep(option);
  };

  // Carry on from whatever was typed or tapped while this code was loading.
  useLayoutEffect(() => {
    if (!early) return;
    const { pick, typing } = early.current;
    early.current = { pick: null, typing: false };
    if (typing) focusAtEnd(emailInputRef.current);
    if (pick === 'email' && layout === 'stack') void handleEmailSubmit();
    else if (pick) pickOption(pick);
    // Once, when it mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renderImportWalletStep = () => (
        <React.Suspense fallback={<DeHubPageLoader size={56} minHeight="180px" />}>
          <LoginImportWalletStep busy={isConnecting} onImport={async privateKey => {
            await handleUseDifferentWallet();
            const { prepareImportedWallet, ensureImportedWalletConnector, finishImportedWallet, IMPORTED_WALLET_ID } = await import('@/lib/imported-wallet');
            try {
              await prepareImportedWallet(privateKey);
              setWagmiAuthIntent(true, IMPORTED_WALLET_ID);
              await connectAsync({ connector: ensureImportedWalletConnector() });
            } catch (error) {
              setWagmiAuthIntent(false);
              await finishImportedWallet(false);
              throw error;
            }
          }} />
        </React.Suspense>
  );

  const renderWalletsStep = () => (
      <div className="space-y-3">
        {walletAccountUnchanged && (
          <p role="alert" className="rounded-xl border border-white/15 bg-white/10 p-3 text-sm text-white">
            {t('loginModal.sameWalletAccount', 'That wallet is already open in Riftn. In your wallet, switch to the account you want to add. If asked which accounts to connect, select only that account.')}
          </p>
        )}
        {isAuthenticated && !walletAccountUnchanged && (
          <p className="text-sm text-white/70">
            {t('loginModal.chooseWalletAccount', 'In your wallet, select only the account you want to add.')}
          </p>
        )}
        <LoginWalletsStep
          isConnecting={isConnecting}
          activeProvider={activeProvider}
          discoveredWallets={discoveredWallets}
          onWalletConnect={handleWalletConnect}
          onDiscoveredWalletConnect={handleDiscoveredWalletConnect}
          onWalletConnectConnect={handleWalletConnectConnect}
          onImportWallet={layout === 'stack' ? () => setStep('import-wallet') : undefined}
        />
      </div>
  );

  const renderStackMainStep = () => (
    <div className="space-y-4">
      {!isAuthenticated && (
        <LoginSavedProfiles disabled={isConnecting} onSwitch={handleSwitchProfile} />
      )}
      {profileMovedNotice}
      {walletSignupBlocked && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-white/15 bg-white/10 p-3 text-sm text-white">
          <Wallet className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0 space-y-1">
            <p className="font-medium">{t('loginModal.walletBlockedTitle', 'This wallet is brand new')}</p>
            <p className="text-white/70">
              {t('loginModal.walletBlockedBody', 'New wallets need a balance or a past transaction to open an account. Sign up with one of the options below, then connect this wallet from Settings.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWalletSignupBlocked(false)}
            aria-label={t('common.close', 'Close')}
            className="p-1 -m-1 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {renderGoogleBlockedNotice()}

      <div className="login-stack-method" data-login-method={step}>
        {(step === 'main' || step === 'email') && (
          <LoginEmailForm
            email={email}
            onEmail={(value) => { setEmail(value); if (emailError) setEmailError(''); if (emailSuggestion) setEmailSuggestion(null); }}
            onSubmit={handleEmailSubmit}
            busy={isConnecting}
            sending={activeProvider === 'email'}
            inputRef={emailInputRef}
          >
            {emailError && <p className="text-red-400 text-sm">{emailError}</p>}
            {renderEmailSuggestion()}
          </LoginEmailForm>
        )}
        {step === 'phone' && renderPhoneStep(true)}
        {step === 'phone-code' && renderPhoneCodeStep()}
        {step === 'passkey' && renderPasskeyStep(true)}
        {step === 'wallets' && renderWalletsStep()}
        {step === 'import-wallet' && renderImportWalletStep()}
        {step === 'email-waiting' && renderEmailWaitingStep()}
      </div>

      <LoginOptionRow step={step} active={activeOption} busy={isConnecting} passkey={passkeyAvailable} onPick={pickOption} onWalletIntent={warmWalletKit} />
    </div>
  );

  const renderEmailSuggestion = () => emailSuggestion && (
    <button
      type="button"
      onClick={() => {
        setEmail(emailSuggestion);
        setEmailSuggestion(null);
        emailInputRef.current?.focus();
      }}
      className="block w-full text-center text-sm text-white underline underline-offset-4 decoration-white/40 hover:decoration-white"
    >
      {t('loginModal.didYouMean', 'Did you mean {{email}}?', { email: emailSuggestion })}
    </button>
  );

  const renderEmailStep = () => (
    <div className="space-y-4">
      <form onSubmit={handleEmailSubmit} className="space-y-4">
        <div className="space-y-2">
          <Input
            type="email"
            ref={emailInputRef}
            placeholder={t('loginModal.emailPlaceholder')}
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (emailSuggestion) setEmailSuggestion(null); }}
            disabled={isConnecting}
            className="h-12 bg-white/10 border-white/10 text-white placeholder:text-white/40 rounded-xl"
            autoFocus
          />
          {emailError && (
            <p className="text-red-400 text-sm">{emailError}</p>
          )}
          {renderEmailSuggestion()}
        </div>

        <Button
          type="submit"
          disabled={isConnecting || !email}
          className="w-full h-12 bg-white hover:bg-white/90 text-black font-semibold rounded-xl"
        >
          {activeProvider === 'email' ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('loginModal.sendingLink')}
            </span>
          ) : (
            t('loginModal.continue')
          )}
        </Button>

        <p className="text-white/40 text-xs text-center">
          {t('loginModal.magicLinkInfo')}
        </p>
      </form>
    </div>
  );

  const renderEmailWaitingStep = () => (
    <div className="space-y-5">
      <form onSubmit={handleEmailCodeSubmit} className="space-y-3">
        <p className="text-white/60 text-sm text-center">
          {t('loginModal.codeSentTo', 'Enter the 6-digit code sent to')}{' '}
          <span className="block text-white [overflow-wrap:anywhere]">{email.trim()}</span>
        </p>
        <label htmlFor="login-email-code" className="sr-only">
          {t('loginModal.enterCodeFromEmail', 'Enter the 6-digit code from the email')}
        </label>
        <Input
          id="login-email-code"
          autoFocus
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="000000"
          value={emailCode}
          onPaste={(event) => {
            const pasted = normalizeCodeDigits(event.clipboardData.getData('text/plain'));
            if (pasted.length !== 6) return;
            event.preventDefault();
            handleEmailCodeChange(pasted);
          }}
          onChange={(e) => handleEmailCodeChange(e.target.value)}
          disabled={isConnecting}
          className="h-12 text-center tracking-[0.4em] bg-white/10 border-white/10 text-white placeholder:text-white/30 rounded-xl"
        />
        {emailError && <p className="text-red-400 text-sm text-center">{emailError}</p>}
        {!emailError && emailNotice && <p className="text-white/70 text-sm text-center">{emailNotice}</p>}
        <Button
          type="submit"
          disabled={isConnecting || !!activeProvider || emailCode.length !== 6}
          className="w-full h-12 bg-white hover:bg-white/90 text-black font-semibold rounded-xl"
        >
          {activeProvider === 'email-code' ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('loginModal.verifying', 'Verifying…')}
            </span>
          ) : (
            t('loginModal.continue')
          )}
        </Button>
      </form>

      <p className="text-white/40 text-xs text-center">
        {t('loginModal.codeCanTakeAMinute', 'It can take a minute to arrive. Check Junk or Spam too.')}
      </p>

      <div className="md:flex md:gap-3 md:[&>button]:w-auto md:[&>button]:flex-1">
        <button
          type="button"
          onClick={handleEmailResend}
          disabled={isConnecting || !!activeProvider || emailResendIn > 0}
          className="min-h-11 w-full text-center text-sm text-white/80 hover:text-white disabled:text-white/50 disabled:hover:text-white/50 transition-colors"
        >
          {activeProvider === 'email-resend'
            ? t('loginModal.sendingLink')
            : emailResendIn > 0
              ? t('loginModal.resendCodeIn', 'Send a new code in {{seconds}}s', { seconds: emailResendIn })
              : t('loginModal.resendEmailCode', 'Send a new code')}
        </button>

        <button
          type="button"
          disabled={isConnecting || !!activeProvider}
          onClick={() => { cancelEmailMagicLink(); setEmailCode(''); setEmailError(''); setEmailNotice(''); setStep('email'); }}
          className="min-h-11 w-full text-center text-sm text-white/70 hover:text-white transition-colors"
        >
          {t('loginModal.wrongEmailGoBack', 'Wrong email? Go back')}
        </button>
      </div>
    </div>
  );

  const phoneIsComplete = /^\+[1-9]\d{6,14}$/.test(toE164Phone(phone));
  const backupClass = 'w-full h-12 gap-2 bg-transparent hover:bg-white/10 border border-white/20 text-white font-semibold rounded-xl';
  const renderPhoneBackups = () => (
    <div className="space-y-2" data-phone-backups>
      <p className="text-center text-sm text-white/60">{t('loginModal.noText')}</p>
      {emailBackup && !codeByEmail && (
        <Button type="button" onClick={handlePhoneByEmail} disabled={isConnecting || !!activeProvider} className={backupClass}>
          {activeProvider === 'phone-email' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-5 h-5" />}
          {t('loginModal.codeByEmail')}
        </Button>
      )}
      {/* The phone sheet has its Telegram button right under this. */}
      {layout !== 'stack' && (
        <Button type="button" onClick={handleTelegramLogin} disabled={isConnecting || !!activeProvider} className={backupClass}>
          {activeProvider === 'telegram' ? <Loader2 className="w-4 h-4 animate-spin" /> : <TelegramIcon />}
          {t('loginModal.continueTelegram', 'Continue with Telegram')}
        </Button>
      )}
    </div>
  );

  const renderPhoneStep = (compact = false) => (
    <div className="space-y-4">
      <form onSubmit={handlePhoneSubmit} className="space-y-4">
        <div className="space-y-2">
          <Input
            type="tel"
            autoComplete="tel"
            placeholder={t('loginModal.phonePlaceholder', '+1 415 555 2671')}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={isConnecting || activeProvider === 'phone'}
            className="h-12 bg-white/10 border-white/10 text-white placeholder:text-white/40 rounded-xl"
            autoFocus
          />
          {phoneError && (
            <p className="text-red-400 text-sm">{phoneError}</p>
          )}
        </div>

        {phoneCheck.widget}
        <Button
          type="submit"
          disabled={isConnecting || !phone || activeProvider === 'phone' || smsWait > 0}
          className="w-full h-12 bg-white hover:bg-white/90 text-black font-semibold rounded-xl"
        >
          {activeProvider === 'phone' ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('loginModal.sendingLink')}
            </span>
          ) : (
            t('loginModal.continue')
          )}
        </Button>

        {smsWait > 0 && <p className="text-center text-sm text-white/70">
          {t('loginModal.resendCodeIn', 'Send a new code in {{seconds}}s', { seconds: smsWait })}
        </p>}
        {phoneError && phoneIsComplete && renderPhoneBackups()}
        {!compact && <p className="text-white/40 text-xs text-center">
          {t('loginModal.phoneCodeInfo', "We'll text you a 6-digit verification code.")}
        </p>}
      </form>
    </div>
  );

  const renderPhoneCodeStep = () => (
    <div className="space-y-4">
      <form onSubmit={handlePhoneCodeSubmit} className="space-y-4">
        <p className="text-white/60 text-sm text-center">
          {codeByEmail ? t('loginModal.codeByEmailSent') : (
            <>
              {t('loginModal.codeSentTo', 'Enter the 6-digit code sent to')}{' '}
              <span className="text-white">{phone}</span>
            </>
          )}
        </p>
        <div className="space-y-2">
          <Input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={phoneCode}
            onChange={(e) => handlePhoneCodeChange(e.target.value)}
            disabled={isConnecting}
            className="h-12 bg-white/10 border-white/10 text-white placeholder:text-white/40 rounded-xl text-center text-lg tracking-[0.5em]"
            autoFocus
          />
          {phoneError && (
            <p className="text-red-400 text-sm">{phoneError}</p>
          )}
        </div>

        {passkeyOffer && (
          <label className="flex items-center gap-3 text-sm text-white/90">
            <input type="checkbox" className="h-4 w-4 accent-white" checked={addPhonePasskey}
              disabled={isConnecting} onChange={(event) => setAddPhonePasskey(event.target.checked)} />
            {t('loginModal.phonePasskey', 'Use a passkey next time instead of a text')}
          </label>
        )}
        <Button
          type="submit"
          disabled={isConnecting || phoneCode.length !== 6}
          className="w-full h-12 bg-white hover:bg-white/90 text-black font-semibold rounded-xl"
        >
          {activeProvider === 'phone' ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('loginModal.verifying', 'Verifying…')}
            </span>
          ) : (
            t('loginModal.continue')
          )}
        </Button>

        {phoneCheck.widget}
        {(textIsLate || codeByEmail) && renderPhoneBackups()}
        <button
          type="button"
          onClick={() => handlePhoneSubmit()}
          disabled={isConnecting || !!activeProvider || smsWait > 0}
          className="min-h-11 w-full text-center text-sm text-white/80 hover:text-white disabled:text-white/50 disabled:hover:text-white/50 transition-colors"
        >
          {smsWait > 0
            ? t('loginModal.resendCodeIn', 'Send a new code in {{seconds}}s', { seconds: smsWait })
            : t('loginModal.textAgain')}
        </button>
        <button
          type="button"
          onClick={() => { setPhoneCode(''); setCodeByEmail(false); setStep('phone'); }}
          className="min-h-11 w-full text-center text-sm text-white/70 hover:text-white transition-colors"
        >
          {t('loginModal.resendCodePhone', 'Wrong number or no code? Go back')}
        </button>
      </form>
    </div>
  );

  return (
    <>
      {inlineLayout && renderStackMainStep()}
      {step === 'main' && !inlineLayout && renderMainStep()}
      {step === 'passkey' && !inlineLayout && renderPasskeyStep()}
      {step === 'email' && !inlineLayout && renderEmailStep()}
      {step === 'email-waiting' && !inlineLayout && renderEmailWaitingStep()}
      {step === 'phone' && !inlineLayout && renderPhoneStep()}
      {step === 'phone-code' && !inlineLayout && renderPhoneCodeStep()}
      {step === 'import-wallet' && !inlineLayout && renderImportWalletStep()}
      {step === 'wallets' && !inlineLayout && renderWalletsStep()}
      {step === 'wallet-create' && supabaseUserId && (
        <React.Suspense fallback={<DeHubPageLoader size={56} minHeight="180px" />}>
          <WalletCreateStep
            userId={supabaseUserId}
            onComplete={completeSmartWalletLogin}
          />
        </React.Suspense>
      )}
      {step === 'wallet-secure' && supabaseUserId && (
        <React.Suspense fallback={<DeHubPageLoader size={56} minHeight="180px" />}>
          <WalletCreateStep
            userId={supabaseUserId}
            securing
            onComplete={async () => {
              const [{ clearDeviceSeed }, { finishWalletSecure }] = await Promise.all([
                import('@/lib/wallet-core/device-seed'),
                import('@/lib/wallet-secure-flow'),
              ]);
              await clearDeviceSeed(supabaseUserId);
              finishWalletSecure(true);
              // Let the waiting action resume first: closing the sheet cancels
              // whatever is still waiting on it.
              await new Promise((resolve) => setTimeout(resolve, 0));
              closeLoginModal();
            }}
          />
        </React.Suspense>
      )}
      {step === 'wallet-unlock' && supabaseUserId && (
        <React.Suspense fallback={<DeHubPageLoader size={56} minHeight="180px" />}>
          <WalletUnlockStep userId={supabaseUserId} onComplete={completeSmartWalletLogin} onLogout={handleWalletLogout} />
        </React.Suspense>
      )}
      {/* The server's profile for this login lives on a different wallet
          from the one saved for it, and the client refused to adopt it.
          Nothing here can fix that safely, so nothing is offered but a way
          out: support moves accounts by hand. */}
      {step === 'wallet-restore' && supabaseUserId && (
        <div className="space-y-4">
          <p className="text-white/70 text-sm leading-relaxed">{t('loginModal.restoreContactSupport', 'Your profile is on a different wallet from the one saved for this login, so it can’t be opened here. Nothing has been changed. Contact Riftn support to have it moved.')}</p>
          <button
            type="button"
            onClick={handleWalletLogout}
            className="w-full text-center text-xs text-white/50 hover:text-white/80 transition-colors border-t border-white/10 pt-3"
          >{t('loginModal.useAnotherLogin', 'Use a different login')}</button>
        </div>
      )}
      {/* The site preloader carries every gap in the wallet handoff: the
          resume itself, and a wallet step reached a beat before the identity
          id lands (which used to render an empty sheet). Same mark as the
          route loader, so the login flow doesn't invent its own idiom. */}
      {step === 'resuming' || step === 'wallet-signing' ? (
        // The wait for the session shows nothing of its own: the sheet dims and
        // SignInHandoff holds the picture frame over it. Only the space is kept.
        <div className={layout === 'stack' ? 'h-[250px]' : 'h-[180px]'} aria-hidden />
      ) : step.startsWith('wallet-') && !supabaseUserId ? (
        <DeHubPageLoader size={56} minHeight="180px" />
      ) : null}
    </>
  );
}

export default LoginModalBody;
