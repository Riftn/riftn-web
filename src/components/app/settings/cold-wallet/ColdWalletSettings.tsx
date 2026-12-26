/**
 * Settings → Account Security → Cold wallet.
 *
 * Link an outside wallet to move coins to and from it, and, if the person
 * turns it on, to get the account back when its login is lost. The linked
 * wallet never signs anyone in.
 */
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Copy, Loader2, Vault } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { SettingsButton, SettingsRow } from '@/components/app/settings/SettingsRow';
import { SendCoinDialog } from '@/components/app/wallet/SendCoin';
import { TOKEN_ICONS } from '@/components/app/wallet/coin-icons';
import { AuthContext } from '@/contexts/AuthContext';
import {
  cancelRecovery, coldWalletChallenge, disableRecovery, enableRecovery, finishRecovery, getColdWallet, linkColdWallet,
  startRecovery, unlinkColdWallet, type ColdWalletStatus, type TwoFactorProof,
} from '@/lib/api/dehub/cold-wallet';
import { forgetWalletConnect, readBaseCoins, sendFromOutside, signAsAccount, type ColdCoin } from '@/lib/wallet/cold-wallet';
import { isSmartWalletSession } from '@/lib/connection-source';
import { fieldClass, OutsideWalletProof, PrimaryButton, quietClass, shortAddress, useProblemText, WalletPicker } from './OutsideWallet';

export type ColdWalletStep = 'link' | 'home' | 'send' | 'move' | 'unlink' | 'recovery' | 'code' | 'recover' | 'waiting';
export interface ColdWalletPreview { step: ColdWalletStep; status: ColdWalletStatus; coins?: ColdCoin[]; code?: string; closed?: boolean }

const QUERY_KEY = 'cold-wallet';
const EMPTY: ColdWalletStatus = { wallet: null, linkedAt: null, recovery: { enabled: false, usableFrom: null }, incoming: null, outgoing: null };

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
/** Six digits come from the authenticator app; anything longer is a backup code. */
const twoFactorFrom = (typed: string): TwoFactorProof => {
  const code = typed.trim();
  if (!code) return {};
  return /^\d{3}\s?\d{3}$/.test(code) ? { twoFactorCode: code.replace(/\s/g, '') } : { twoFactorBackupCode: code };
};
/** On a chain our token goes by its name, so it isn't mistaken for in-app tokens. */
const coinName = (coin: ColdCoin) => (coin.symbol === 'DHB' ? 'RIFT' : coin.symbol);
const coinAmount = (coin: ColdCoin) => (coin.balanceUnavailable ? '–' : Number(coin.formattedBalance).toLocaleString(undefined, { maximumFractionDigits: 6 }));

function CoinRow({ coin, onClick }: { coin: ColdCoin; onClick?: () => void }) {
  const { t } = useTranslation();
  const inside = (
    <>
      {TOKEN_ICONS[coin.symbol] ? <img src={TOKEN_ICONS[coin.symbol]} alt="" className="size-8 shrink-0 rounded-full" /> : <span className="size-8 shrink-0 rounded-full bg-white/10" />}
      <span className="min-w-0 flex-1 text-start">
        <span className="block text-sm font-medium text-white">{coinName(coin)}</span>
        <span className="block text-xs text-white/60">{coin.paused ? t('coldWallet.paused', 'Can’t be moved right now') : t('coldWallet.onBase', 'On Base')}</span>
      </span>
      <span className="text-sm font-medium tabular-nums text-white">{coinAmount(coin)}</span>
    </>
  );
  if (!onClick) return <div className="flex items-center gap-3 py-2">{inside}</div>;
  return (
    <button type="button" onClick={onClick} disabled={coin.paused || !!coin.balanceUnavailable || coin.balance <= 0n} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white/5 disabled:opacity-45">{inside}</button>
  );
}

function CoinList({ address, preview, onPick }: { address: string | null | undefined; preview?: ColdCoin[]; onPick?: (coin: ColdCoin) => void }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useQuery({
    queryKey: [QUERY_KEY, 'coins', address], queryFn: () => readBaseCoins(address as string), enabled: !!address && !preview, staleTime: 30_000,
  });
  const coins = preview ?? data;
  if (isError) return <button type="button" onClick={() => void refetch()} className="min-h-11 text-sm text-white/70">{t('coldWallet.coinsFailed', 'Couldn’t load the coins. Try again')}</button>;
  if (!coins) return <PageRowsLoading rows={2} round className="h-[104px] justify-center" />;
  return <div>{coins.map(coin => <CoinRow key={coin.address} coin={coin} onClick={onPick && (() => onPick(coin))} />)}</div>;
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-white">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" /><div>{children}</div>
    </div>
  );
}

export function ColdWalletSettings({ preview }: { preview?: ColdWalletPreview } = {}) {
  const { t } = useTranslation();
  const problem = useProblemText();
  const queryClient = useQueryClient();
  // useContext, not useAuth: the state gallery renders this with no AuthProvider.
  const account = useContext(AuthContext)?.walletAddress ?? null;
  const { data, isError, refetch } = useQuery({
    queryKey: [QUERY_KEY, account], queryFn: getColdWallet, enabled: !!account && !preview, staleTime: 30_000,
  });
  const status = preview?.status ?? data;
  const now = status ?? EMPTY;

  const [open, setOpen] = useState(!!preview && !preview.closed);
  const [step, setStep] = useState<ColdWalletStep>(preview?.step ?? 'home');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [twoFactor, setTwoFactor] = useState('');
  const [askTwoFactor, setAskTwoFactor] = useState(false);
  const [code, setCode] = useState(preview?.code ?? '');
  const [saved, setSaved] = useState(false);
  const [username, setUsername] = useState('');
  const [named, setNamed] = useState(false);
  const [moving, setMoving] = useState<ColdCoin | null>(null);
  const [amount, setAmount] = useState('');
  const [sendCoin, setSendCoin] = useState<ColdCoin | null>(null);

  const go = (next: ColdWalletStep) => {
    setStep(next); setError(''); setTwoFactor(''); setAskTwoFactor(false); setSaved(false);
    setMoving(null); setAmount(''); setNamed(false);
    if (next !== 'code' && next !== 'recover') setCode('');
  };
  const show = () => { go(now.outgoing ? 'waiting' : now.wallet ? 'home' : 'link'); setOpen(true); };
  const close = (next: boolean) => {
    // The code can't be shown again, so a stray swipe must not lose it.
    if (!next && (busy || (step === 'code' && !saved && !preview))) return;
    setOpen(next);
  };
  useEffect(() => { if (!open) void forgetWalletConnect(); }, [open]);

  const keep = (next: ColdWalletStatus) => queryClient.setQueryData([QUERY_KEY, account], next);
  const act = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (err: any) {
      if (err?.errorCode === 'TWO_FACTOR_REQUIRED') setAskTwoFactor(true);
      setError(problem(err));
    } finally { setBusy(false); }
  };

  const turnOnRecovery = () => act(async () => {
    const ask = await coldWalletChallenge({ purpose: 'recovery-setup' });
    const { code: fresh, ...next } = await enableRecovery({
      challengeId: ask.challengeId, signature: await signAsAccount(ask.message), ...twoFactorFrom(twoFactor),
    });
    keep(next); go('code'); setCode(fresh);
  });
  const stop = () => act(async () => {
    keep(await cancelRecovery());
    toast.success(t('coldWallet.stopped', 'Recovery stopped'));
    setOpen(false);
  });

  const errorLine = error ? <p role="alert" className="text-sm text-red-400">{error}</p> : null;
  const twoFactorField = askTwoFactor
    ? <Input value={twoFactor} onChange={event => setTwoFactor(event.target.value)} placeholder={t('coldWallet.twoFactor', 'Authenticator or backup code')} aria-label={t('coldWallet.twoFactor', 'Authenticator or backup code')} className={fieldClass} autoComplete="one-time-code" />
    : null;
  const backTo = (next: ColdWalletStep) => <button type="button" disabled={busy} onClick={() => go(next)} className="min-h-11 w-full text-sm text-white/70">{t('common.back', 'Back')}</button>;
  const spinner = busy ? <Loader2 className="size-4 animate-spin" /> : null;
  const wallet = now.wallet ?? '';

  const titles: Partial<Record<ColdWalletStep, string>> = {
    send: t('coldWallet.sendTitle', 'Send to cold wallet'),
    move: t('coldWallet.moveTitle', 'Move to Riftn'),
    unlink: t('coldWallet.unlinkTitle', 'Unlink this wallet?'),
    recovery: t('coldWallet.recoveryTitle', 'Account recovery'),
    code: t('coldWallet.codeTitle', 'Save your recovery code'),
    recover: t('coldWallet.recoverTitle', 'Get an old account back'),
    waiting: t('coldWallet.recoverTitle', 'Get an old account back'),
  };

  let body: ReactNode;
  if (step === 'link') {
    body = (
      <>
        <p className="text-sm leading-relaxed text-white/70">{t('coldWallet.linkIntro', 'Link a wallet you keep somewhere else, such as Ledger, SafePal or MetaMask. You’ll sign a message to show it’s yours. It’s free and moves no coins.')}</p>
        <OutsideWalletProof purpose="link" onProof={async proof => {
          keep(await linkColdWallet(proof));
          toast.success(t('coldWallet.linked', 'Cold wallet linked'));
          go('home');
        }} />
        <p className="text-xs text-white/60">{t('coldWallet.neverSignsIn', 'It can never sign in to your account.')}</p>
        <button type="button" onClick={() => go('recover')} className="min-h-11 w-full text-sm text-white/70 underline underline-offset-4">{t('coldWallet.recoverTitle', 'Get an old account back')}</button>
      </>
    );
  } else if (step === 'home') {
    body = (
      <>
        <button
          type="button"
          onClick={() => { void navigator.clipboard?.writeText(wallet); toast.success(t('coldWallet.addressCopied', 'Address copied')); }}
          className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] p-3 text-start transition-colors hover:bg-white/10"
        >
          <span dir="ltr" className="min-w-0 flex-1 break-all font-mono text-xs leading-relaxed text-white">{wallet}</span>
          <Copy className="size-4 shrink-0 text-white/60" aria-label={t('coldWallet.copyAddress', 'Copy address')} />
        </button>
        <CoinList address={wallet} preview={preview?.coins} />
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" className={quietClass} onClick={() => go('send')}>{t('coldWallet.sendTo', 'Send to it')}</Button>
          <Button type="button" className={quietClass} onClick={() => go('move')}>{t('coldWallet.moveTitle', 'Move to Riftn')}</Button>
        </div>
        <div className="flex items-center gap-3 border-t border-white/10 pt-4">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-white">{t('coldWallet.recoveryTitle', 'Account recovery')}</span>
            <span className="block text-xs text-white/60">{now.recovery.enabled ? t('coldWallet.recoveryOn', 'On. Needs this wallet and your saved code') : t('coldWallet.recoveryOff', 'Off')}</span>
          </span>
          <SettingsButton onClick={() => go('recovery')}>{now.recovery.enabled ? t('coldWallet.manage', 'Manage') : t('coldWallet.setUp', 'Set up')}</SettingsButton>
        </div>
        <button type="button" onClick={() => go('unlink')} className="min-h-11 w-full text-sm font-medium text-red-500">{t('coldWallet.unlink', 'Unlink')}</button>
      </>
    );
  } else if (step === 'send') {
    body = (
      <>
        <p className="text-sm text-white/70">{t('coldWallet.sendIntro', 'Pick a coin from your Riftn wallet. It goes to {{address}} on Base.', { address: shortAddress(wallet) })}</p>
        <CoinList address={account} preview={preview?.coins} onPick={coin => { setOpen(false); setTimeout(() => setSendCoin(coin), 200); }} />
        <p className="text-xs text-white/60">{t('coldWallet.inApp', 'Tokens in your Riftn balance are kept in the app and can’t be sent to an outside wallet.')}</p>
        {backTo('home')}
      </>
    );
  } else if (step === 'move') {
    const typed = Number(amount);
    const ready = moving && /^\d*\.?\d+$/.test(amount) && typed > 0 && (amount.split('.')[1]?.length ?? 0) <= moving.decimals && typed <= Number(moving.formattedBalance);
    body = !moving ? (
      <>
        <p className="text-sm text-white/70">{t('coldWallet.moveIntro', 'Pick a coin in your cold wallet to move to your Riftn wallet.')}</p>
        <CoinList address={wallet} preview={preview?.coins} onPick={setMoving} />
        {backTo('home')}
      </>
    ) : (
      <>
        <Input dir="ltr" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value.replace(',', '.').trim())} placeholder={t('coldWallet.amount', 'Amount in {{coin}}', { coin: coinName(moving) })} aria-label={t('coldWallet.amount', 'Amount in {{coin}}', { coin: coinName(moving) })} className={fieldClass} />
        <p className="text-xs text-white/60">{t('coldWallet.available', '{{amount}} {{coin}} available. Your cold wallet pays a small network fee in ETH.', { amount: coinAmount(moving), coin: coinName(moving) })}</p>
        {ready && account && (
          <WalletPicker onProvider={async (provider, from) => {
            if (from !== wallet) throw new Error('other-wallet');
            await sendFromOutside(provider, from, account, moving, amount);
            toast.success(t('coldWallet.moved', 'Sent. It arrives in your Riftn wallet in a minute or so'));
            void queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'coins'] });
            go('home');
          }} />
        )}
        <p className="text-xs text-white/60">{t('coldWallet.moveOffline', 'Wallet always offline? Send from it to your Riftn address on Base instead.')}</p>
        {backTo('home')}
      </>
    );
  } else if (step === 'unlink') {
    body = (
      <>
        <p className="text-sm leading-relaxed text-white/70">{t('coldWallet.unlinkBody', 'Coins in it stay in it. Account recovery turns off and your saved code stops working.')}</p>
        {errorLine}
        <Button type="button" variant="destructive" disabled={busy} className="h-12 w-full rounded-xl font-semibold" onClick={() => void act(async () => { keep(await unlinkColdWallet()); setOpen(false); })}>{spinner}{t('coldWallet.unlink', 'Unlink')}</Button>
        {backTo('home')}
      </>
    );
  } else if (step === 'recovery') {
    body = (
      <>
        <p className="text-sm leading-relaxed text-white/70">{t('coldWallet.recoveryIntro', 'If you lose your login, your cold wallet and a saved code can move this account to a new one.')}</p>
        <ul className="list-disc space-y-1.5 ps-5 text-sm text-white/70">
          <li>{t('coldWallet.rule1', 'Both are needed. The wallet or the code alone does nothing.')}</li>
          <li>{t('coldWallet.rule2', 'It takes 7 days. We alert you every day and you can stop it from any device.')}</li>
          <li>{t('coldWallet.rule3', 'Coins at your old Riftn address don’t move. Back up that wallet too.')}</li>
        </ul>
        {now.recovery.enabled && now.recovery.usableFrom && new Date(now.recovery.usableFrom).getTime() > Date.now() && (
          <p className="text-xs text-white/60">{t('coldWallet.usableFrom', 'Your code can be used from {{date}}.', { date: day(now.recovery.usableFrom) })}</p>
        )}
        {twoFactorField}{errorLine}
        <PrimaryButton type="button" disabled={busy || (askTwoFactor && !twoFactor.trim())} onClick={() => void turnOnRecovery()}>{spinner}{now.recovery.enabled ? t('coldWallet.newCode', 'Make a new code') : t('coldWallet.turnOn', 'Turn on and get my code')}</PrimaryButton>
        {now.recovery.enabled && <Button type="button" disabled={busy} className={quietClass} onClick={() => void act(async () => { keep(await disableRecovery()); go('home'); })}>{t('coldWallet.turnOff', 'Turn off recovery')}</Button>}
        {backTo('home')}
      </>
    );
  } else if (step === 'code') {
    body = (
      <>
        <p className="text-sm leading-relaxed text-white/70">{t('coldWallet.codeBody', 'We only show this once. Keep it somewhere safe, away from the wallet. We’ll never ask you for it in a message.')}</p>
        <div dir="ltr" data-recovery-code className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-5 text-center font-mono text-[15px] font-medium tracking-wider text-white">{code}</div>
        <Button type="button" className={quietClass} onClick={() => { void navigator.clipboard?.writeText(code); toast.success(t('coldWallet.codeCopied', 'Code copied')); }}>{t('coldWallet.copyCode', 'Copy code')}</Button>
        <label className="flex min-h-11 items-center gap-2 text-sm text-white">
          <Checkbox checked={saved} onCheckedChange={value => setSaved(value === true)} />
          {t('coldWallet.codeSaved', 'I’ve saved this code')}
        </label>
        <PrimaryButton type="button" disabled={!saved} onClick={() => go('home')}>{t('common.done', 'Done')}</PrimaryButton>
      </>
    );
  } else if (step === 'recover') {
    body = !named ? (
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (username.trim() && code.trim()) setNamed(true); }}>
        <p className="text-sm leading-relaxed text-white/70">{t('coldWallet.recoverIntro', 'Lost the login to another account? If you turned on recovery there, you can move it to this login.')}</p>
        <Warning>{t('coldWallet.replaces', 'It replaces the account you’re signed in to now, so use a brand-new one.')}</Warning>
        <Input dir="ltr" value={username} onChange={event => setUsername(event.target.value)} placeholder={t('coldWallet.oldUsername', 'Old @username')} aria-label={t('coldWallet.oldUsername', 'Old @username')} className={fieldClass} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <Input dir="ltr" value={code} onChange={event => setCode(event.target.value)} placeholder={t('coldWallet.savedCode', 'Saved recovery code')} aria-label={t('coldWallet.savedCode', 'Saved recovery code')} className={fieldClass} autoComplete="off" spellCheck={false} />
        <Input value={twoFactor} onChange={event => setTwoFactor(event.target.value)} placeholder={t('coldWallet.twoFactorOptional', 'Two-step backup code, if it had one')} aria-label={t('coldWallet.twoFactorOptional', 'Two-step backup code, if it had one')} className={fieldClass} autoComplete="off" spellCheck={false} />
        <PrimaryButton type="submit" disabled={!username.trim() || !code.trim()}>{t('coldWallet.continue', 'Continue')}</PrimaryButton>
        <button type="button" onClick={() => go(now.wallet ? 'home' : 'link')} className="min-h-11 w-full text-sm text-white/70">{t('common.back', 'Back')}</button>
      </form>
    ) : (
      <>
        <p className="text-sm text-white/70">{t('coldWallet.recoverSign', 'Now sign with the cold wallet that was linked to @{{username}}.', { username: username.trim().replace(/^@/, '') })}</p>
        {twoFactorField}
        <OutsideWalletProof purpose="recover" username={username.trim()} onProof={async proof => {
          try {
            keep(await startRecovery({ ...proof, code: code.trim(), ...twoFactorFrom(twoFactor) }));
          } catch (err: any) {
            if (err?.errorCode === 'TWO_FACTOR_REQUIRED') setAskTwoFactor(true);
            throw err;
          }
          go('waiting');
        }} />
        <button type="button" onClick={() => { setNamed(false); }} className="min-h-11 w-full text-sm text-white/70">{t('coldWallet.changeDetails', 'Change the details')}</button>
      </>
    );
  } else {
    const mine = now.outgoing;
    body = mine ? (
      <>
        <p className="text-base font-medium text-white">@{mine.username}</p>
        <p className="text-sm leading-relaxed text-white/70">{mine.ready
          ? t('coldWallet.readyBody', 'The wait is over. Finish by {{date}} to move the account to this login.', { date: day(mine.expiresAt) })
          : t('coldWallet.waitingBody', 'You can finish on {{date}}. Until then the account is alerted every day and can stop this.', { date: day(mine.readyAt) })}</p>
        {twoFactorField}{errorLine}
        {mine.ready && (
          <PrimaryButton type="button" disabled={busy || (askTwoFactor && !twoFactor.trim())} onClick={() => void act(async () => {
            await finishRecovery(twoFactorFrom(twoFactor));
            // Everything on screen belongs to the account that was just replaced.
            window.location.assign('/app/profile');
          })}>{spinner}{t('coldWallet.finish', 'Get my account back')}</PrimaryButton>
        )}
        <Button type="button" disabled={busy} className={quietClass} onClick={() => void stop()}>{t('coldWallet.giveUp', 'Cancel this recovery')}</Button>
      </>
    ) : <p className="text-sm text-white/70">{t('coldWallet.closed', 'This recovery was stopped.')}</p>;
  }

  return (
    <>
      {now.incoming && (
        <div role="alert" data-cold-wallet-alert className="mb-4 rounded-xl border border-red-400/40 bg-red-500/10 p-3">
          <p className="text-sm font-semibold text-white">{t('coldWallet.incomingTitle', 'Someone is recovering your account')}</p>
          <p className="mt-1 text-sm text-white/80">{t('coldWallet.incomingBody', 'If this isn’t you, stop it now. Otherwise your account can move to a new login on {{date}}.', { date: day(now.incoming.readyAt) })}</p>
          <Button type="button" variant="destructive" disabled={busy} className="mt-3 h-11 w-full rounded-xl font-semibold" onClick={() => void stop()}>{spinner}{t('coldWallet.stop', 'Stop it')}</Button>
          {!open && errorLine}
        </div>
      )}
      <SettingsRow
        icon={<Vault />}
        title={t('coldWallet.title', 'Cold wallet')}
        description={isError ? t('coldWallet.loadFailed', 'Couldn’t load this. Try again.')
          : now.outgoing ? t('coldWallet.rowWaiting', 'Getting @{{username}} back', { username: now.outgoing.username ?? '' })
          : now.wallet ? <span dir="ltr">{shortAddress(now.wallet)}</span>
          : t('coldWallet.rowDesc', 'Link an outside wallet to move coins to and from it, and to get your account back if you lose your login.')}
        action={<SettingsButton disabled={!status && !isError} onClick={() => (isError ? void refetch() : show())}>
          {isError ? t('coldWallet.retry', 'Retry') : now.wallet || now.outgoing ? t('coldWallet.manage', 'Manage') : t('coldWallet.link', 'Link')}
        </SettingsButton>}
      />
      <Drawer open={open} onOpenChange={close}>
        <DrawerContent column className="border-white/10 bg-black/95">
          <DrawerHeader><DrawerTitle className="text-center text-white">{titles[step] ?? t('coldWallet.title', 'Cold wallet')}</DrawerTitle></DrawerHeader>
          <div className="space-y-4 overflow-y-auto px-6 pb-8">{body}</div>
        </DrawerContent>
      </Drawer>
      <SendCoinDialog
        open={!!sendCoin}
        onOpenChange={next => { if (!next) { setSendCoin(null); void queryClient.invalidateQueries({ queryKey: [QUERY_KEY, 'coins'] }); } }}
        coin={sendCoin}
        builtInWallet={!preview && isSmartWalletSession()}
        evmAddress={account}
        solanaAddress={null}
        sendTo={wallet ? { address: wallet, name: t('coldWallet.title', 'Cold wallet') } : undefined}
      />
    </>
  );
}
