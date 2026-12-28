/**
 * The sign-in options themselves: the email field and every other way in.
 *
 * On the boot path with the sheet's shell, on purpose, so they are drawn in
 * the same frame as the sheet. What they do lives in LoginModalBody, which is
 * loaded separately. Until it is here `LoginEarlyOptions` stands in with these
 * same pieces, remembers what was typed and what was tapped, and the body
 * carries on from there (`EarlySignIn`).
 *
 * Keep the imports light: nothing here may reach wagmi or the wallet code.
 */
import { useLayoutEffect, useRef, useState, type FormEvent, type MutableRefObject, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Fingerprint, KeyRound, Loader2, Mail, Phone } from 'lucide-react';
import Wallet from '@/components/ui/cut-icons/wallet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth, useIsConnecting } from '@/contexts/AuthContext';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { usePasskeySupport } from '@/lib/passkey-support';
import { AppleIcon, GoogleIcon, TelegramIcon } from './login-icons';
import { LoginSavedProfiles } from './LoginSavedProfiles';
import type { LoginStep } from './steps';

export type LoginOption = 'email' | 'google' | 'apple' | 'phone' | 'passkey' | 'telegram' | 'wallets' | 'import-wallet';

/** What happened on the sheet before the code behind the options had loaded. */
export interface EarlySignIn {
  /** The option tapped, still to be carried out. */
  pick: LoginOption | null;
  /** The email field had the cursor when the real one replaced it. */
  typing: boolean;
}

/** The typed address survives the hand-over from the early field to the real one. */
export function useLoginEmail() {
  return useSurfaceDraft('src/components/app/login/LoginModalBody.tsx:email', '');
}

const Line = () => <div role="none" className="h-px flex-1 shrink-0 bg-white/10" />;

interface EmailFormProps {
  email: string;
  onEmail: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  busy?: boolean;
  sending?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  children?: ReactNode;
}

export function LoginEmailForm({ email, onEmail, onSubmit, busy, sending, inputRef, children }: EmailFormProps) {
  const { t } = useTranslation();
  return (
    <form onSubmit={onSubmit} className="space-y-2.5" noValidate>
      <label htmlFor="login-stack-email" className="sr-only">{t('loginModal.emailPlaceholder')}</label>
      <div className="relative">
        <Input
          id="login-stack-email"
          ref={inputRef}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder={t('loginModal.emailPlaceholder')}
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          disabled={busy}
          className="h-14 text-center bg-transparent border-white/30 text-white text-base placeholder:text-white/40 rounded-xl"
        />
      </div>
      {children}
      <Button
        type="submit"
        disabled={busy}
        className="w-full h-14 bg-white hover:opacity-90 text-black text-base font-bold rounded-xl"
      >
        {sending ? (
          <span className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            {t('loginModal.sendingLink')}
          </span>
        ) : (
          t('loginModal.continueEmail')
        )}
      </Button>
    </form>
  );
}

interface OptionsProps {
  /** The option being carried out: its icon turns into the spinner. */
  active?: LoginOption | null;
  busy?: boolean;
  passkey: boolean;
  onPick: (option: LoginOption) => void;
  /** Pointer over (or on) the wallet option: its code can start arriving. */
  onWalletIntent?: () => void;
}

/** The sheet's row: one tap each, under the email field. */
export function LoginOptionRow({ step, active, busy, passkey, onPick, onWalletIntent }: OptionsProps & { step: LoginStep }) {
  const { t } = useTranslation();
  const option = (id: LoginOption, icon: ReactNode, label: string, name: string) => (
    <button
      key={id}
      type="button"
      onClick={() => onPick(id)}
      {...(id === 'wallets' ? { onPointerEnter: onWalletIntent, onPointerDown: onWalletIntent } : {})}
      disabled={busy}
      className="login-stack-option text-white disabled:opacity-50"
      aria-label={name}
    >
      <span className="login-stack-option__disc">{active === id ? <Loader2 className="w-5 h-5 animate-spin" /> : icon}</span>
      {label}
    </button>
  );
  // The open method's slot turns into Email, so the row keeps the same shape
  // and switching back is the same tap in the same place.
  const email = () => option('email', <Mail className="w-5 h-5" />, t('loginStack.email', 'Email'), t('loginModal.continueEmail'));
  return (
    <>
      <div className="flex items-center gap-3">
        <Line />
        <span className="text-white/40 text-xs font-medium">{t('loginStack.orContinueWith', 'or continue with')}</span>
        <Line />
      </div>
      <div className="flex gap-2">
        {option('google', <GoogleIcon />, 'Google', t('loginModal.continueGoogle'))}
        {option('apple', <AppleIcon />, 'Apple', t('loginModal.continueApple', 'Continue with Apple'))}
        {step === 'phone' || step === 'phone-code'
          ? email()
          : option('phone', <Phone className="w-5 h-5" />, t('loginStack.phone', 'Phone'), t('loginModal.continuePhone', 'Continue with phone'))}
        {passkey && (step === 'passkey'
          ? email()
          : option('passkey', <Fingerprint className="w-5 h-5" />, t('loginStack.fingerprint', 'Bio'), t('loginModal.continuePasskey', 'Continue with bio')))}
        {option('telegram', <TelegramIcon />, 'Telegram', t('loginModal.continueTelegram', 'Continue with Telegram'))}
        {/* One way in for every wallet: connect one, or import a key from the
            list it opens. */}
        {step === 'wallets' || step === 'import-wallet'
          ? email()
          : option('wallets', <Wallet className="w-5 h-5" />, t('nav.wallet', 'Wallet'), t('loginModal.connectWallet'))}
      </div>
    </>
  );
}

/** The full-width list used when adding another profile. */
export function LoginOptionList({ active, busy, passkey, onPick, onWalletIntent }: OptionsProps) {
  const { t } = useTranslation();
  const spinner = <Loader2 className="w-5 h-5 animate-spin" />;
  const option = (id: LoginOption, icon: ReactNode, name: string) => (
    <Button
      key={id}
      onClick={() => onPick(id)}
      disabled={busy}
      className="w-full h-12 bg-white/10 hover:bg-white/15 text-white rounded-xl flex items-center justify-center gap-3 border border-white/10"
    >
      {active === id ? spinner : icon}
      <span>{name}</span>
    </Button>
  );
  const walletClass = 'w-full h-12 bg-transparent hover:bg-white/5 text-white rounded-xl flex items-center justify-center gap-3 border-white/10';
  return (
    <>
      <div className="space-y-3">
        {option('email', <Mail className="w-5 h-5" aria-hidden="true" />, t('loginModal.continueEmail'))}
        {passkey && option('passkey', <Fingerprint className="w-5 h-5" />, t('loginModal.continuePasskey', 'Continue with bio'))}
        {option('google', <GoogleIcon />, t('loginModal.continueGoogle'))}
        {option('phone', <Phone className="w-5 h-5" />, t('loginModal.continuePhone', 'Continue with phone'))}
        {option('apple', <AppleIcon />, t('loginModal.continueApple', 'Continue with Apple'))}
        {option('telegram', <TelegramIcon />, t('loginModal.continueTelegram', 'Continue with Telegram'))}
      </div>

      <div className="flex items-center gap-3 py-2">
        <Line />
        <span className="text-white/40 text-sm">{t('loginModal.or')}</span>
        <Line />
      </div>

      <Button
        onClick={() => onPick('wallets')}
        onPointerEnter={onWalletIntent}
        onPointerDown={onWalletIntent}
        disabled={busy}
        variant="outline"
        className={walletClass}
      >
        {active === 'wallets' ? spinner : <Wallet className="w-5 h-5" />}
        <span>{t('loginModal.connectWallet')}</span>
      </Button>

      {/* Wallet import opens its own key/seed form and authenticates the
          wallet directly. */}
      <Button onClick={() => onPick('import-wallet')} disabled={busy} variant="outline" className={walletClass}>
        {active === 'import-wallet' ? spinner : <KeyRound className="w-5 h-5 shrink-0" />}
        <span className="truncate">{t('copy.a865110e919b', 'Import wallet')}</span>
      </Button>
    </>
  );
}

/**
 * The options while the code behind them is still on its way. Looks and
 * measures the same as the real ones, so the swap cannot be seen. A tap shows
 * its spinner at once and is carried out by the body the moment it mounts.
 */
export function LoginEarlyOptions({ layout, early }: { layout: 'default' | 'stack'; early: MutableRefObject<EarlySignIn> }) {
  const [email, setEmail] = useLoginEmail();
  const { isAuthenticated, switchToProfile } = useAuth();
  const isConnecting = useIsConnecting();
  const passkey = usePasskeySupport();
  const [picked, setPicked] = useState(early.current.pick);
  const inputRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const state = early.current;
    // This view can replace itself (first frame, then the loading boundary).
    if (state.typing) focusAtEnd(inputRef.current);
    state.typing = false;
    return () => {
      // Runs before the field leaves the page, so the cursor is still in it.
      state.typing = !!inputRef.current && document.activeElement === inputRef.current;
    };
  }, [early]);
  const pick = (option: LoginOption) => {
    early.current.pick = option;
    setPicked(option);
  };
  const saved = isAuthenticated ? null : <LoginSavedProfiles disabled={isConnecting} onSwitch={(id) => { void switchToProfile(id); }} />;
  if (layout === 'default') {
    return (
      <div className="space-y-4" data-login-early>
        {saved}
        <LoginOptionList active={picked} busy={isConnecting} passkey={passkey} onPick={pick} />
      </div>
    );
  }
  return (
    <div className="space-y-4" data-login-early>
      {saved}
      <div className="login-stack-method" data-login-method="main">
        <LoginEmailForm
          email={email}
          onEmail={setEmail}
          onSubmit={(e) => { e.preventDefault(); pick('email'); }}
          busy={isConnecting}
          sending={picked === 'email' && !!email.trim()}
          inputRef={inputRef}
        />
      </div>
      <LoginOptionRow step="main" active={picked} busy={isConnecting} passkey={passkey} onPick={pick} />
    </div>
  );
}

/** Puts the cursor back after the text, where someone mid-word left it. */
export function focusAtEnd(input: HTMLInputElement | null): void {
  if (!input) return;
  input.focus({ preventScroll: true });
  // An email field has no selection API: writing its value moves the cursor
  // to the end.
  const text = input.value;
  input.value = '';
  input.value = text;
}
