import { CoinCard } from '@/components/app/wallet/CoinCard';
import { formatCount } from '@/lib/format-count';
import { HIDDEN_BALANCE, useBalanceHidden } from '@/lib/balance-privacy';
import { shortDay, shortDayTime } from '@/lib/short-date';
import { OutArrow } from '@/components/ui/out-arrow';
import { TokenAmount, TokenText, tokenSlot } from '@/components/app/DhbAmount';
import { tokenLabel, tokensWord } from '@/lib/token-label';
import { useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useIsMobile } from '@/hooks/use-mobile';
import { AuthContext } from '@/contexts/AuthContext';
import Send from '@/components/ui/cut-icons/send';
import User from '@/components/ui/cut-icons/profile';
import { Button } from '@/components/ui/button';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { DhbCoin } from '@/components/app/DhbAmount';
import { APP_TOKENS_QUERY_KEY, useAppTokens } from '@/hooks/use-app-tokens';
import { getMySubscriptions, setSubscriptionRenewal, type Subscription } from '@/lib/api/dehub/subscriptions';
import {
  findAppTokenRecipient, getMyRiftTipCredits, getOlderAppTokenEntries, newAppTokenKey, sendAppTokens,
  type AppTokenEntry, type AppTokenPerson,
} from '@/lib/api/dehub/app-tokens';
import dehubCoin from '@/assets/dehub-coin.png';
import { BankTopupDialog, useBankTopupPacks } from './BankTopup';
import { CryptoTokenBuyDialog, useCryptoTopupEnabled } from './CryptoTokenBuy';
import { personHandle as nameHandle, personName as nameOf, someone } from '@/lib/person-name';
import { buildAvatarUrl } from '@/lib/media-url';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { errorLine } from '@/lib/error-line';

/** How many movements the server sends at a time. */
const HISTORY_PAGE = 30;

/** Everything before the first page, a page at a time. Starts over when the newest movement changes. */
function useOlderEntries(first: AppTokenEntry[] | undefined) {
  const newest = first?.[0]?.at;
  const [older, setOlder] = useState<{ newest?: string; rows: AppTokenEntry[]; done: boolean }>({ rows: [], done: false });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const mine = older.newest === newest ? older : { newest, rows: [], done: false };
  const entries = [...(first ?? []), ...mine.rows];
  const more = !mine.done && (first?.length ?? 0) >= HISTORY_PAGE;
  const loadMore = async () => {
    const last = entries[entries.length - 1];
    if (!last || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      const rows = await getOlderAppTokenEntries(last.at);
      setOlder({ newest, rows: [...mine.rows, ...rows], done: rows.length < HISTORY_PAGE });
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  return { entries, more, loading, failed, loadMore };
}

/**
 * App tokens in the wallet: DHB held on Riftn, not on a chain. The row opens
 * the balance and its history; Send moves app tokens to another account and
 * never touches a chain.
 */

const fmt = (amount: string | number) =>
  Number(amount).toLocaleString(undefined, { maximumFractionDigits: 6 });

function personName(p?: AppTokenPerson) {
  if (!p) return '';
  if (!p.address) return someone();
  return nameHandle(p, nameOf(p));
}

function EntryRow({ entry }: { entry: AppTokenEntry }) {
  const { t } = useTranslation();
  const amountsHidden = useBalanceHidden();
  const who = personName(entry.counterparty);
  const receipt = entry.receipt;
  const url = receipt && /^0x[a-fA-F0-9]{40}$/.test(receipt.contract) && /^[1-9][0-9]{0,77}$/.test(receipt.id)
    ? `https://bscscan.com/nft/${receipt.contract}/${receipt.id}` : null;
  const label = {
    opening: t('appTokens.kindOpening'),
    send: entry.purpose === 'group_gift' ? t('groupGift.title')
      : entry.purpose === 'dao' ? t('dao.title') : t('appTokens.kindSent', { name: who }),
    // Held tokens that came back read as a refund, not as money from a person.
    receive: entry.purpose === 'linked_wallet' ? t('linkedWallets.movedIn', 'Linked wallet')
      : entry.purpose?.endsWith('_refund') ? t('appTokens.kindRefund') : t('appTokens.kindReceived', { name: who }),
    spend: entry.purpose === 'group_boost' ? t('boost.history', { defaultValue: 'Group boost' })
      : entry.purpose === 'mint_storage' ? t('mintStorage.year')
      : entry.purpose === 'live_captions' ? t('stages.subtitles')
      : entry.purpose === 'square_tip' ? t('square.tipRow', 'Tip in Town Hall Square')
      : entry.purpose === 'platform_fee' ? t('appTokens.kindFee', { defaultValue: 'Riftn fee' }) : t('appTokens.kindSpent'),
    refund: t('appTokens.kindRefund'),
    deposit: t('appTokens.kindDeposit'),
    adjust: t('appTokens.kindAdjust'),
    reward: entry.purpose === 'depin_reward'
      ? t('appTokens.kindReward', 'Storage node reward')
      : t('appTokens.kindEarned', 'Earned on Riftn'),
    stake: t('appTokens.kindStaked', 'Staked'),
    unstake: t('appTokens.kindUnstaked', 'Unstaked'),
  }[entry.kind];
  const positive = !entry.amount.startsWith('-');
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-sm text-white truncate">{label}</p>
        <p className="text-xs text-zinc-500 truncate">
          {shortDayTime(entry.at)}{entry.note ? ` · ${entry.note}` : ''}
        </p>
        {url && (
          <a className="text-sm text-white underline underline-offset-2" href={url} target="_blank" rel="noopener noreferrer">
            {t("postInfo.viewOnExplorer", { explorer: "BscScan" })} <OutArrow />
          </a>
        )}
      </div>
      <span className={`shrink-0 text-sm font-medium ${positive ? 'text-emerald-400' : 'text-white'}`}>
        {amountsHidden ? HIDDEN_BALANCE : `${positive ? '+' : '−'}${fmt(entry.amount.replace('-', ''))}`} <DhbCoin />
      </span>
    </div>
  );
}

/** The DHB row at the top of the wallet list, plus its drawer. */
export function AppTokensRow({ onSend, price }: { onSend: () => void; price?: number }) {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useAppTokens();
  const history = useOlderEntries(data?.entries);
  const unknown = isError && !data;
  const label = tokensWord();
  // Not useAuth: the state gallery draws this without an AuthProvider.
  const auth = useContext(AuthContext);
  const walletAddress = auth?.walletAddress;
  const banned = !!auth?.user?.isBanned;
  const [open, setOpen] = useState(false);
  const [savingRenewal, setSavingRenewal] = useState(false);
  const renewals = useQuery({
    queryKey: ['subscription-renewals', walletAddress],
    queryFn: getMySubscriptions,
    enabled: open && !!walletAddress,
    retry: false,
  });
  const changeRenewal = async (sub: Subscription) => {
    setSavingRenewal(true);
    try {
      const saved = await setSubscriptionRenewal(sub, !sub.autoRenew);
      if (saved.autoRenew !== !sub.autoRenew) throw new Error('unchanged');
    } catch {
      toast.error(t('agents.fee.renewSaveFailed'));
    } finally {
      await renewals.refetch();
      setSavingRenewal(false);
    }
  };
  const amountsHidden = useBalanceHidden();
  const usd = price && data ? Number(data.balance) * price : 0;
  const worth = !data || amountsHidden ? null : [
    usd > 0 ? (usd < 0.01 ? '<$0.01' : `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`) : '',
    Number(data.staked) > 0 ? t('appTokens.stakedBalance', { amount: formatCount(Number(data.staked)), defaultValue: '{{amount}} staked' }) : '',
  ].filter(Boolean).join(' · ');
  const [topupOpen, setTopupOpen] = useState(false);
  const canTopUp = useBankTopupPacks(open && !banned).data?.enabled === true && !banned;
  const canBuyWithCrypto = useCryptoTopupEnabled() && !banned;
  const [cryptoOpen, setCryptoOpen] = useState(false);
  const actionCount = 1 + (canTopUp ? 1 : 0) + (canBuyWithCrypto ? 1 : 0);
  const { data: credits } = useQuery({
    queryKey: ['rift-tip-credits', walletAddress],
    queryFn: getMyRiftTipCredits,
    enabled: open && !!walletAddress && !banned,
    retry: false,
  });

  return (
    <>
      <CoinCard
        symbol="DHB"
        icon={dehubCoin}
        name={<span className="capitalize">{label}</span>}
        amount={isLoading ? <Loader2 className="h-5 w-5 animate-spin opacity-60" /> : unknown ? '—' : amountsHidden ? HIDDEN_BALANCE : fmt(data?.balance ?? 0)}
        worth={worth}
        onClick={() => setOpen(true)}
      />

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent glass data-wallet-page>
          <DrawerHeader>
            <DrawerTitle className="text-white">{tokensWord()}</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-4 max-h-[70vh] overflow-y-auto">
            {unknown ? <LoadFailed onRetry={() => { void refetch(); if (renewals.isLoadingError) void renewals.refetch(); }} /> : <div>
              <p className="text-2xl font-bold text-white"><TokenAmount amount={amountsHidden ? HIDDEN_BALANCE : data ? fmt(data.balance) : '—'} coinClassName="h-6 w-6" /></p>
              {Number(data?.staked) > 0 && (
                <p className="mt-2 text-sm text-zinc-400">{t('appTokens.stakedBalance', { amount: amountsHidden ? HIDDEN_BALANCE : fmt(data?.staked ?? 0), defaultValue: '{{amount}} staked' })}</p>
              )}
            </div>}
            {credits && (credits.balance > 0 || credits.received > 0) && (
              <div className="border-t border-white/10 pt-4">
                <p className="font-medium text-white">{t('riftTipCredits.title', { defaultValue: 'Tip credits' })}</p>
                <p className="mt-2 text-sm text-zinc-400">
                  {t('riftTipCredits.balance', { defaultValue: '{{amount}} credits available', amount: amountsHidden ? HIDDEN_BALANCE : fmt(credits.balance) })}
                </p>
                <p className="text-sm text-zinc-400">
                  {t('riftTipCredits.received', { defaultValue: '{{amount}} credits received as tips', amount: amountsHidden ? HIDDEN_BALANCE : fmt(credits.received) })}
                </p>
                <p className="mt-2 text-xs text-zinc-500">
                  {t('riftTipCredits.terms', { defaultValue: 'Tip credits stay in Riftn. Purchased credits do not expire and cannot be withdrawn or converted into tokens.' })}
                </p>
              </div>
            )}
            <div className={actionCount === 3 ? 'grid grid-cols-3 gap-2' : actionCount === 2 ? 'grid grid-cols-2 gap-2' : ''}>
              {canBuyWithCrypto && (
                <Button variant="glass" className="w-full h-11" onClick={() => { setOpen(false); setCryptoOpen(true); }}>
                  {canTopUp ? t('nearBuy.title') : t('bankTopup.addTokens')}
                </Button>
              )}
              {canTopUp && (
                <Button variant="glass" className="w-full h-11" onClick={() => { setOpen(false); setTopupOpen(true); }}>
                  {t('bankTopup.addTokens')}
                </Button>
              )}
              <Button variant="glass" className="w-full h-11 gap-2" disabled={data?.held} onClick={() => { setOpen(false); onSend(); }}>
                <Send className="w-4 h-4" />
                {t('wallet.send')}
              </Button>
            </div>
            <div>
              {renewals.data?.filter(s => s.isActive && s.renewalTokens && s.renewalMonths).map(sub => (
                <label key={sub.id} className="flex items-center justify-between gap-3 py-3 text-white text-sm">
                  <span>{sub.plan?.name} · {shortDay(sub.endDate)}
                    <span className="block text-zinc-400">{t('subscriptions.renewEvery', {
                      amount: fmt(sub.renewalTokens!), days: sub.renewalMonths === 12 ? 365 : sub.renewalMonths! * 30,
                    })}</span>
                  </span>
                  <Switch checked={!!sub.autoRenew} disabled={savingRenewal} onCheckedChange={() => void changeRenewal(sub)} />
                </label>
              ))}
              {renewals.isLoadingError && !!data && <LoadFailed onRetry={() => renewals.refetch()} busy={renewals.isFetching} />}
              {!unknown && <p className="mb-1 text-[15px] font-semibold text-white">{t('appTokens.history')}</p>}
              {unknown ? null : !data ? <PageRowsLoading rows={4} bare className="py-3" label={t('common.loading')} /> : data.entries?.length ? (
                <div className="divide-y divide-white/5">
                  {history.entries.map((e, i) => <EntryRow key={`${e.at}-${i}`} entry={e} />)}
                  {history.failed ? <LoadFailed onRetry={() => history.loadMore()} busy={history.loading} /> : history.more && (
                    <div className="pt-3">
                      <KitButton variant="quiet" className="w-full" disabled={history.loading} onClick={() => void history.loadMore()}>{t('common.loadMore')}</KitButton>
                    </div>
                  )}
                </div>
              ) : (
                <p className="py-4 text-sm text-zinc-500">{t('appTokens.noHistory')}</p>
              )}
            </div>
          </div>
        </DrawerContent>
      </Drawer>
      {canTopUp && <BankTopupDialog open={topupOpen} onOpenChange={setTopupOpen} />}
      {canBuyWithCrypto && <CryptoTokenBuyDialog open={cryptoOpen} onOpenChange={setCryptoOpen} />}
    </>
  );
}

/** Send app tokens to a username or address. Nothing goes on chain. */
export function AppTokenSendDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data } = useAppTokens(open);
  // Not useAuth: the state gallery draws this without an AuthProvider.
  const auth = useContext(AuthContext);
  const walletAddress = auth?.walletAddress;
  // A banned account can send its tokens, but not a message with them.
  const banned = !!auth?.user?.isBanned;
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [recipient, setRecipient] = useState<AppTokenPerson | null>(null);
  const [looking, setLooking] = useState(false);
  const [sending, setSending] = useState(false);
  const [step, setStep] = useState<'details' | 'review' | 'sent'>('details');
  const [receipt, setReceipt] = useState<{ balance: string; to: AppTokenPerson; amount: string } | null>(null);
  const [sendError, setSendError] = useState('');
  const inFlight = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const isMobile = useIsMobile();
  const reducedMotion = useReducedMotion();
  // One key per attempt: kept across a retry of the same send, replaced once it lands.
  const keyRef = useRef(newAppTokenKey());

  const balance = Number(data?.balance ?? 0);
  const value = Number(amount);
  const tooMuch = !!data && value > balance;
  const canSend = !!data && !data.held && !!recipient && !looking && /^\d+(\.\d{1,6})?$/.test(amount) && value >= 1 && !tooMuch;
  const remaining = (Math.round(balance * 1_000_000) - Math.round(value * 1_000_000)) / 1_000_000;
  const stepTitle = step === 'review' ? t('appTokens.reviewTransfer', 'Review transfer')
    : step === 'sent' ? t('appTokens.transferComplete', 'Transfer complete')
    : t('appTokens.sendTitle');

  useEffect(() => {
    setRecipient(null);
    setLooking(false);
    const text = to.trim();
    if (text.length < 2) return;
    let cancelled = false;
    setLooking(true);
    const timer = setTimeout(async () => {
      try {
        const found = await findAppTokenRecipient(text);
        if (!cancelled) setRecipient(found);
      } catch {
        if (!cancelled) setRecipient(null);
      } finally {
        if (!cancelled) setLooking(false);
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [to]);

  // A changed send is a new send, so it gets a new key.
  useEffect(() => { keyRef.current = newAppTokenKey(); }, [to, amount, note]);

  useEffect(() => {
    if (open && step !== 'details') title.current?.focus();
  }, [open, step]);

  const close = () => {
    if (inFlight.current) return;
    setStep('details');
    setReceipt(null);
    setSendError('');
    onOpenChange(false);
  };

  const send = async () => {
    if (!recipient || inFlight.current || step !== 'review') return;
    inFlight.current = true;
    setSending(true);
    setSendError('');
    try {
      const result = await sendAppTokens({ to: recipient.address, amount, key: keyRef.current, purpose: 'transfer', note: note.trim() || undefined });
      setReceipt({ ...result, amount });
      setStep('sent');
      setTo('');
      setAmount('');
      setNote('');
      const queryKey = [APP_TOKENS_QUERY_KEY, walletAddress?.toLowerCase()];
      queryClient.setQueryData<typeof data>(queryKey, current => current ? { ...current, balance: result.balance } : current);
      void queryClient.invalidateQueries({ queryKey });
    } catch (err: any) {
      const code = err?.errorCode;
      setSendError(
        code === 'INSUFFICIENT' ? t('appTokens.errorInsufficient')
          : code === 'RATE_LIMIT' ? t('appTokens.errorRateLimit')
          : code === 'NO_RECIPIENT' ? t('appTokens.errorNoRecipient')
          : code === 'WALLET_HELD' ? t('banned.held')
          : code === 'SELF' ? t('appTokens.errorSelf')
          : errorLine(err, t('appTokens.errorGeneric')),
      );
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  const body = (
    <div className="space-y-4">
      {step === 'details' && (
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          if (canSend) { setSendError(''); setStep('review'); }
        }}>
          <div className="space-y-2">
            <label className="text-sm text-zinc-400" htmlFor="app-token-to">{t('appTokens.to')}</label>
            <Input
              id="app-token-to"
              value={to}
              onChange={e => { setRecipient(null); setTo(e.target.value); }}
              placeholder={t('appTokens.toPlaceholder')}
              autoComplete="off"
              className="bg-white/5 border-white/10 text-white"
            />
            {looking ? (
              <p className="text-xs text-zinc-500 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" />{t('appTokens.looking')}</p>
            ) : recipient ? (
              <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-lg px-3 py-2">
                {recipient.avatarImageUrl
                  ? <img src={buildAvatarUrl(recipient.address, recipient.avatarImageUrl)} alt="" className="w-6 h-6 rounded" />
                  : <div className="w-6 h-6 rounded bg-white/10 flex items-center justify-center"><User className="w-3 h-3 text-zinc-400" /></div>}
                <span className="text-sm text-white truncate">{recipient.displayName || personName(recipient)}</span>
                {recipient.displayName && <span className="text-xs text-zinc-500 truncate">{personName(recipient)}</span>}
              </div>
            ) : to.trim().length >= 2 ? (
              <p className="text-xs text-zinc-500">{t('appTokens.errorNoRecipient')}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm text-zinc-400" htmlFor="app-token-amount">{t('appTokens.amount')}</label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400">{t('appTokens.available', { amount: data ? fmt(balance) : '—' })}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setAmount(data?.balance ?? '0')}>{t('staking.max', 'Max')}</Button>
              </div>
            </div>
            <Input
              id="app-token-amount"
              inputMode="decimal"
              value={amount}
              onChange={e => setAmount(e.target.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').replace(/(\.\d{6})\d+$/, '$1'))}
              placeholder="0"
              className="bg-white/5 border-white/10 text-white"
            />
            {tooMuch && <p className="text-xs text-red-400">{t('appTokens.errorInsufficient')}</p>}
            {value > 0 && value < 1 && <p className="text-xs text-zinc-400">{t('appTokens.minimumTransfer', 'Minimum transfer is 1 token.')}</p>}
          </div>

          {!banned && <details open={note ? true : undefined}>
            <summary className="cursor-pointer text-sm text-zinc-400">{t('appTokens.addNote', 'Add a note')}</summary>
            <Input
              value={note}
            maxLength={140}
            onChange={e => setNote(e.target.value)}
              aria-label={t('appTokens.notePlaceholder')}
              placeholder={t('appTokens.notePlaceholder')}
              className="mt-2 bg-white/5 border-white/10 text-white"
            />
          </details>}

          {data?.held && <p className="text-sm text-zinc-400">{t('banned.held')}</p>}
          <Button type="submit" variant="glass" className="w-full h-12" disabled={!canSend}>
            {t('appTokens.reviewTransfer', 'Review transfer')}
          </Button>
        </form>
      )}

      {step === 'review' && recipient && (
        <div className="space-y-4">
          <div className="py-2 text-center">
            {recipient.avatarImageUrl && <img src={buildAvatarUrl(recipient.address, recipient.avatarImageUrl)} alt="" className="mx-auto mb-2 h-10 w-10 rounded-full object-cover" />}
            <p className="text-3xl font-semibold tabular-nums text-white"><TokenAmount amount={fmt(amount)} coinClassName="h-6 w-6" /></p>
            <p className="mt-1 break-words text-sm text-zinc-400">{recipient.displayName || personName(recipient)}{recipient.displayName && recipient.username ? ' · ' + personName(recipient) : ''}</p>
          </div>
          {note.trim() && <p className="break-words text-sm text-zinc-400">{note.trim()}</p>}
          <p className="text-sm text-zinc-400"><TokenText text={t('appTokens.balanceAfterSend', { amount: fmt(remaining), symbol: tokenSlot(), defaultValue: 'After sending: {{amount}} {{symbol}}' })} /></p>
          {sendError && <p role="alert" className="text-sm text-red-400">{sendError}</p>}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button variant="ghost" className="h-12" disabled={sending} onClick={() => setStep('details')}>{t('common.edit', 'Edit')}</Button>
            <Button variant="glass" className="h-12" disabled={sending} onClick={() => void send()}>
              {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-label={t('wallet.sending')} /> : t('appTokens.sendButton')}
            </Button>
          </div>
        </div>
      )}

      {step === 'sent' && receipt && (
        <motion.div className="space-y-4 py-2 text-center" initial={reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
          <Check className="mx-auto h-8 w-8 text-white" aria-hidden="true" />
          <div role="status">
            <p className="text-3xl font-semibold tabular-nums text-white"><TokenAmount amount={fmt(receipt.amount)} coinClassName="h-6 w-6" /></p>
            <p className="mt-1 text-sm text-zinc-400">{t('appTokens.sent', { amount: fmt(receipt.amount), name: personName(receipt.to) })}</p>
          </div>
          <p className="text-sm text-zinc-400">{t('appTokens.available', { amount: fmt(receipt.balance) })}</p>
          <Button variant="glass" className="h-12 w-full" onClick={close}>{t('common.done', 'Done')}</Button>
        </motion.div>
      )}
    </div>
  );

  const onChange = (visible: boolean) => { if (!visible) close(); };
  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onChange} dismissible={!sending}>
        <DrawerContent glass data-wallet-page className="max-h-[92dvh]">
          <DrawerHeader>
            <DrawerTitle ref={title} tabIndex={-1} className="text-white">{stepTitle}</DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onChange}>
      <DialogContent data-wallet-page className="bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] border-white/10 sm:max-w-md">
        <DialogHeader><DialogTitle ref={title} tabIndex={-1} className="text-white">{stepTitle}</DialogTitle></DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
