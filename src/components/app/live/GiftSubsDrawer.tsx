/**
 * Gift subscriptions from a live stream: one of the creator's plans for a
 * named person, or for N people picked at random from the stream's chat.
 *
 * The API fixes the recipients and the price, takes it from the token balance
 * and grants them in one call. Where that is off, the wallet sends the payment
 * and the API reads it off the chain before granting, so a gift is never
 * granted unpaid and a paid one is never lost to a dropped confirmation.
 */
import { PageTilesLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatUnits } from 'ethers';
import { Loader2 } from 'lucide-react';
import Gift from '@/components/ui/cut-icons/gifts';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TokenAmount } from '@/components/app/subscriptions/TokenAmount';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { tokenPayError, useCreatorPlans } from '@/hooks/use-subscriptions';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import { DHB_PRELISTING_USD, dhbForUsd } from '@/lib/subscription-pricing';
import { isPlanPublished, planPrice, type SubscriptionPlan } from '@/lib/api/dehub/subscriptions';
import {
  clearPendingGift,
  confirmSubscriptionGift,
  payGiftWithTokens,
  quoteSubscriptionGift,
  reconcilePendingGifts,
  rememberPendingGift,
  type GiftResult,
} from '@/lib/api/dehub/live-hype';
import { toastTxError } from '@/lib/tx-error-toast';
import { BASE_CHAIN_ID } from '@/lib/contracts';
import type { ChainId } from '@/components/app/ChainSelector';
import { cn } from '@/lib/utils';
import { LoadFailed } from '@/components/app/LoadFailed';

const COUNTS = [1, 5, 10, 20, 50, 100] as const;

type Stage = 'idle' | 'preparing' | 'wallet' | 'confirming' | 'recording';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  creatorAddress: string;
  creatorName?: string;
  /** The live stream random gifts go to. */
  streamId?: string | null;
}

/** Gifting subscriptions as a sheet of its own. */
export function GiftSubsDrawer({ open, onOpenChange, creatorAddress, creatorName, streamId }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <Drawer open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DrawerContent column glass className="px-4 pb-8 max-h-[85dvh]">
        <DrawerHeader className="pl-0 border-b border-white/10 mb-4 text-left">
          <DrawerTitle className="text-white flex items-center gap-2">
            <Gift className="w-5 h-5" />
            {t('liveHype.gift.title')}
          </DrawerTitle>
        </DrawerHeader>
        <GiftSubsPanel
          open={open}
          onClose={() => onOpenChange(false)}
          onBusy={setBusy}
          creatorAddress={creatorAddress}
          creatorName={creatorName}
          streamId={streamId}
        />
      </DrawerContent>
    </Drawer>
  );
}

interface PanelProps extends Omit<Props, 'onOpenChange'> {
  /** Done, or called off: back to what it was opened from. */
  onClose: () => void;
  /** A gift being paid must not be closed over. */
  onBusy?: (busy: boolean) => void;
  /** Shown inside a sheet that already draws its own way back. */
  inFlow?: boolean;
  /** Where a sender who is short buys tokens, when the sheet around this has its own step for it. */
  onBuyTokens?: () => void;
}

/**
 * Gifting subscriptions, without a sheet around it: the tip sheet shows it as
 * one of its own steps.
 */
export function GiftSubsPanel({ open, onClose, onBusy, creatorAddress, creatorName, streamId, inFlow = false, onBuyTokens }: PanelProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { plans, isLoading, isError, refetch } = useCreatorPlans(creatorAddress, open);
  const buyable = useMemo(() => plans.filter((p) => isPlanPublished(p) && p.isActive !== false), [plans]);
  const [planId, setPlanId] = useState<string | null>(null);
  const plan: SubscriptionPlan | undefined = buyable.find((p) => String(p.id || p._id) === planId) ?? buyable[0];
  const [mode, setMode] = useState<'random' | 'user'>(streamId ? 'random' : 'user');
  const [count, setCount] = useState<number>(5);
  const [recipient, setRecipient] = useState('');
  const [stage, setStage] = useState<Stage>('idle');

  const usdPrice = (p: SubscriptionPlan) => (planPrice(p) ?? 0) *
    (p.currency?.toUpperCase() === 'DHB' ? DHB_PRELISTING_USD : 1);
  const unit = plan ? usdPrice(plan) : 0;
  const n = mode === 'random' ? count : 1;
  const navigate = useNavigate();
  const cost = dhbForUsd(unit * n, DHB_PRELISTING_USD);
  const tokenPay = useTokenCheckout(cost, open);
  // The tokens page takes cards, bank and crypto.
  const buyTokens = () => {
    if (onBuyTokens) return onBuyTokens();
    onClose();
    navigate('/app/buy');
  };

  const gift = useMutation({
    mutationFn: async (): Promise<GiftResult> => {
      if (!plan) throw new Error(t('liveHype.gift.noPlan'));
      if (tokenPay.unavailable) throw new Error(t('liveHype.gift.notReady'));
      setStage('preparing');
      const quote = await quoteSubscriptionGift(
        String(plan.id || plan._id),
        {
          ...(mode === 'random' ? { count, streamId: streamId || '' } : { recipient: recipient.trim() }),
          ...(tokenPay.on ? { paymentMethod: 'app_tokens', expectedUnitMicros: Math.round(unit * 1e6), expectedDuration: plan.duration } : {}),
        },
      );
      if (!quote.giftId || (!tokenPay.on && (!quote.dhbToken || !quote.treasuryAddress))) throw new Error(t('liveHype.gift.notReady'));
      if (quote.mode === 'random' && quote.count < quote.requested) {
        toast.info(t('liveHype.gift.fewer', { count: quote.count }));
      }
      if (tokenPay.on) {
        setStage('recording');
        return payGiftWithTokens(quote.giftId);
      }
      const chainId = (quote.chainId || BASE_CHAIN_ID) as ChainId;
      setStage('wallet');
      const { sendERC20Token } = await import('@/lib/wallet/send');
      const tx = await sendERC20Token(quote.dhbToken, quote.treasuryAddress, formatUnits(BigInt(quote.dhbAmountWei), 18), 18, chainId);
      // Remember the payment as soon as it has a hash: if the receipt wait
      // times out or the tab closes, the next open still grants the gift.
      rememberPendingGift({ giftId: quote.giftId, hash: tx.hash, chainId });
      setStage('confirming');
      let receipt: Awaited<ReturnType<typeof tx.wait>>;
      try {
        receipt = await tx.wait();
      } catch (err) {
        const replacement = err as { code?: string; cancelled?: boolean };
        if (replacement?.code === 'TRANSACTION_REPLACED' && replacement.cancelled) clearPendingGift(quote.giftId);
        throw err;
      }
      if (receipt.status === 0) {
        clearPendingGift(quote.giftId);
        throw Object.assign(new Error(t('liveHype.gift.failed')), { code: 'TRANSACTION_REVERTED' });
      }
      // A gas-price bump can mine the same transfer under a new hash.
      if (receipt.hash !== tx.hash) rememberPendingGift({ giftId: quote.giftId, hash: receipt.hash, chainId });
      setStage('recording');
      // The API reads the chain, which can lag the receipt by a block or two.
      let result: GiftResult | null = null;
      for (let attempt = 0; attempt < 5 && !result; attempt++) {
        try {
          result = await confirmSubscriptionGift(quote.giftId, receipt.hash, chainId);
        } catch (err: any) {
          if (attempt === 4 || !/not visible|pending/i.test(String(err?.message || ''))) throw err;
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
      clearPendingGift(quote.giftId);
      return result!;
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['plans'] });
      toast.success(t('liveHype.gift.done', { count: result.granted || result.count }));
      onClose();
    },
    onError: (err: Error) => {
      const refused = tokenPayError(err);
      if (refused) toast.error(refused);
      else toastTxError(err, t('liveHype.gift.failed'), { context: 'subscribe' });
    },
    onSettled: () => {
      setStage('idle');
      void queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    },
  });

  // Finish any earlier gift that was paid while its confirmation never landed.
  useEffect(() => {
    if (open) void reconcilePendingGifts();
  }, [open]);

  const busy = gift.isPending;
  useEffect(() => { onBusy?.(busy); }, [busy, onBusy]);
  const canSend = !!plan && !busy && (mode === 'random' ? !!streamId : recipient.trim().length > 1);
  const stageLabel = stage === 'idle' ? '' : t(`liveHype.gift.stage.${stage}`);

  return (
        <div data-vaul-no-drag data-drawer-pull className="space-y-4 min-h-0 overflow-y-auto overscroll-contain">
          {isLoading ? (
            <PageTilesLoading tiles={3} className="grid gap-2" tile="h-11 rounded-xl" />
          ) : isError && !plans.length ? (
            <LoadFailed onRetry={refetch} />
          ) : !buyable.length ? (
            <p className="text-sm text-zinc-400">{t('liveHype.gift.noPlans', { name: creatorName || t('liveOverlay.someone') })}</p>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm text-zinc-400">{t('liveHype.gift.plan')}</p>
                <div className="grid gap-2">
                  {buyable.map((p) => {
                    const id = String(p.id || p._id);
                    const selected = plan && String(plan.id || plan._id) === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={!!selected}
                        data-gift-pick
                        onClick={() => setPlanId(id)}
                        className={cn(
                          'flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-sm',
                          selected ? 'bg-white text-zinc-900' : 'text-zinc-300 hover:bg-white/10',
                        )}
                      >
                        <span className="truncate font-medium">{p.name}</span>
                        <span className="shrink-0 tabular-nums">${usdPrice(p).toFixed(2)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1">
                {(['random', 'user'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={mode === m}
                    disabled={m === 'random' && !streamId}
                    onClick={() => setMode(m)}
                    className={cn(
                      'rounded-lg px-2 py-2 text-xs font-medium disabled:opacity-40',
                      mode === m ? 'bg-white text-zinc-900' : 'text-zinc-300 hover:text-white',
                    )}
                  >
                    {t(`liveHype.gift.mode.${m}`)}
                  </button>
                ))}
              </div>

              {mode === 'random' ? (
                <div className="space-y-2">
                  <p className="text-sm text-zinc-400">{t('liveHype.gift.howMany')}</p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {COUNTS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={count === c}
                        data-gift-pick
                        onClick={() => setCount(c)}
                        className={cn(
                          'rounded-lg border py-2 text-sm font-semibold tabular-nums',
                          count === c ? 'border-white bg-white text-zinc-900' : 'border-white/10 bg-white/5 text-zinc-300',
                        )}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-500">{t('liveHype.gift.randomHint')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label htmlFor="gift-sub-recipient" className="text-sm text-zinc-400">
                    {t('liveHype.gift.who')}
                  </label>
                  <Input
                    id="gift-sub-recipient"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value.slice(0, 64))}
                    placeholder={t('liveHype.gift.whoPlaceholder')}
                    autoComplete="off"
                    className="bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500"
                  />
                </div>
              )}

              {tokenPay.on && (
                <div className="border-t border-white/10 pt-4 first:border-t-0 first:pt-0 text-sm space-y-2" data-gift-tokens>
                  <div className="flex justify-between text-zinc-400">
                    <span>{t('subscriptions.youPayNow')}</span>
                    <TokenAmount value={cost} className="font-medium text-white" />
                  </div>
                  {tokenPay.balance !== null && (
                    <div className="flex justify-between text-zinc-400">
                      <span>{t('ppvTopUp.yourBalance')}</span>
                      <TokenAmount value={tokenPay.balance} className="text-white" />
                    </div>
                  )}
                </div>
              )}

              <Button
                onClick={() => (tokenPay.short ? buyTokens() : gift.mutate())}
                disabled={tokenPay.unavailable || (tokenPay.short ? busy : !canSend)}
                className="w-full bg-white hover:bg-zinc-200 text-black py-5 font-semibold rounded-xl"
              >
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : !tokenPay.short && <Gift className="w-4 h-4 mr-2" />}
                {busy ? stageLabel : tokenPay.short ? t('badgeShowcase.buyTokens') : t('liveHype.gift.send', { count: n, price: (unit * n).toFixed(2) })}
              </Button>
              {!tokenPay.on ? (
                <p className="text-[11px] text-zinc-500">{t('liveHype.gift.payHint')}</p>
              ) : tokenPay.short ? (
                <p className="text-xs text-zinc-400">{t('appTokens.errorInsufficient')}</p>
              ) : (
                <Button variant="ghost" className="w-full rounded-xl text-zinc-300 hover:text-white hover:bg-white/10" disabled={busy} onClick={buyTokens}>
                  {t('agents.fee.otherCurrencies')}
                </Button>
              )}
            </>
          )}
          {inFlow ? null : (
            <Button variant="glass" quiet className="w-full py-5 rounded-xl" disabled={busy} onClick={onClose}>
              {t('liveHype.gift.cancel')}
            </Button>
          )}
        </div>
  );
}
