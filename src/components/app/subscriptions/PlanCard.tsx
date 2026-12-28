import { translateCopy as _translateCopy } from '@/i18n/copy';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Clock, Loader2, Star, Pin } from "lucide-react";
import Check from "@/components/ui/cut-icons/check";
import Users from "@/components/ui/cut-icons/communities";
import Upload from "@/components/ui/cut-icons/upload";
import Info from "@/components/ui/cut-icons/information";

import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { type SubscriptionPlan, planPrice, primaryPlanChain, isPlanPublished } from '@/lib/api/dehub';
import { useBuyPlan, usePublishPlan, useUpdatePlan } from '@/hooks/use-subscriptions';
import { formatDuration, normaliseDuration } from '@/lib/contracts/subscription-plan';
import { BASE_CHAIN_ID } from '@/lib/contracts/dhb-token';
import type { ChainId } from '@/components/app/ChainSelector';
import { DHB_PRELISTING_USD, dhbForUsd, formatDhbPayment } from '@/lib/subscription-pricing';
import { TokenAmount } from './TokenAmount';
import { useAuth } from '@/contexts/AuthContext';
import type { TipFundingSource } from '@/lib/tip-funding';
import { useTokenCheckout } from '@/hooks/use-token-checkout';
import { useCreateSubscriberGroup, useSubscriberGroups } from '@/hooks/use-subscriber-groups';
import { subscriberPlanKey } from '@/lib/subscriber-groups';

// Reads wallet balances (wallet stack), so it loads with the open dialog.
const TipPayWith = lazy(() => import('@/components/app/tips/TipPayWith'));

/**
 * One subscription plan, wherever plans are shown — the profile's Subs tab and
 * the sheet a subscriber-gated post opens.
 *
 * Monochrome on purpose. This card used to carry a yellow-to-orange gradient
 * Subscribe button, a yellow star, a green "Subscribed" pill and amber and red
 * notices: four accent hues on a surface the rest of the app renders in black,
 * white and zinc (the design system block at the top of index.css). Every state
 * below is told apart by its copy and its icon instead.
 */

interface PlanCardProps {
  plan: SubscriptionPlan;
  isOwner?: boolean;
  isSubscribed?: boolean;
  onEdit?: () => void;
  /** Told when the confirm dialog opens or closes, so a sheet holding this card can step aside. */
  onConfirmOpenChange?: (open: boolean) => void;
}

function formatAmount(value: number | undefined, maximumFractionDigits = 4): string {
  if (value === undefined || value === null || Number.isNaN(value)) return _translateCopy("copy.ca1844969742", { defaultValue: "Unavailable" });
  return value.toLocaleString(undefined, { maximumFractionDigits });
}

/** Shared shape for the two "you cannot buy this" notices. */
function PlanNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 mb-4 rounded-xl bg-white/[0.06] border border-white/10 p-3">
      <Info className="w-4 h-4 text-white/50 shrink-0 mt-0.5" />
      <p className="text-xs text-white/70">{children}</p>
    </div>
  );
}

export function PlanCard({ plan, isOwner, isSubscribed, onEdit, onConfirmOpenChange }: PlanCardProps) {
  const { t } = useTranslation();
  const buyPlanMutation = useBuyPlan();
  const { walletAddress } = useAuth();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [payWith, setPayWith] = useState<TipFundingSource | null>(null);
  const publishMutation = usePublishPlan();
  const pinMutation = useUpdatePlan();
  const navigate = useNavigate();
  // One group chat per plan: subscribers are added while subscribed and taken
  // out when it ends (lib/subscriber-groups.ts).
  const planKey = subscriberPlanKey(plan);
  const creatorAddress = plan.address || plan.creatorAddress || (isOwner ? walletAddress : null);
  const { data: groupsByPlan } = useSubscriberGroups(planKey ? creatorAddress : null);
  const group = planKey ? groupsByPlan?.[planKey] : undefined;
  const makeGroup = useCreateSubscriberGroup(walletAddress);
  const openGroup = (slug: string) => navigate(`/app/communities/${slug}?tab=chat`);
  const handleMakeGroup = async () => {
    try {
      const made = await makeGroup.mutateAsync({
        plan,
        description: t('subscriptions.groupChatDescription', { plan: plan.name }),
      });
      toast.success(t('subscriptions.groupChatMade'));
      openGroup(made.slug);
    } catch {
      toast.error(t('subscriptions.groupChatFailed'));
    }
  };

  const price = planPrice(plan);
  const chainEntry = primaryPlanChain(plan);
  const chainId = (chainEntry?.chainId || BASE_CHAIN_ID) as ChainId;
  const currency = (chainEntry?.currency || plan.currency || 'DHB').toUpperCase();
  const isUsdPriced = currency === 'USDT' || currency === 'USDC' || currency === 'USD';
  const numericPrice = Number(price || 0);
  const dhbUsd = DHB_PRELISTING_USD;
  const dhbEstimate = isUsdPriced ? dhbForUsd(numericPrice, dhbUsd) : numericPrice;
  const formattedPrice = isUsdPriced
    ? `${formatAmount(price, 2)} USD`
    : t('subscriptions.tokenAmount', { amount: formatAmount(price) });
  const published = isPlanPublished(plan);
  // 999 is what lifetime plans were stored as before the contract's 0–12 range
  // was respected. Buying one reverts, so it is surfaced rather than hidden.
  const isBuyable = normaliseDuration(plan.duration) !== null;

  const total = isUsdPriced ? numericPrice : numericPrice * DHB_PRELISTING_USD;
  const totalDhbEstimate = dhbEstimate;
  const tokenPay = useTokenCheckout(dhbEstimate, confirmOpen);
  const [confirmedMethod, setConfirmedMethod] = useState<boolean | null>(null);
  const [autoRenew, setAutoRenew] = useState(true);
  const term = normaliseDuration(plan.duration) ?? 0;
  const checkoutBlocked = tokenPay.unavailable || confirmedMethod !== tokenPay.on;
  const dollars = total.toLocaleString(undefined, { style: 'currency', currency: 'USD' });

  const handleSubscribe = async () => {
    if (checkoutBlocked) return;
    await buyPlanMutation.mutateAsync({
      plan,
      chainId,
      withTokens: tokenPay.on,
      autoRenew: tokenPay.on && term > 0 && autoRenew,
      fundFrom: !tokenPay.on && payWith && walletAddress && chainId === BASE_CHAIN_ID ? { source: payWith, walletAddress, t } : null,
    });
  };

  // The tokens page takes cards, bank and crypto.
  const buyTokens = () => {
    setConfirmOpen(false);
    onConfirmOpenChange?.(false);
    navigate('/app/buy');
  };

  const busy = buyPlanMutation.isPending;
  const subscriberCount = plan.subscriberCount;

  return (
    <div className="relative rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-5 hover:border-white/20 transition-all">
      {/* Plan header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Star className="w-4 h-4 text-white" />
            {plan.name}
          </h3>
          {plan.description && (
            <p className="text-sm text-zinc-400 mt-1">{plan.description}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {/* A creator's own drafts read as unfinished at a glance, so scanning
              the tab shows which plans still need a step to become real. */}
          {isOwner && !published && (
            <span className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-white/60 text-xs font-medium">
              {t('subscriptions.draft')}
            </span>
          )}
          {isSubscribed && (
            <span className="px-2 py-1 rounded-lg bg-white/10 border border-white/15 text-white text-xs font-medium">
              {t('subscriptions.subscribed')}
            </span>
          )}
        </div>
      </div>

      {/* Price & Duration */}
      <div className="mb-4">
        <div className="flex items-baseline gap-2">
          <TokenAmount value={dhbEstimate} className="text-2xl font-bold text-white [&>img]:w-5 [&>img]:h-5" />
          <span className="text-zinc-500">/</span>
          <div className="flex items-center gap-1 text-zinc-400">
            <Clock className="w-3.5 h-3.5" />
            <span className="text-sm">{formatDuration(plan.duration, t)}</span>
          </div>
        </div>
        <p className="mt-1 text-xs text-zinc-400">≈ {dollars}</p>
      </div>

      {/* Benefits */}
      {plan.benefits && plan.benefits.length > 0 && (
        <ul className="space-y-2 mb-4">
          {plan.benefits.map((benefit, idx) => (
            <li key={idx} className="flex items-start gap-2 text-sm text-zinc-300">
              <Check className="w-4 h-4 text-white/40 shrink-0 mt-0.5" />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Subscribers are let into the plan's group chat, so it reads as a perk. */}
      {group && !isOwner && (
        <div className="flex items-start gap-2 mb-4 text-sm text-zinc-300" data-subscriber-group-perk>
          <Users className="w-4 h-4 text-white/40 shrink-0 mt-0.5" />
          <span>{t('subscriptions.groupChatBenefit')}</span>
        </div>
      )}

      {/* Subscriber count */}
      {typeof subscriberCount === 'number' && (
        <div className="flex items-center gap-1.5 text-xs text-zinc-500 mb-4">
          <Users className="w-3.5 h-3.5" />
          <span>
            {t('subscriptions.subscriberCount', { count: subscriberCount })}
          </span>
        </div>
      )}

      {/* Not yet on chain — nobody can buy this, so say so rather than showing
          a Subscribe button that reverts in the buyer's wallet. */}
      {!published && isBuyable && (
        <PlanNotice>
          {isOwner
            ? t('subscriptions.draftNoticeOwner')
            : t('subscriptions.draftNoticeViewer')}
        </PlanNotice>
      )}

      {!isBuyable && (
        <PlanNotice>
          {isOwner
            ? t('subscriptions.unbuyableNoticeOwner')
            : t('subscriptions.unbuyableNoticeViewer')}
        </PlanNotice>
      )}

      {/* Actions */}
      {isOwner && planKey && (
        <Button
          variant="outline"
          className="w-full mb-2 rounded-xl border-white/20 text-white hover:bg-white/10 gap-2"
          disabled={makeGroup.isPending}
          onClick={() => (group ? openGroup(group.slug) : handleMakeGroup())}
          data-subscriber-group-button={group ? 'open' : 'make'}
        >
          {makeGroup.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
          {group ? t('subscriptions.openGroupChat') : t('subscriptions.makeGroupChat')}
        </Button>
      )}
      {isOwner && (
        <Button
          variant="outline"
          className="w-full mb-2 rounded-xl border-white/20 text-white hover:bg-white/10 gap-2"
          disabled={pinMutation.isPending || (!plan.isPinned && (!published || !isBuyable))}
          onClick={() => pinMutation.mutate({ planId: String(plan.id || plan._id), data: { isPinned: !plan.isPinned } })}
        >
          {pinMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pin className="w-4 h-4" />}
          {plan.isPinned ? t('postOptions.unpinPost') : t('postOptions.pinPost')}
        </Button>
      )}
      {isOwner ? (
        <div className="flex gap-2">
          {/* A plan the chain will never accept has one useful action, and it is
              not "Edit" — the duration is the thing that has to change, so the
              button says what the creator actually has to do. */}
          <Button
            onClick={onEdit}
            variant={isBuyable ? 'outline' : 'default'}
            className={
              isBuyable
                ? 'flex-1 rounded-xl border-white/20 text-white hover:bg-white/10'
                : 'flex-1 rounded-xl bg-white/10 border border-white/20 hover:bg-white/20 text-white font-semibold'
            }
          >
            {t(isBuyable ? 'subscriptions.editPlan' : 'subscriptions.startAgain')}
          </Button>
          {!published && isBuyable && (
            <Button
              onClick={() => publishMutation.mutate({ plan, chainId })}
              disabled={publishMutation.isPending}
              className="flex-1 rounded-xl bg-white/10 border border-white/20 hover:bg-white/20 text-white gap-1.5"
            >
              {publishMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {publishMutation.stageLabel}
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  {t('subscriptions.publish')}
                </>
              )}
            </Button>
          )}
        </div>
      ) : isSubscribed ? (
        <div className="flex flex-col gap-2">
          <Button
            disabled
            className="w-full rounded-xl bg-white/10 text-zinc-400 cursor-not-allowed"
          >
            <Check className="w-4 h-4 mr-2" />
            {t('subscriptions.subscribed')}
          </Button>
          {group && (
            <Button
              variant="outline"
              className="w-full rounded-xl border-white/20 text-white hover:bg-white/10 gap-2"
              onClick={() => openGroup(group.slug)}
              data-subscriber-group-button="open"
            >
              <Users className="w-4 h-4" />
              {t('subscriptions.openGroupChat')}
            </Button>
          )}
        </div>
      ) : (
        <AlertDialog
          open={confirmOpen}
          onOpenChange={(open) => {
            setConfirmedMethod(open ? tokenPay.on : null);
            setConfirmOpen(open);
            onConfirmOpenChange?.(open);
          }}
        >
          <AlertDialogTrigger asChild>
            <Button
              disabled={busy || !published || !isBuyable || tokenPay.unavailable}
              className="w-full rounded-xl bg-white/10 border border-white/20 hover:bg-white/20 text-white font-semibold disabled:opacity-40"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {buyPlanMutation.stageLabel || t('subscriptions.subscribing')}
                </>
              ) : (
                <>
                  <Star className="w-4 h-4 mr-2" />
                  {t('subscriptions.subscribe')}
                </>
              )}
            </Button>
          </AlertDialogTrigger>
          {/* z-[110]: the gate sheet that holds this card sits at z-[100], and the
              dialog has to land in front of it, not behind. */}
          <AlertDialogContent className="z-[110] bg-black/60 backdrop-blur-[24px] border border-white/10 shadow-2xl">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-white">{t('subscriptions.confirmSubscription')}</AlertDialogTitle>
              <AlertDialogDescription className="text-zinc-400">
                {t('subscriptions.confirmSubscribeTo', {
                  plan: plan.name,
                  price: tokenPay.on ? dollars : isUsdPriced ? `${formattedPrice} (${formatDhbPayment(dhbEstimate)})` : formattedPrice,
                  duration: formatDuration(plan.duration, t),
                })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {tokenPay.on ? (
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-sm space-y-2" data-subscribe-tokens>
                <div className="flex justify-between text-zinc-400">
                  <span>{t('subscriptions.youPayNow')}</span>
                  <TokenAmount value={totalDhbEstimate} className="font-medium text-white" />
                </div>
                {tokenPay.balance !== null && (
                  <div className="flex justify-between text-zinc-400">
                    <span>{t('ppvTopUp.yourBalance')}</span>
                    <TokenAmount value={tokenPay.balance} className="text-white" />
                  </div>
                )}
                {term > 0 && (
                  <label className="flex items-start gap-2 text-sm text-white">
                    <input type="checkbox" className="mt-1" checked={autoRenew} disabled={busy}
                      onChange={(event) => setAutoRenew(event.target.checked)} />
                    <span>{t('subscriptions.renewEvery', { amount: Number(dhbEstimate).toLocaleString(undefined, { maximumFractionDigits: 3 }), days: term === 12 ? 365 : term * 30 })}
                      <span className="block text-xs text-zinc-400">{t('subscriptions.renewHelp')}</span>
                    </span>
                  </label>
                )}
                <p className="pt-2 border-t border-white/10 text-xs leading-relaxed text-zinc-400">
                  {tokenPay.short ? t('appTokens.errorInsufficient') : t('subscriptions.creatorPaidTokensNote')}
                </p>
              </div>
            ) : (
            <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-sm">
              <div className="flex justify-between text-zinc-400">
                <span>{t('subscriptions.planPrice')}</span>
                <span className="text-white">{formattedPrice}</span>
              </div>
              {isUsdPriced && (
                <div className="flex justify-between gap-4 text-zinc-400 mt-1.5">
                  <span>{t('subscriptions.preListingTokenAmount')}</span>
                  <span className="text-white text-right">{formatDhbPayment(dhbEstimate)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-400 mt-1.5 pt-1.5 border-t border-white/10">
                <span>{t('subscriptions.youPayNow')}</span>
                <span className="text-white font-medium text-right">
                  {total ? formatDhbPayment(totalDhbEstimate) : t('subscriptions.calculating')}
                  {totalDhbEstimate !== null && (
                    <span className="block text-xs font-normal text-zinc-400">
                      {t('subscriptions.paidToCreatorWallet')}
                    </span>
                  )}
                </span>
              </div>
              {isUsdPriced && (
                <p className="mt-2 pt-2 border-t border-white/10 text-[11px] leading-relaxed text-zinc-500">
                  {t('subscriptions.creatorPaidDirectNote')}
                </p>
              )}
            </div>
            )}
            {tokenPay.on && !tokenPay.short && (
              <Button variant="ghost" className="w-full rounded-xl text-zinc-300 hover:text-white hover:bg-white/10" onClick={buyTokens}>
                {t('agents.fee.otherCurrencies')}
              </Button>
            )}
            {!tokenPay.on && confirmOpen && walletAddress && chainId === BASE_CHAIN_ID && totalDhbEstimate ? (
              <Suspense fallback={null}>
                <TipPayWith amountDhb={totalDhbEstimate} value={payWith} onChange={setPayWith} />
              </Suspense>
            ) : null}
            <AlertDialogFooter>
              <AlertDialogCancel className="bg-zinc-800 border-zinc-700 text-white hover:bg-zinc-700">
                {t('subscriptions.cancel')}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={tokenPay.short ? buyTokens : handleSubscribe}
                disabled={busy || checkoutBlocked}
                className="bg-white/10 border border-white/20 hover:bg-white/20 text-white font-semibold"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  !tokenPay.short && <Star className="w-4 h-4 mr-2" />
                )}
                {tokenPay.short ? t('badgeShowcase.buyTokens') : t('subscriptions.confirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
