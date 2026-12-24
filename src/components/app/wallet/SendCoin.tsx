import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import Check from '@/components/ui/cut-icons/check';
import User from '@/components/ui/cut-icons/profile';
import { OutArrow } from '@/components/ui/out-arrow';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import type { ChainId } from '@/components/app/ChainSelector';
import { SOLANA_EXPLORER_URL, isSolanaChainId } from '@/lib/chains/solana';
import { CHAIN_CONFIGS } from '@/lib/contracts/dhb-token';
import { buildAvatarUrl } from '@/lib/media-url';
import { personHandle, personName } from '@/lib/person-name';
import { tokenLabel, tokensWord } from '@/lib/token-label';
import { amountUnits, cleanAmount, maxSendable, networkFeeCovered, networkFeeSymbol, recipientProblem } from '@/lib/wallet/coin-send';
import type { WalletToken } from '@/lib/wallet/tokens';
import { CHAIN_OPTIONS, TOKEN_ICONS } from './coin-icons';

/**
 * Send any coin in the wallet to anyone: a Riftn person or a plain address.
 * One transfer, the full amount, no Riftn fee.
 */

const fmt = (amount: string) => {
  const value = Number(amount);
  if (value > 0 && value < 0.000001) return '<0.000001';
  return value.toLocaleString(undefined, { maximumFractionDigits: 6 });
};
const chainOf = (coin: WalletToken) => CHAIN_OPTIONS.find(chain => chain.id === coin.chainId);
const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

function CoinLogo({ coin, className = 'h-9 w-9' }: { coin: WalletToken; className?: string }) {
  const icon = TOKEN_ICONS[coin.symbol] || coin.logo;
  const chain = chainOf(coin);
  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      {icon
        ? <img src={icon} alt="" className="h-full w-full rounded-full" />
        : <span className="grid h-full w-full place-items-center rounded-full bg-white/10 text-xs font-bold text-zinc-300">{coin.symbol.slice(0, 2)}</span>}
      {chain && chain.icon !== icon && <img src={chain.icon} alt="" className="absolute -bottom-0.5 -right-1 h-4 w-4 rounded-[5px]" />}
    </span>
  );
}

/** Which coin to send: Tokens first, then everything else held, one row per network. */
export function SendCoinPicker({ open, onOpenChange, coins, tokensBalance, onPick, onPickTokens }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coins: WalletToken[];
  /** Balance of in-app Tokens, or null to leave that row out. */
  tokensBalance: string | null;
  onPick: (coin: WalletToken) => void;
  onPickTokens?: () => void;
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const row = 'flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors active:bg-white/10 [@media(hover:hover)]:hover:bg-white/[0.06]';
  const heading = t('wallet.sendChoose', 'What do you want to send?');
  const list = (
    <>
      {tokensBalance !== null && (
        <button type="button" className={row} onClick={onPickTokens}>
          <img src={TOKEN_ICONS.DHB} alt="" className="h-9 w-9 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">{tokensWord()}</span>
          <span className="text-sm font-medium tabular-nums text-white">{fmt(tokensBalance)}</span>
        </button>
      )}
      {coins.map((coin, index) => (
        <button key={`${coin.chainId}:${coin.address}:${index}`} type="button" className={row} onClick={() => onPick(coin)}>
          <CoinLogo coin={coin} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white">{tokenLabel(coin.symbol)}</span>
            <span className="block truncate text-xs text-zinc-400">{chainOf(coin)?.name}</span>
          </span>
          <span className="text-sm font-medium tabular-nums text-white">{fmt(coin.formattedBalance)}</span>
        </button>
      ))}
    </>
  );
  if (!isMobile) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent data-wallet-page className="border-white/10 bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] sm:max-w-md">
          <DialogHeader><DialogTitle className="text-white">{heading}</DialogTitle></DialogHeader>
          <div className="-mx-2 max-h-[60vh] space-y-1 overflow-y-auto overscroll-contain">{list}</div>
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column glass data-wallet-page className="max-h-[85dvh]">
        <DrawerHeader className="text-left"><DrawerTitle className="text-white">{heading}</DrawerTitle></DrawerHeader>
        <div className="space-y-1 overflow-y-auto overscroll-contain px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{list}</div>
      </DrawerContent>
    </Drawer>
  );
}

interface Recipient { address: string; name?: string; handle?: string; avatar?: string }
type Outcome = 'waiting' | 'done' | 'unknown' | 'failed';

export function SendCoinDialog({ open, onOpenChange, coin, builtInWallet, evmAddress, solanaAddress, sendTo }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coin: WalletToken | null;
  /** Riftn's own wallet: the network fee is on us wherever we sponsor it. */
  builtInWallet: boolean;
  evmAddress: string | null | undefined;
  solanaAddress: string | null | undefined;
  /** Already chosen, such as the member's own cold wallet. */
  sendTo?: { address: string; name: string };
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const [to, setTo] = useState('');
  const [people, setPeople] = useState<any[]>([]);
  const [looking, setLooking] = useState(false);
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [recipientError, setRecipientError] = useState('');
  const [amount, setAmount] = useState('');
  const [step, setStep] = useState<'details' | 'review' | 'sent'>('details');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ hash?: string; outcome: Outcome } | null>(null);
  const inFlight = useRef(false);
  const attempt = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);

  const solana = !!coin && isSolanaChainId(coin.chainId);
  const own = solana ? solanaAddress : evmAddress;
  const symbol = tokenLabel(coin?.symbol);
  const typed = to.trim();
  // A pasted address is taken as it is; anything else is a person to look up.
  const looksLikeAddress = /^0x/i.test(typed) || (solana && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(typed));

  // Every opening is a fresh send: a left-over address must never be reused.
  useEffect(() => {
    if (!open) return;
    attempt.current += 1;
    setTo(''); setPeople([]); setLooking(false); setRecipient(sendTo ?? null); setRecipientError('');
    setAmount(''); setStep('details'); setSending(false); setError(''); setSent(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, coin, sendTo?.address]);

  useEffect(() => {
    if (open && step !== 'details') title.current?.focus();
  }, [open, step]);

  useEffect(() => {
    setPeople([]);
    const query = typed.replace(/^@/, '');
    if (!open || recipient || looksLikeAddress || query.length < 2) { setLooking(false); return; }
    let cancelled = false;
    setLooking(true);
    const timer = setTimeout(async () => {
      try {
        const { searchUsers } = await import('@/lib/api/dehub/users');
        const found = await searchUsers({ q: query, limit: 5 });
        if (!cancelled) setPeople((found?.data ?? []).filter(person => person.address));
      } catch {
        if (!cancelled) setPeople([]);
      } finally {
        if (!cancelled) setLooking(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [typed, looksLikeAddress, open, recipient]);

  if (!coin) return null;

  const problemText = (address: string) => {
    const problem = recipientProblem(address, coin, own);
    return problem === 'invalid' ? t('wallet.invalidAddress')
      : problem === 'self' ? t('wallet.sendSelf', 'This is your own wallet.')
      : problem === 'coin' ? t('wallet.sendCantReceive', 'This address can’t receive coins. Check it again.')
      : '';
  };

  const pickPerson = async (person: any) => {
    const name = personName(person);
    const picked = {
      name, handle: person.username ? personHandle(person) : undefined,
      avatar: buildAvatarUrl(person.address, person.avatarImageUrl || person.avatarUrl || person.avatar_url),
    };
    setRecipientError('');
    if (!solana) {
      const problem = problemText(person.address);
      if (problem) setRecipientError(problem);
      else setRecipient({ ...picked, address: person.address });
      return;
    }
    // SOL cannot go to an 0x address: it needs the Solana wallet they added.
    const mine = attempt.current;
    setLooking(true);
    try {
      const { getAccountInfo } = await import('@/lib/api/dehub/users');
      const address = (await getAccountInfo(person.address))?.solanaAddress;
      if (mine !== attempt.current) return;
      const problem = address ? problemText(address)
        : t('wallet.sendNoSolana', { name, defaultValue: '{{name}} has no Solana address on Riftn. Paste their Solana address instead.' });
      if (problem) setRecipientError(problem);
      else setRecipient({ ...picked, address: address! });
    } catch {
      if (mine === attempt.current) setRecipientError(t('common.somethingWentWrong'));
    } finally {
      if (mine === attempt.current) setLooking(false);
    }
  };

  const target: Recipient | null = recipient ?? (looksLikeAddress && !problemText(typed) ? { address: typed } : null);
  const units = amountUnits(amount, coin.decimals);
  const tooMuch = units !== null && units > coin.balance;
  const ready = !!target && units !== null && !tooMuch;
  const covered = networkFeeCovered(coin.chainId, builtInWallet);
  const feeSymbol = networkFeeSymbol(coin.chainId);
  const explorer = sent?.hash && (solana ? SOLANA_EXPLORER_URL : CHAIN_CONFIGS[coin.chainId as ChainId]?.explorerUrl);
  const heading = step === 'review' ? t('appTokens.reviewTransfer', 'Review transfer')
    : step === 'sent' ? (sent?.outcome === 'done' ? t('appTokens.transferComplete', 'Transfer complete') : t('wallet.sendToken', { symbol }))
    : t('wallet.sendToken', { symbol });

  const fillMax = async () => {
    const mine = attempt.current;
    try {
      const max = await maxSendable(coin, builtInWallet);
      if (mine === attempt.current) setAmount(max);
    } catch {
      if (mine === attempt.current) setError(t('common.somethingWentWrong'));
    }
  };

  const send = async () => {
    if (!target || !units || inFlight.current) return;
    inFlight.current = true;
    const mine = attempt.current;
    const settle = (outcome: Outcome, hash?: string) => {
      if (mine === attempt.current) setSent({ outcome, hash });
      void import('@/lib/wallet/balance-refresh').then(({ refreshWalletBalances }) => refreshWalletBalances(queryClient));
    };
    setSending(true);
    setError('');
    try {
      const { sendNativeToken, sendERC20Token, sendSolanaCoin } = await import('@/lib/wallet/send');
      let hash: string;
      let landed: Promise<boolean | null>;
      if (solana) {
        ({ hash, landed } = await sendSolanaCoin({
          from: own!, to: target.address, mint: coin.isNative ? null : coin.address, units, decimals: coin.decimals,
        }));
      } else {
        const chainId = coin.chainId as ChainId;
        const { switchChain } = await import('@/lib/contracts/aa-utils');
        await switchChain(chainId);
        const result = coin.isNative
          ? await sendNativeToken(target.address, amount, coin.decimals, chainId)
          : await sendERC20Token(coin.address, target.address, amount, coin.decimals, chainId);
        hash = result.hash;
        landed = result.wait().then(receipt => receipt.status === 1, () => null);
      }
      // From here the coins are on their way: nothing below may offer a retry.
      setSent({ outcome: 'waiting', hash });
      setStep('sent');
      void landed.then(ok => settle(ok === null ? 'unknown' : ok ? 'done' : 'failed', hash));
    } catch (err: any) {
      const { isWalletLockedError, parseTxError } = await import('@/lib/contracts/tx-errors');
      const detail = `${err?.name} ${err?.message}`;
      if (err?.code === 'TRANSACTION_CONFIRMATION_PENDING' || /timed out while waiting|ReceiptTimeout/i.test(detail)) {
        setStep('sent');
        settle('unknown');
      } else if (err?.problem) {
        setError(err.problem === 'insufficient' ? t('wallet.insufficientBalance', { symbol })
          : err.problem === 'needsSolForFee' ? t('wallet.sendNeedsFee', { symbol: 'SOL', defaultValue: 'Keep a little {{symbol}} for the network fee.' })
          : err.problem === 'tooSmall' ? t('wallet.sendSolMinimum', 'Solana needs every wallet to hold at least 0.00089 SOL. Send all of it, or change the amount.')
          : t('wallet.sendCantReceive', 'This address can’t receive coins. Check it again.'));
      } else if (!covered && /insufficient funds/i.test(detail)) {
        setError(t('wallet.sendNeedsFee', { symbol: feeSymbol, defaultValue: 'Keep a little {{symbol}} for the network fee.' }));
      // The unlock sheet is already up for a locked wallet; it is not a failure.
      } else if (!isWalletLockedError(err)) {
        setError(solana ? err?.message || t('wallet.transactionFailed') : parseTxError(err, 'send'));
      }
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const face = (person: Recipient, size: string) => (person.avatar
    ? <img src={person.avatar} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
    : <span className={`${size} grid shrink-0 place-items-center rounded-full bg-white/10`}><User className="h-3.5 w-3.5 text-zinc-400" /></span>);
  const line = 'flex items-start justify-between gap-4 py-2.5 text-sm';

  const body = (
    <div className="space-y-4 px-1">
      {step === 'details' && (
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (ready) { setError(''); setStep('review'); } }}>
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
            <CoinLogo coin={coin} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white">{symbol}</span>
              <span className="block truncate text-xs text-zinc-400">{chainOf(coin)?.name}</span>
            </span>
            <span className="text-sm font-medium tabular-nums text-white">{fmt(coin.formattedBalance)}</span>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-400" htmlFor="send-coin-to">{t('appTokens.to')}</label>
            {recipient ? (
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                {face(recipient, 'h-8 w-8')}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-white">{recipient.name}</span>
                  {recipient.handle && <span className="block truncate text-xs text-zinc-400">{recipient.handle}</span>}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => { setRecipient(null); setTo(''); }}>{t('common.edit')}</Button>
              </div>
            ) : (
              <Input
                id="send-coin-to"
                value={to}
                onChange={event => { setRecipientError(''); setTo(event.target.value); }}
                placeholder={t('wallet.sendTo', '@username or wallet address')}
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                className="border-white/10 bg-white/5 text-white"
              />
            )}
            {looking && <p className="flex items-center gap-1.5 text-xs text-zinc-400"><Loader2 className="h-3 w-3 animate-spin" />{t('appTokens.looking')}</p>}
            {!recipient && people.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-white/10 bg-white/5">
                {people.map(person => (
                  <button key={person.address} type="button" onClick={() => void pickPerson(person)} className="flex w-full items-center gap-2 px-3 py-2 text-left active:bg-white/10 [@media(hover:hover)]:hover:bg-white/10">
                    {face({ address: person.address, avatar: buildAvatarUrl(person.address, person.avatarImageUrl || person.avatarUrl || person.avatar_url) }, 'h-8 w-8')}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-white">{personName(person)}</span>
                      {person.username && <span className="block truncate text-xs text-zinc-400">{personHandle(person)}</span>}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {(recipientError || (looksLikeAddress && typed.length >= 32 && problemText(typed))) && (
              <p role="alert" className="text-xs text-red-400">{recipientError || problemText(typed)}</p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm text-zinc-400" htmlFor="send-coin-amount">{t('wallet.amount')}</label>
              <Button type="button" variant="ghost" size="sm" onClick={() => void fillMax()}>{t('staking.max', 'Max')}</Button>
            </div>
            <Input
              id="send-coin-amount"
              inputMode="decimal"
              value={amount}
              onChange={event => { setError(''); setAmount(cleanAmount(event.target.value, coin.decimals)); }}
              placeholder="0"
              autoComplete="off"
              className="border-white/10 bg-white/5 text-white"
            />
            {tooMuch && <p role="alert" className="text-xs text-red-400">{t('wallet.insufficientBalance', { symbol })}</p>}
            {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
          </div>

          <Button type="submit" className="h-12 w-full rounded-xl" disabled={!ready}>
            {t('appTokens.reviewTransfer', 'Review transfer')}
          </Button>
        </form>
      )}

      {step === 'review' && target && (
        <div className="space-y-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center">
            <CoinLogo coin={coin} className="mx-auto h-10 w-10" />
            <p className="mt-2 break-all text-2xl font-semibold tabular-nums text-white">{amount} {symbol}</p>
          </div>
          <div className="divide-y divide-white/10">
            <div className={line}>
              <span className="text-zinc-400">{t('appTokens.to')}</span>
              <span className="min-w-0 text-right">
                {target.name && <span className="block truncate font-medium text-white">{target.name}{target.handle && target.handle !== target.name ? ` · ${target.handle}` : ''}</span>}
                {/* A bare address is shown whole: this is the last look before it cannot be undone. */}
                <span className="block break-all font-mono text-xs text-zinc-300">{target.name ? shortAddress(target.address) : target.address}</span>
              </span>
            </div>
            <div className={line}><span className="text-zinc-400">{t('wallet.sendNetwork', 'Network')}</span><span className="text-white">{chainOf(coin)?.name}</span></div>
            <div className={line}><span className="text-zinc-400">{t('wallet.sendRiftnFee', 'Riftn fee')}</span><span className="text-white">{t('wallet.sendNoFee', 'None')}</span></div>
            <div className={line}>
              <span className="shrink-0 text-zinc-400">{t('wallet.sendNetworkFee', 'Network fee')}</span>
              <span className="text-right text-white">{covered ? t('wallet.sendFeeCovered', 'Covered by Riftn') : t('wallet.sendFeeOwn', { symbol: feeSymbol, defaultValue: 'Paid from your {{symbol}}' })}</span>
            </div>
          </div>
          <p className="text-xs text-zinc-400">{t('wallet.sendFinal', 'Check the details. A sent coin can’t be taken back.')}</p>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button variant="ghost" className="h-12" disabled={sending} onClick={() => setStep('details')}>{t('common.edit')}</Button>
            <Button className="h-12 rounded-xl" disabled={sending} onClick={() => void send()}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-label={t('wallet.sending')} /> : t('wallet.send')}
            </Button>
          </div>
        </div>
      )}

      {step === 'sent' && sent && (
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-white/10 bg-white/5 text-white">
            {sent.outcome === 'waiting' ? <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
              : sent.outcome === 'done' ? <Check className="h-8 w-8 text-emerald-400" aria-hidden="true" />
              : <CoinLogo coin={coin} />}
          </div>
          <div role="status" className="space-y-1">
            <p className="break-all text-2xl font-semibold tabular-nums text-white">{amount} {symbol}</p>
            <p className="break-all text-sm text-zinc-400">{target?.name || target?.address}</p>
            {sent.outcome === 'waiting' && <p className="text-sm text-zinc-400">{t('wallet.sending')}</p>}
            {sent.outcome === 'unknown' && <p className="text-sm text-zinc-300">{t('wallet.sendConfirming', 'Sent. The network is still confirming it, so don’t send it again yet.')}</p>}
            {sent.outcome === 'failed' && <p className="text-sm text-red-400">{t('wallet.transactionFailed')}</p>}
          </div>
          {explorer && (
            <a className="inline-block text-sm text-white underline underline-offset-2" href={`${explorer}/tx/${sent.hash}`} target="_blank" rel="noopener noreferrer">
              {t('wallet.view')} <OutArrow />
            </a>
          )}
          <Button variant="glass" className="h-12 w-full rounded-xl" onClick={() => onOpenChange(false)}>{t('common.done')}</Button>
        </div>
      )}
    </div>
  );

  const onChange = (visible: boolean) => { if (!visible && !inFlight.current) onOpenChange(false); };
  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onChange} dismissible={!sending}>
        <DrawerContent data-wallet-page className="max-h-[92dvh] border-white/10 bg-zinc-950">
          <DrawerHeader className="text-left"><DrawerTitle ref={title} tabIndex={-1} className="text-white">{heading}</DrawerTitle></DrawerHeader>
          <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onChange}>
      <DialogContent data-wallet-page className="border-white/10 bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] sm:max-w-md">
        <DialogHeader><DialogTitle ref={title} tabIndex={-1} className="text-white">{heading}</DialogTitle></DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
