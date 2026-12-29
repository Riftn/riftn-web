import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import qrcode from 'qrcode-generator';
import Check from '@/components/ui/cut-icons/check';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useIsMobile } from '@/hooks/use-mobile';
import { checkPayment, estimateFee, pay, pendingPayment, type PayOutcome, type Payment } from '@/lib/bitcoin/pay';
import { invoiceForAddress, readPayTarget, type BitcoinNetwork, type PayTarget } from '@/lib/bitcoin/request';
import { invoicePaid, makeInvoice, MOST_SATS } from '@/lib/bitcoin/wallet';
import { satsInUsd } from './BitcoinRow';
import { BitcoinScan } from './BitcoinScan';

export type BitcoinView = 'receive' | 'send' | 'request' | 'scan';

interface Props {
  owner: string;
  network: BitcoinNetwork;
  price?: number;
  balance: number;
  view: BitcoinView;
  onView: (view: BitcoinView | null) => void;
  onChanged: () => void;
}

const FIELD = 'border-white/10 bg-white/5 text-white';
const sats = (value: number) => `${value.toLocaleString()} sats`;
const digits = (value: string) => value.replace(/\D/g, '').slice(0, 9);

async function lockedWallet(error: unknown) {
  const { isWalletLockedError } = await import('@/lib/contracts/tx-errors');
  return isWalletLockedError(error);
}

export default function BitcoinSheet(props: Props) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [found, setFound] = useState('');
  const [busy, setBusy] = useState(false);
  const { view, onView } = props;
  const heading = view === 'receive' ? t('bitcoin.receiveTitle', 'Receive bitcoin')
    : view === 'request' ? t('bitcoin.requestTitle', 'Request bitcoin')
    : view === 'scan' ? t('bitcoin.scan', 'Scan')
    : t('bitcoin.sendTitle', 'Send bitcoin');
  const body = view === 'scan' ? <BitcoinScan network={props.network} onFound={value => { setFound(value); onView('send'); }} />
    : view === 'send' ? <SendBitcoin {...props} start={found} onBusy={setBusy} />
    : <GetBitcoin key={view} {...props} />;
  const onChange = (open: boolean) => { if (!open && !busy) onView(null); };

  if (isMobile) {
    return (
      <Drawer open onOpenChange={onChange} dismissible={!busy}>
        <DrawerContent glass data-wallet-page className="max-h-[92dvh]">
          <DrawerHeader><DrawerTitle className="text-white">{heading}</DrawerTitle></DrawerHeader>
          <div className="overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{body}</div>
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open onOpenChange={onChange}>
      <DialogContent data-wallet-page className="border-white/10 bg-black/60 backdrop-blur-[24px] backdrop-saturate-[180%] sm:max-w-sm">
        <DialogHeader><DialogTitle className="text-white">{heading}</DialogTitle></DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}

function InvoiceQr({ invoice }: { invoice: string }) {
  const code = qrcode(0, 'L');
  // Capitals fit the smaller alphabet, which makes a code that is easier to scan.
  code.addData(invoice.toUpperCase(), 'Alphanumeric');
  code.make();
  return (
    <div data-keep-white className="mx-auto w-full max-w-64 rounded-2xl bg-white p-4 [&_svg]:h-full [&_svg]:w-full">
      <div className="aspect-square" aria-hidden="true" dangerouslySetInnerHTML={{ __html: code.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }} />
    </div>
  );
}

/** Receive leaves the amount to the payer, Request asks for a fixed one. */
function GetBitcoin({ owner, network, price, balance, view, onView, onChanged }: Props) {
  const { t } = useTranslation();
  const fixed = view === 'request';
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [made, setMade] = useState<{ id: string; invoice: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [paid, setPaid] = useState(false);
  const value = Number(amount);
  const room = Math.max(0, MOST_SATS - balance);
  const full = room === 0;
  const over = fixed && value > room;

  const make = async () => {
    setBusy(true);
    setError('');
    try {
      setMade(await makeInvoice(owner, network, fixed ? value : 0, note.trim()));
    } catch (err) {
      if (await lockedWallet(err)) onView(null);
      else setError(t('common.somethingWentWrong', 'Something went wrong'));
    } finally {
      setBusy(false);
    }
  };

  const started = useRef(false);
  useEffect(() => {
    if (fixed || full || started.current) return;
    started.current = true;
    void make();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const id = made?.id;
  useEffect(() => {
    if (!id || paid) return;
    let stopped = false;
    const timer = setInterval(() => {
      if (document.hidden) return;
      void invoicePaid(owner, network, id).then(done => {
        if (!done || stopped) return;
        setPaid(true);
        onChanged();
      }).catch(() => undefined);
    }, 3000);
    return () => { stopped = true; clearInterval(timer); };
  }, [id, paid, owner, network, onChanged]);

  const limit = <p className="text-center text-xs text-zinc-400">{t('bitcoin.keepSmall', { defaultValue: 'Keep only spending money here, up to {{amount}}.', amount: sats(MOST_SATS) })}</p>;

  if (paid) {
    return (
      <div className="space-y-4 py-2 text-center">
        <Check className="mx-auto h-8 w-8 text-white" aria-hidden="true" />
        <p role="status" className="text-xl font-semibold tabular-nums text-white">
          {fixed ? t('bitcoin.gotAmount', { defaultValue: 'You got {{amount}}', amount: sats(value) }) : t('bitcoin.got', 'You got bitcoin')}
        </p>
        <Button variant="glass" className="h-12 w-full" onClick={() => onView(null)}>{t('common.done', 'Done')}</Button>
      </div>
    );
  }
  if (full) {
    return (
      <div className="space-y-4 pb-1">
        <p className="text-sm text-zinc-300">{t('bitcoin.full', { defaultValue: 'You hold {{amount}} or more. Send some on before you get more.', amount: sats(MOST_SATS) })}</p>
        <Button className="h-12 w-full" onClick={() => onView('send')}>{t('wallet.send', 'Send')}</Button>
      </div>
    );
  }
  if (made) {
    return (
      <div className="space-y-4">
        {fixed && (
          <div className="text-center">
            <p className="text-2xl font-semibold tabular-nums text-white">{sats(value)}</p>
            <p className="text-sm text-zinc-400">{satsInUsd(value, price)}</p>
          </div>
        )}
        <InvoiceQr invoice={made.invoice} />
        <Button variant="glass" className="h-12 w-full" onClick={() => {
          void navigator.clipboard.writeText(made.invoice).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => setError(t('common.somethingWentWrong', 'Something went wrong')));
        }}>
          {copied ? t('common.copied', 'Copied') : t('bitcoin.copyInvoice', 'Copy invoice')}
        </Button>
        {error && <p role="alert" className="text-center text-xs text-red-400">{error}</p>}
        {limit}
      </div>
    );
  }
  if (!fixed) {
    return error ? (
      <div className="space-y-4 text-center">
        <p role="alert" className="text-sm text-red-400">{error}</p>
        <Button variant="glass" className="h-12 w-full" onClick={() => void make()}>{t('common.retry', 'Retry')}</Button>
      </div>
    ) : (
      // Holds the size of the code, so nothing jumps when it arrives.
      <div className="space-y-4">
        <div role="status" aria-label={t('common.loading', 'Loading')} className="mx-auto grid aspect-square w-full max-w-64 place-items-center rounded-2xl bg-white/5"><Loader2 className="h-6 w-6 animate-spin text-zinc-400" /></div>
        <div className="h-12" />
        {limit}
      </div>
    );
  }
  return (
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (value && !over && !busy) void make(); }}>
      <Amount id="bitcoin-request" value={amount} onChange={setAmount} price={price}
        error={over ? t('bitcoin.tooMuch', { defaultValue: 'You can ask for up to {{amount}}.', amount: sats(room) }) : ''} />
      <div className="space-y-2">
        <label htmlFor="bitcoin-note" className="text-sm text-zinc-400">{t('bitcoin.note', 'Note')}</label>
        <Input id="bitcoin-note" value={note} maxLength={100} onChange={event => setNote(event.target.value)} autoComplete="off" className={FIELD} />
      </div>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      <Button type="submit" className="h-12 w-full" disabled={!value || over} loading={busy}>{t('bitcoin.request', 'Request')}</Button>
      {limit}
    </form>
  );
}

function Amount({ id, value, onChange, price, error }: { id: string; value: string; onChange: (value: string) => void; price?: number; error?: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3 text-sm text-zinc-400">
        <label htmlFor={id}>{t('bitcoin.amount', 'Amount in sats')}</label>
        <span className="tabular-nums">{Number(value) > 0 && satsInUsd(Number(value), price)}</span>
      </div>
      <Input id={id} inputMode="numeric" value={value} placeholder="0" autoComplete="off" onChange={event => onChange(digits(event.target.value))} className={FIELD} />
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

const short = (value: string) => (value.length > 40 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value);

function SendBitcoin({ owner, network, price, balance, onView, onChanged, start, onBusy }: Props & { start: string; onBusy: (busy: boolean) => void }) {
  const { t } = useTranslation();
  const [to, setTo] = useState(start);
  const [amount, setAmount] = useState('');
  // A payment that was never seen to end comes first: it may still have gone.
  const [payment, setPayment] = useState<Payment | null>(() => pendingPayment(owner, network));
  const [outcome, setOutcome] = useState<PayOutcome | null>(payment ? 'waiting' : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const target: PayTarget | null = readPayTarget(to, network);
  const asked = target?.kind === 'invoice' ? target.sats : null;
  const value = asked ?? Number(amount);
  const tooMuch = value > balance;

  useEffect(() => { onBusy(busy); }, [busy, onBusy]);

  useEffect(() => {
    if (outcome !== 'waiting' || !payment) return;
    let stopped = false;
    const look = () => void checkPayment(owner, network, payment).then(next => {
      if (stopped || next === 'waiting') return;
      setOutcome(next);
      onChanged();
    }).catch(() => undefined);
    look();
    const timer = setInterval(look, 4000);
    return () => { stopped = true; clearInterval(timer); };
  }, [outcome, payment, owner, network, onChanged]);

  const run = async (work: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      const problem = (err as { problem?: string })?.problem;
      if (await lockedWallet(err)) onView(null);
      else if (problem === 'address') setError(t('bitcoin.addressFailed', 'This Lightning address didn’t answer. Check it, or ask for an invoice.'));
      else if (problem === 'addressAmount') setError(t('bitcoin.addressAmount', 'This address doesn’t take that amount.'));
      else if (/balance/i.test(String((err as Error)?.message))) setError(t('wallet.insufficientBalance', { symbol: 'Bitcoin', defaultValue: 'Insufficient {{symbol}} balance' }));
      else setError(t('bitcoin.notSent', 'Nothing was sent. Try again.'));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const review = () => run(async () => {
    if (!target) return;
    const id = crypto.randomUUID();
    if (target.kind === 'spark') {
      setPayment({ id, kind: 'spark', to: target.value, sats: value, maxFee: 0, label: target.value });
      return;
    }
    const invoice = target.kind === 'address' ? await invoiceForAddress(target.value, value, network) : target.value;
    const open = target.kind === 'invoice' && target.sats === null;
    const maxFee = await estimateFee(owner, network, invoice, open ? value : undefined);
    setPayment({ id, kind: 'invoice', to: invoice, sats: value, open, maxFee, label: target.value });
  });

  const send = () => run(async () => {
    const next = await pay(owner, network, payment!).catch(error => {
      // A refused id is spent. The next try is a new payment.
      setPayment(last => (last ? { ...last, id: crypto.randomUUID() } : last));
      throw error;
    });
    setOutcome(next);
    onChanged();
  });

  if (outcome && payment) {
    return (
      <div className="space-y-4 py-2 text-center">
        <div className="grid h-10 place-items-center text-white">
          {outcome === 'waiting' ? <Loader2 className="h-8 w-8 animate-spin" aria-hidden="true" /> : outcome === 'done' ? <Check className="h-8 w-8" aria-hidden="true" /> : null}
        </div>
        <div role="status" className="space-y-1">
          <p className="text-2xl font-semibold tabular-nums text-white">{sats(payment.sats)}</p>
          <p className="break-all text-sm text-zinc-400">{short(payment.label)}</p>
          {outcome === 'waiting' && <p className="text-sm text-zinc-300">{t('bitcoin.onItsWay', 'On its way. Don’t send it again yet.')}</p>}
          {outcome === 'done' && <p className="text-sm text-zinc-300">{t('bitcoin.sent', 'Sent')}</p>}
          {outcome === 'failed' && <p className="text-sm text-red-400">{t('bitcoin.cameBack', 'It didn’t go through. Your bitcoin comes back to you.')}</p>}
        </div>
        <Button variant="glass" className="h-12 w-full" onClick={() => onView(null)}>{t('common.done', 'Done')}</Button>
      </div>
    );
  }

  if (payment) {
    const line = 'flex items-start justify-between gap-4 py-2.5 text-sm';
    return (
      <div className="space-y-4">
        <div className="py-2 text-center">
          <p className="text-2xl font-semibold tabular-nums text-white">{sats(payment.sats)}</p>
          <p className="text-sm text-zinc-400">{satsInUsd(payment.sats, price)}</p>
        </div>
        <div className="divide-y divide-white/10">
          {/* Shown whole: this is the last look before it cannot be undone. */}
          <div className={line}><span className="text-zinc-400">{t('appTokens.to', 'To')}</span><span className="min-w-0 break-all text-right text-white">{payment.kind === 'spark' ? payment.label : short(payment.label)}</span></div>
          <div className={line}><span className="text-zinc-400">{t('wallet.sendNetworkFee', 'Network fee')}</span><span className="tabular-nums text-white">{payment.maxFee ? t('bitcoin.upTo', { defaultValue: 'Up to {{amount}}', amount: sats(payment.maxFee) }) : t('wallet.sendNoFee', 'None')}</span></div>
        </div>
        <p className="text-xs text-zinc-400">{t('bitcoin.final', 'Sent bitcoin can’t be taken back.')}</p>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button variant="ghost" className="h-12" disabled={busy} onClick={() => { setPayment(null); setError(''); }}>{t('common.edit', 'Edit')}</Button>
          <Button className="h-12" loading={busy} disabled={payment.sats + payment.maxFee > balance} onClick={() => void send()}>{t('wallet.send', 'Send')}</Button>
        </div>
        {payment.sats + payment.maxFee > balance && <p role="alert" className="text-xs text-red-400">{t('bitcoin.feeShort', 'There isn’t enough left for the fee.')}</p>}
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (target && value > 0 && !tooMuch) void review(); }}>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 text-sm text-zinc-400">
          <label htmlFor="bitcoin-to">{t('appTokens.to', 'To')}</label>
          <span className="tabular-nums">{sats(balance)}</span>
        </div>
        <Input id="bitcoin-to" value={to} onChange={event => { setTo(event.target.value); setError(''); }}
          placeholder={t('bitcoin.sendTo', 'Lightning invoice or address')}
          autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} className={FIELD} />
        {to.trim().length > 20 && !target && <p role="alert" className="text-xs text-red-400">{t('bitcoin.cantRead', 'This isn’t a Lightning invoice or address.')}</p>}
      </div>
      {asked === null
        ? <Amount id="bitcoin-amount" value={amount} onChange={next => { setAmount(next); setError(''); }} price={price} />
        : <p className="text-center text-2xl font-semibold tabular-nums text-white">{sats(asked)}</p>}
      {value > 0 && tooMuch && <p role="alert" className="text-xs text-red-400">{t('wallet.insufficientBalance', { symbol: 'Bitcoin', defaultValue: 'Insufficient {{symbol}} balance' })}</p>}
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
      <Button type="submit" className="h-12 w-full" disabled={!target || !(value > 0) || tooMuch} loading={busy}>{t('appTokens.reviewTransfer', 'Review transfer')}</Button>
    </form>
  );
}
