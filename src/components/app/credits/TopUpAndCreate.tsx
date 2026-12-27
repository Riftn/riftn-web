import '@/components/app/wallet/buy-tokens-dial.css';
import './top-up-and-create.css';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { DhbCoin } from '@/components/app/DhbAmount';
import { NearIntentBuy } from '@/components/app/NearIntentBuy';
import type { PackPay } from '@/components/app/wallet/PeerEstimate';
import { packsFor, packUsd } from '@/components/app/wallet/cryptoTopup';
import { keepCreateReturn } from '@/lib/create-return';
import VideoIcon from '@/components/ui/cut-icons/video';
import ImageIcon from '@/components/ui/cut-icons/images';
import MusicIcon from '@/components/ui/cut-icons/music';
import type { TopUpJob } from './top-up';

const PayWithCoinSheet = lazy(() => import('./PayWithCoinSheet'));
const icons = { video: VideoIcon, image: ImageIcon, audio: MusicIcon };

type Props = {
  open: boolean;
  /** The sheet was closed: nothing gets made. */
  onClose: () => void;
  /** The price, and what can already go towards it. */
  cost: number;
  held: number;
  job: TopUpJob;
  /** The payment is in: pay for the job and start it. */
  onFunded: () => void;
  /** The job is being paid for or started. */
  busy?: boolean;
  /** State gallery only: nothing is read or sent. */
  preview?: boolean;
};

/**
 * Running out of Tokens while creating. One button adds a pack and starts the
 * job that was waiting; nobody has to come back and set it up again.
 */
export default function TopUpAndCreate({ open, onClose, cost, held, job, onFunded, busy, preview }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const missing = Math.max(1, Math.ceil(cost - held));
  const packs = packsFor(missing);
  const [picked, setPicked] = useState<number | null>(null);
  const [view, setView] = useState<'packs' | 'models'>('packs');
  const [payGap, setPayGap] = useState(false);
  const pack = packs.find(size => size === picked) ?? packs[0];
  const amount = (tokens: number) => Math.floor(tokens).toLocaleString();
  const gapPrice = `$${Math.max(0.01, missing / 1000).toFixed(2)}`;
  const Icon = icons[job.kind];
  const affordable = (job.models ?? []).filter(model => model.tokens > 0 && model.tokens <= held)
    .sort((a, b) => b.tokens - a.tokens).slice(0, 6);

  // Some ways to pay leave the page. The receipt then offers the way back here.
  useEffect(() => (open && !preview ? keepCreateReturn() : undefined), [open, preview]);

  const funded = () => {
    void client.invalidateQueries({ queryKey: ['spendable-dhb'] });
    onFunded();
  };

  const summary = <>
    <div className="top-up-job">
      <div aria-hidden>{job.picture ? <img src={job.picture} alt="" /> : <Icon className="size-6" />}</div>
      <div className="min-w-0 flex-1">
        <strong>{job.prompt?.trim() || job.name}</strong>
        <span className="token-dial-soft">{[job.prompt?.trim() ? job.name : '', job.detail].filter(Boolean).join(', ')}</span>
      </div>
    </div>
  </>;

  const packView = (pay: Pick<PackPay, 'buy'>) => <>
    {summary}
    <div className="top-up-row mt-4">
      <strong>{t('tokenPacks.have', { defaultValue: 'You have {{amount}}', amount: amount(held) })} <DhbCoin /></strong>
      <span className="token-dial-soft">{t('topUp.needs', { defaultValue: 'Needs {{amount}}', amount: Math.ceil(cost).toLocaleString() })}</span>
    </div>
    <div className="top-up-meter" aria-hidden><i style={{ width: `${Math.min(100, (held / cost) * 100)}%` }} /></div>
    <div className="top-up-packs" role="group" aria-label={t('tokenPacks.choose', { defaultValue: 'Choose a pack' })}>
      {packs.map(size => <button key={size} type="button" aria-pressed={size === pack} disabled={busy} onClick={() => setPicked(size)}>
        <strong>{size.toLocaleString()}</strong><span className="token-dial-soft">{packUsd(size)}</span>
      </button>)}
    </div>
    <div className="top-up-row min-h-11 mt-1" aria-live="polite">
      <span className="token-dial-soft">{t('topUp.left', { defaultValue: 'Left after this' })}</span>
      <strong>{amount(held + pack - cost)} <DhbCoin /></strong>
    </div>
    <button type="button" className="token-dial-buy" disabled={busy} onClick={pay.buy}>
      {busy ? <Loader2 className="mx-auto size-5 animate-spin" aria-label={t('copy.6f1c75a574dc', { defaultValue: 'Paying...' })} />
        : t('topUp.add', { defaultValue: 'Add {{amount}} for {{price}} and create', amount: pack.toLocaleString(), price: packUsd(pack) })}
    </button>
    <button type="button" className="top-up-link mt-1" disabled={busy} onClick={() => setPayGap(true)}>
      {t('topUp.gap', { defaultValue: 'Pay just the {{amount}} another way, about {{price}}', amount: missing.toLocaleString(), price: gapPrice })}
    </button>
    {affordable.length > 0 && <button type="button" className="top-up-link" disabled={busy} onClick={() => setView('models')}>
      {t('topUp.smaller', { defaultValue: 'Make it with the {{amount}} you have', amount: amount(held) })}
    </button>}
  </>;

  return <>
    <Dialog open={open} onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent data-wallet-page data-top-up overlayClassName="z-[120]"
        className="z-[120] block max-h-[90vh] max-w-md overflow-y-auto border-zinc-800 bg-zinc-950 p-5">
        <DialogTitle className="mt-2 pe-10 text-xl font-bold leading-7 text-white sm:mt-0">
          {view === 'models'
            ? t('topUp.smallerTitle', { defaultValue: 'Make it with {{amount}} Tokens', amount: amount(held) })
            : t('topUp.short', { defaultValue: '{{amount}} Tokens short', amount: missing.toLocaleString() })}
        </DialogTitle>
        <DialogDescription className="sr-only">{job.name}</DialogDescription>
        <div className="token-dial">
          {!pack ? null : view === 'models' ? <>
            {summary}
            <div className="top-up-models">
              {affordable.map(model => <button key={model.id} type="button" className="top-up-row"
                onClick={() => { setView('packs'); job.onModel?.(model.id); }}>
                <span className="min-w-0"><strong>{model.name}</strong>{model.note && <span className="token-dial-soft">{model.note}</span>}</span>
                <strong className="flex shrink-0 items-center gap-1">{model.tokens.toLocaleString()} <DhbCoin /><ChevronRight size={16} className="rtl:rotate-180" aria-hidden /></strong>
              </button>)}
            </div>
            <button type="button" className="top-up-link mt-1" onClick={() => setView('packs')}>
              {t('topUp.keep', { defaultValue: 'Add Tokens and keep {{model}}', model: job.name })}
            </button>
          </> : preview ? packView({ buy: () => undefined })
            : <NearIntentBuy tokensToReceive={pack} active={open} deliverAs="app_tokens" onDelivered={funded} renderPacks={packView} />}
        </div>
      </DialogContent>
    </Dialog>
    {payGap && <Suspense fallback={null}>
      <PayWithCoinSheet open={payGap} onOpenChange={setPayGap} topUp costDhb={missing} walletDhb={held}
        title={t('topUp.gapTitle', { defaultValue: 'Pay the missing {{amount}}', amount: missing.toLocaleString() })}
        subtitle={t('topUp.gapNote', { defaultValue: 'Pick a coin you hold. It covers what is missing, then your creation starts.' })}
        onFunded={() => { setPayGap(false); funded(); }} />
    </Suspense>}
  </>;
}
