/**
 * Picking an outside wallet and, when asked, getting its signature.
 *
 * Three ways in, because a cold wallet can be any of them: a wallet in this
 * browser, one on a phone or a hardware device behind it (QR code), or a
 * device that never goes online, by carrying the message there and the
 * signature back.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Loader2, PenLine, QrCode, Wallet } from 'lucide-react';
import { toast } from 'sonner';

import { Button, type ButtonProps } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { QrTile } from '@/components/app/two-factor/TwoFactorSheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { coldWalletChallenge, type ColdWalletChallenge, type ColdWalletProof, type ColdWalletPurpose } from '@/lib/api/dehub/cold-wallet';
import {
  connectByWalletConnect, findBrowserWallets, outsideAddress, outsideWalletLink, signOutside, type BrowserWallet, type OutsideProvider,
} from '@/lib/wallet/cold-wallet';

export const quietClass = 'w-full h-11 bg-white/10 hover:bg-white/15 border border-white/10 text-white font-medium rounded-xl';
export const fieldClass = 'h-12 bg-white/10 border-white/10 text-white placeholder:text-white/40 rounded-xl';

/** The sheet's one main action. */
export function PrimaryButton(props: ButtonProps) {
  return <Button {...props} className="h-12 w-full rounded-xl bg-white font-semibold text-black hover:bg-white/90" />;
}

/** Opens the pairing inside the wallet app on the same phone. */
const PHONE_WALLETS = [
  { name: 'MetaMask', link: 'https://metamask.app.link/wc?uri=' },
  { name: 'Trust Wallet', link: 'https://link.trustwallet.com/wc?uri=' },
  { name: 'SafePal', link: 'https://link.safepal.io/wc?uri=' },
];

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

const declined = (error: any) => error?.code === 4001 || error?.code === 5000 || /reject|denied|declin|cancel/i.test(String(error?.message ?? ''));

/** A line for the person, whichever wallet or server said no. */
export function useProblemText() {
  const { t } = useTranslation();
  return (error: any): string => {
    const server: Record<string, string> = {
      BAD_WALLET: t('coldWallet.badWallet', 'That is not a wallet address.'),
      OWN_WALLET: t('coldWallet.ownWallet', 'This is already your account wallet. Use a different one.'),
      NO_ACCOUNT: t('coldWallet.noAccount', 'No account with that username.'),
      SAME_ACCOUNT: t('coldWallet.sameAccount', 'You are already signed in to that account.'),
      CHALLENGE_EXPIRED: t('coldWallet.expired', 'This request expired. Start again.'),
      INVALID_SIGNATURE: t('coldWallet.badSignature', 'That signature is not from this wallet. Sign the exact message and try again.'),
      WALLET_TAKEN: t('coldWallet.taken', 'That wallet is already linked to a Riftn account.'),
      WALLET_COOLING: t('linkedWallets.cooling', 'That wallet was linked to another profile less than 30 days ago.'),
      ALREADY_LINKED: t('linkedWallets.already', 'That wallet is already linked here.'),
      HAS_ACCOUNT: t('linkedWallets.refusedAccount', 'That wallet has its own Riftn account, so its tokens already count there. You can send them to this account in the app.'),
      ALREADY_COPIED: t('linkedWallets.refusedCopied', 'The tokens in that wallet are already in Riftn, so they can’t count again.'),
      NOT_ALLOWED: t('linkedWallets.refusedWallet', 'That wallet can’t be linked.'),
      NO_TOKENS: t('linkedWallets.noTokens', 'There are no Riftn tokens in that wallet, so it has nothing to add.'),
      TOO_MANY: t('linkedWallets.tooMany', 'You can link up to 3 wallets.'),
      CANT_READ: t('linkedWallets.cantRead', 'We couldn’t check that wallet. Try again in a minute.'),
      RECOVERY_REFUSED: t('coldWallet.refused', 'That wallet and code don’t match a recovery set up for this account.'),
      RECOVERY_TOO_NEW: t('coldWallet.tooNew', 'Recovery was turned on less than 7 days ago, so it can’t be used yet.'),
      RECOVERY_OPEN: t('coldWallet.alreadyOpen', 'A recovery is already running.'),
      RECOVERY_EXPIRED: t('coldWallet.recoveryExpired', 'This recovery expired. Start again.'),
      RECOVERY_CLOSED: t('coldWallet.closed', 'This recovery was stopped.'),
      NO_RECOVERY: t('coldWallet.closed', 'This recovery was stopped.'),
      NOT_EMPTY: t('coldWallet.notEmpty', 'The recovered account replaces the one you are signed in to. Sign up with a new login first, then recover from there.'),
      ACCOUNT_GONE: t('coldWallet.gone', 'That account can’t be recovered.'),
      ACCOUNT_BANNED: t('coldWallet.gone', 'That account can’t be recovered.'),
      TWO_FACTOR_REQUIRED: t('coldWallet.needsCode', 'Enter the code from your authenticator app, or a backup code.'),
    };
    if (server[error?.errorCode]) return server[error.errorCode];
    if (error?.message === 'other-wallet') return t('coldWallet.otherWallet', 'That is a different wallet. Switch to the linked one in your wallet app and try again.');
    if (declined(error)) return t('coldWallet.declined', 'Cancelled in your wallet. Nothing changed.');
    return t('coldWallet.failed', 'That didn’t work. Nothing changed. Try again.');
  };
}

function Choice({ icon, title, detail, onClick, disabled }: { icon: ReactNode; title: string; detail?: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3 text-start transition-colors hover:bg-white/10 disabled:opacity-50"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10 text-white [&>svg]:size-[18px]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-white">{title}</span>
        {detail && <span className="block text-xs text-white/60">{detail}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-white/50 rtl:rotate-180" />
    </button>
  );
}

/** Lists the wallets that can be reached online and hands back the chosen one. */
export function WalletPicker({ onProvider, onOffline, previewUri }: {
  /** Throws to show why it can't be used; the list comes back. */
  onProvider: (provider: OutsideProvider, address: string) => Promise<void>;
  /** Offer the carry-the-message way too. */
  onOffline?: () => void;
  previewUri?: string;
}) {
  const { t } = useTranslation();
  const problem = useProblemText();
  const isMobile = useIsMobile();
  const [wallets, setWallets] = useState<BrowserWallet[]>([]);
  const [stage, setStage] = useState<'pick' | 'pair' | 'approve'>(previewUri ? 'pair' : 'pick');
  const [uri, setUri] = useState(previewUri ?? '');
  const [error, setError] = useState('');
  const attempt = useRef(0);

  useEffect(() => {
    let gone = false;
    void findBrowserWallets().then(list => { if (!gone) setWallets(list); });
    return () => { gone = true; attempt.current += 1; };
  }, []);

  const run = async (reach: () => Promise<OutsideProvider>) => {
    const mine = ++attempt.current;
    setError('');
    try {
      const provider = await reach();
      const address = await outsideAddress(provider);
      if (mine !== attempt.current) return;
      setStage('approve');
      await onProvider(provider, address);
    } catch (err) {
      if (mine !== attempt.current) return;
      setError(problem(err));
      setStage('pick');
    }
  };

  const pair = () => {
    setUri(''); setStage('pair');
    void run(() => connectByWalletConnect(next => setUri(next)));
  };
  const back = () => { attempt.current += 1; setStage('pick'); };

  if (stage === 'approve') {
    const link = isMobile ? outsideWalletLink() : null;
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center" role="status">
        <Loader2 className="size-5 animate-spin text-white/60" />
        <p className="text-sm text-white">{t('coldWallet.approve', 'Open your wallet and approve the request')}</p>
        {link && <a href={link} className={`${quietClass} grid place-items-center text-sm`}>{t('profileOptions.openWallet', 'Open wallet')}</a>}
        <button type="button" onClick={back} className="min-h-11 px-4 text-sm text-white/70">{t('common.back', 'Back')}</button>
      </div>
    );
  }
  if (stage === 'pair') {
    return (
      <div className="flex flex-col items-center gap-4">
        {uri
          ? <QrTile value={uri} />
          : <div className="grid size-[184px] place-items-center"><Loader2 className="size-5 animate-spin text-white/60" /></div>}
        <p className="max-w-[34ch] text-center text-sm text-white/70">{t('coldWallet.scan', 'Scan this with your wallet app, or paste the link into it.')}</p>
        {isMobile && uri && (
          <div className="grid w-full grid-cols-3 gap-2">
            {PHONE_WALLETS.map(app => (
              <a key={app.name} href={`${app.link}${encodeURIComponent(uri)}`} className="grid h-11 place-items-center rounded-xl border border-white/10 bg-white/10 px-2 text-center text-xs font-medium text-white">{app.name}</a>
            ))}
          </div>
        )}
        <Button
          type="button" disabled={!uri} className={quietClass}
          onClick={() => { void navigator.clipboard?.writeText(uri); toast.success(t('coldWallet.linkCopied', 'Link copied')); }}
        >{t('coldWallet.copyLink', 'Copy link')}</Button>
        <button type="button" onClick={back} className="min-h-11 px-4 text-sm text-white/70">{t('common.back', 'Back')}</button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {wallets.map(wallet => (
        <Choice
          key={wallet.id}
          icon={wallet.icon ? <img src={wallet.icon} alt="" className="size-6 rounded-md" /> : <Wallet />}
          title={wallet.id === 'injected' ? t('coldWallet.thisWallet', 'This wallet') : wallet.name}
          detail={t('coldWallet.inBrowser', 'In this browser')}
          onClick={() => void run(async () => wallet.provider)}
        />
      ))}
      <Choice icon={<QrCode />} title={t('coldWallet.phone', 'Wallet app or hardware wallet')} detail={t('coldWallet.phoneDetail', 'Connect with a QR code or link')} onClick={pair} />
      {onOffline && <Choice icon={<PenLine />} title={t('coldWallet.offline', 'Wallet that stays offline')} detail={t('coldWallet.offlineDetail', 'Sign a message there and paste it here')} onClick={onOffline} />}
      {error && <p role="alert" className="pt-1 text-sm text-red-400">{error}</p>}
    </div>
  );
}

/** Gets the outside wallet to sign the server's message, online or carried over. */
export function OutsideWalletProof({ purpose, username, onProof, previewMessage }: {
  purpose: Exclude<ColdWalletPurpose, 'recovery-setup'>;
  username?: string;
  /** Throws when the server refuses; the reason is shown here. */
  onProof: (proof: ColdWalletProof) => Promise<void>;
  previewMessage?: ColdWalletChallenge;
}) {
  const { t } = useTranslation();
  const problem = useProblemText();
  const [offline, setOffline] = useState(!!previewMessage);
  const [address, setAddress] = useState('');
  const [request, setRequest] = useState<ColdWalletChallenge | null>(previewMessage ?? null);
  const [signature, setSignature] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const act = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (err) { setError(problem(err)); } finally { setBusy(false); }
  };

  if (!offline) {
    return (
      <WalletPicker
        onOffline={() => setOffline(true)}
        onProvider={async (provider, wallet) => {
          const ask = await coldWalletChallenge({ purpose, wallet, username });
          await onProof({ challengeId: ask.challengeId, signature: await signOutside(provider, wallet, ask.message) });
        }}
      />
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={event => {
        event.preventDefault();
        if (busy) return;
        void act(async () => {
          if (!request) setRequest(await coldWalletChallenge({ purpose, wallet: address.trim(), username }));
          else await onProof({ challengeId: request.challengeId, signature: signature.trim() });
        });
      }}
    >
      {request ? (
        <>
          <p className="text-sm text-white/70">{t('coldWallet.signSteps', '1. Copy this message. 2. Sign it in your wallet with “Sign message”. 3. Paste the signature below.')}</p>
          <pre dir="ltr" className="max-h-40 overflow-y-auto whitespace-pre-wrap break-all rounded-xl border border-white/10 bg-white/[0.06] p-3 text-start font-mono text-xs leading-relaxed text-white/80">{request.message}</pre>
          <Button
            type="button" className={quietClass}
            onClick={() => { void navigator.clipboard?.writeText(request.message); toast.success(t('coldWallet.messageCopied', 'Message copied')); }}
          >{t('coldWallet.copyMessage', 'Copy message')}</Button>
          <Input dir="ltr" value={signature} onChange={event => setSignature(event.target.value)} placeholder={t('coldWallet.signature', 'Signature (starts with 0x)')} aria-label={t('coldWallet.signature', 'Signature (starts with 0x)')} className={fieldClass} autoComplete="off" spellCheck={false} />
        </>
      ) : (
        <Input dir="ltr" value={address} onChange={event => setAddress(event.target.value)} placeholder={t('coldWallet.address', 'Cold wallet address (0x…)')} aria-label={t('coldWallet.address', 'Cold wallet address (0x…)')} className={fieldClass} autoComplete="off" spellCheck={false} />
      )}
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <PrimaryButton type="submit" disabled={busy || (request ? !signature.trim() : !/^0x[0-9a-f]{40}$/i.test(address.trim()))}>
        {busy && <Loader2 className="size-4 animate-spin" />}
        {t('coldWallet.continue', 'Continue')}
      </PrimaryButton>
      <button type="button" disabled={busy} onClick={() => { setOffline(false); setRequest(null); setSignature(''); setError(''); }} className="min-h-11 w-full text-sm text-white/70">{t('common.back', 'Back')}</button>
    </form>
  );
}
