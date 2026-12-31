import { useTranslation as _useCopy } from 'react-i18next';
import { useCallback, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getPlans,
  getMySubscriptions,
  createPlan,
  updatePlan,
  buyPlan,
  payPlanWithTokens,
  confirmPlanPublished,
  confirmSubscriptionPurchase,
  rememberPendingSubscriptionPayment,
  clearPendingSubscriptionPayment,
  isSubscribedToCreator,
  planPrice,
  primaryPlanChain,
  type SubscriptionPlan,
} from '@/lib/api/dehub';
import { normaliseDuration } from '@/lib/contracts/subscription-plan';
import { BASE_CHAIN_ID } from '@/lib/contracts/dhb-token';
import type { ChainId } from '@/components/app/ChainSelector';
import { useAuth } from '@/contexts/AuthContext';
import { APP_TOKENS_QUERY_KEY } from '@/hooks/use-app-tokens';
import { toast } from 'sonner';
import { toastTxError } from '@/lib/tx-error-toast';
import { fundTipFromSource } from '@/lib/tip-funding-run';
import type { TipFundingSource } from '@/lib/tip-funding';
import i18n, { type TFunction } from 'i18next';
import { translateCopy as _translateCopy } from '@/i18n/copy';

/** Funding already showed its own error; the buy stops without a second toast. */
const FUNDING_ABORTED = 'FUNDING_ABORTED';

/**
 * A purchase is a reserved row, then its payment. Neither half is a
 * subscription on its own, so `useBuyPlan` runs the whole sequence and reports
 * which leg it is on: the middle one can sit there for a while.
 */
export type ChainStage = 'idle' | 'preparing' | 'funding' | 'wallet' | 'confirming' | 'recording' | 'done';

export const STAGE_LABELS: Record<ChainStage, string> = {
  idle: '',
  get preparing() { return _translateCopy("copy.5d1fa38bcf0d", { defaultValue: "Preparing…" }); },
  get funding() { return _translateCopy("copy.0a9bbb5d3dc2", { defaultValue: "Funding with your wallet…" }); },
  get wallet() { return _translateCopy("copy.d978a5522ce4", { defaultValue: "Confirming" }); },
  get confirming() { return _translateCopy("copy.69114f6ee542", { defaultValue: "Waiting for the transaction…" }); },
  get recording() { return _translateCopy("copy.4bc99680df20", { defaultValue: "Finishing up…" }); },
  get done() { return _translateCopy("copy.11a6767d5674", { defaultValue: "Done" }); },
};

/**
 * Hook for managing creator plans
 */
export function useCreatorPlans(creatorAddress?: string, enabled: boolean = true) {
  const { walletAddress } = useAuth();

  // Check if viewing own plans
  const isOwnPlans = creatorAddress?.toLowerCase() === walletAddress?.toLowerCase();

  // Always use the wallet address for fetching plans consistently
  const resolvedAddress = (isOwnPlans ? walletAddress : creatorAddress)?.toLowerCase();

  const plansQuery = useQuery({
    queryKey: ['plans', resolvedAddress || 'self'],
    // No address means "every plan on the platform" to this endpoint, not
    // "mine" — it carries no auth guard. Ask for nothing instead.
    queryFn: () => (resolvedAddress ? getPlans(resolvedAddress) : Promise.resolve([])),
    enabled: enabled && !!resolvedAddress,
    // Plans change only via this user's own mutations (which invalidate) —
    // 5s staleTime made every consumer remount refetch.
    staleTime: 5 * 60_000,
  });

  return {
    plans: plansQuery.data || [],
    isLoading: plansQuery.isLoading,
    isError: plansQuery.isError,
    /** Nothing to show yet, and the last try failed. */
    failed: plansQuery.isLoadingError,
    error: plansQuery.error,
    refetch: plansQuery.refetch,
    hasPlans: (plansQuery.data?.length || 0) > 0,
    isOwnPlans,
  };
}

/**
 * Hook for managing user's subscriptions (what they're subscribed to)
 */
export function useMySubscriptions() {
  const { isAuthenticated } = useAuth();

  const subscriptionsQuery = useQuery({
    queryKey: ['subscriptions', 'me'],
    queryFn: getMySubscriptions,
    enabled: isAuthenticated,
    staleTime: 30000,
  });

  return {
    subscriptions: subscriptionsQuery.data || [],
    isLoading: subscriptionsQuery.isLoading,
    isError: subscriptionsQuery.isError,
    isLoadingError: subscriptionsQuery.isLoadingError,
    error: subscriptionsQuery.error,
    refetch: subscriptionsQuery.refetch,
  };
}

/**
 * Hook to check if subscribed to a specific creator
 */
export function useIsSubscribed(creatorAddress?: string, enabled: boolean = true, planIds?: string[]) {
  const { isAuthenticated } = useAuth();

  const query = useQuery({
    queryKey: ['subscription-check', creatorAddress?.toLowerCase(), ...(planIds?.length ? [planIds.join(',')] : [])],
    queryFn: () => isSubscribedToCreator(creatorAddress!, planIds),
    enabled: enabled && isAuthenticated && !!creatorAddress,
    staleTime: 30000,
  });

  return {
    isSubscribed: query.data ?? false,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

/** What to say when a payment from the token balance is refused, or null for the usual error. */
export function tokenPayError(error: unknown): string | null {
  const code = (error as { errorCode?: string } | null)?.errorCode;
  if (code === 'INSUFFICIENT') return i18n.t('appTokens.errorInsufficient');
  if (code === 'RATE_LIMIT') return i18n.t('appTokens.errorRateLimit');
  if (code === 'PRICE_CHANGED') return i18n.t('subscriptions.priceChanged');
  return null;
}

/** Shared cache busting after anything that changes plans or subscriptions. */
function useSubscriptionInvalidation() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['plans'] });
    queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
    queryClient.invalidateQueries({ queryKey: ['subscription-check'] });
    queryClient.invalidateQueries({ queryKey: ['subscription-earnings'] });
    // The posts this plan opens were loaded blurred or cut short. Read them
    // again, or the new subscriber keeps looking at the locked copy.
    queryClient.invalidateQueries({ queryKey: ['single-post'] });
    queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
    queryClient.invalidateQueries({ queryKey: ['dehub-feed'] });
    queryClient.refetchQueries({ queryKey: ['plans', walletAddress?.toLowerCase() || 'self'] });
  }, [queryClient, walletAddress]);
}

/** Put a draft on sale. Subscribers pay in Tokens, so there is nothing to sign. */
export function usePublishPlan() {
  const { t: _copy } = _useCopy();
  const invalidate = useSubscriptionInvalidation();

  return useMutation({
    mutationFn: async (plan: SubscriptionPlan) => {
      const planId = plan.id || plan._id;
      if (!planId) throw new Error(_translateCopy("copy.6eb84baaeabc", { defaultValue: "Plan is missing an id" }));
      await confirmPlanPublished(String(planId), primaryPlanChain(plan)?.chainId ?? BASE_CHAIN_ID);
    },
    onSuccess: () => {
      invalidate();
      toast.success(_copy("copy.5d6661a4d994", { defaultValue: "Plan is live. People can subscribe now" }));
    },
    onError: (error: Error) => {
      toastTxError(error, _copy("copy.65d1dd3386b4", { defaultValue: "Could not publish plan" }), { context: 'publish plan' });
    },
  });
}

/** Create a plan and put it on sale. */
export function useCreatePlan() {
  const { t: _copy } = _useCopy();
  const invalidate = useSubscriptionInvalidation();

  return useMutation({
    mutationFn: async (planData: {
      name: string;
      description?: string;
      duration: number;
      tier: number;
      benefits?: string[];
      chains: { chainId: number; token: string; price: number; currency?: string; decimals?: number }[];
    }) => {
      if (normaliseDuration(planData.duration) === null) {
        throw new Error(_translateCopy("copy.906f81627a6a", { defaultValue: "Plan duration must be between 0 and 12 months (0 = lifetime)" }));
      }
      const plan = await createPlan(planData);
      const planId = plan?.id || plan?._id;
      if (!planId) {
        throw new Error(_translateCopy("copy.801658c8e591", { defaultValue: "The plan was not created. Try again" }));
      }
      // The plan is saved by now. If this half fails it waits as a draft with
      // its own Publish button, and creating it again would be refused.
      const published = await confirmPlanPublished(String(planId), planData.chains[0].chainId).then(() => true, () => false);
      return { published };
    },
    onSuccess: ({ published }) => {
      invalidate();
      if (published) toast.success(_copy("copy.12ccad25eaea", { defaultValue: "Plan created and published" }));
      else toast.message(i18n.t('subscriptions.draftNoticeOwner'));
    },
    onError: (error: Error) => {
      toastTxError(error, _copy("copy.7c7f65c3e17f", { defaultValue: "Could not create plan" }), { context: 'create plan' });
    },
  });
}

/**
 * Hook for updating an existing plan
 */
export function useUpdatePlan() {
  const invalidate = useSubscriptionInvalidation();

  return useMutation({
    mutationFn: ({
      planId,
      data,
    }: {
      planId: string;
      data: Partial<{
        isPinned: boolean;
        name: string;
        description: string;
        price: number;
        duration: number;
        benefits: string[];
        chains: { chainId: number; token: string; price: number; currency?: string; decimals?: number }[];
      }>;
    }) => updatePlan(planId, data).then((plan) => {
      if (data.isPinned !== undefined && plan?.isPinned !== data.isPinned) {
        throw new Error(_translateCopy("copy.d3f74b46d00a", { defaultValue: "Plan pin was not saved" }));
      }
      return plan;
    }),
    onSuccess: () => {
      invalidate();
      toast.success(_translateCopy("copy.670b64743d66", { defaultValue: "Plan updated" }));
    },
    onError: (error: Error) => {
      toast.error(error.message || _translateCopy("copy.eabb5c136be4", { defaultValue: "Couldn't update plan" }));
    },
  });
}

/**
 * Subscribe: reserve the row, then pay it from the token balance (`withTokens`),
 * or pay on chain and have the server verify it.
 */
export function useBuyPlan() {
  const invalidate = useSubscriptionInvalidation();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<ChainStage>('idle');

  const mutation = useMutation({
    mutationFn: async ({ plan, chainId, withTokens, fundFrom, autoRenew }: {
      plan: SubscriptionPlan;
      chainId?: ChainId;
      /** Pay from the in-app token balance. */
      withTokens?: boolean;
      autoRenew?: boolean;
      /** Another token to turn into the plan's DHB first (Base plans only). */
      fundFrom?: { source: TipFundingSource; walletAddress: string; t: TFunction } | null;
    }) => {
      const planId = plan.id || plan._id;
      if (!planId) throw new Error(_translateCopy("copy.6eb84baaeabc", { defaultValue: "Plan is missing an id" }));

      setStage('preparing');
      const intent = await buyPlan(String(planId), chainId, withTokens);
      if (!intent?.id) {
        throw new Error(_translateCopy("copy.c0a8bba560b1", { defaultValue: "Could not start the subscription. Try again" }));
      }

      if (withTokens) {
        const currency = (primaryPlanChain(plan)?.currency || plan.currency || 'DHB').toUpperCase();
        if (intent.settlementMode !== 'app_tokens' || intent.chainId !== chainId ||
            intent.price !== Number(planPrice(plan)) || intent.currency?.toUpperCase() !== currency ||
            intent.duration !== normaliseDuration(plan.duration) || String(intent.planId) !== String(planId)) {
          throw new Error(i18n.t('subscriptions.priceChanged'));
        }
        setStage('recording');
        const result = await payPlanWithTokens(String(intent.id), autoRenew);
        if (!result?.active) throw new Error(i18n.t('subscriptions.priceChanged'));
        setStage('done');
        return intent;
      }

      const targetChain = (intent.chainId || chainId || BASE_CHAIN_ID) as ChainId;
      if (
        intent.settlementMode !== 'dhb_custody' ||
        !intent.dhbToken ||
        !intent.treasuryAddress ||
        !intent.dhbAmount
      ) {
        throw new Error(i18n.t('subscriptions.tokenCheckoutNotReady'));
      }

      // Paying with another token: Riftn Pay (or Uniswap as the fallback)
      // turns it into exactly this plan's DHB on Base before the transfer.
      if (fundFrom && targetChain === BASE_CHAIN_ID) {
        setStage('funding');
        const ready = await fundTipFromSource(fundFrom.source, Number(intent.dhbAmount), fundFrom.walletAddress, fundFrom.t, 'subscribe-fund');
        if (!ready) throw new Error(FUNDING_ABORTED);
      }

      // DHB stays in Riftn custody. Nothing is sold or swapped at checkout;
      // the backend verifies this exact transfer before activating access and
      // credits the creator the frozen USDT value of the plan.
      setStage('wallet');
      const { sendERC20Token } = await import('@/lib/wallet/send');
      const tx = await sendERC20Token(
        intent.dhbToken,
        intent.treasuryAddress,
        String(intent.dhbAmount),
        18,
        targetChain,
      );

      setStage('confirming');
      await tx.wait();

      setStage('recording');
      rememberPendingSubscriptionPayment({
        subId: String(intent.id),
        hash: tx.hash,
        chainId: targetChain,
      });
      await confirmSubscriptionPurchase(String(intent.id), tx.hash, targetChain);
      clearPendingSubscriptionPayment(String(intent.id));
      setStage('done');
      return intent;
    },
    onSuccess: () => {
      invalidate();
      toast.success(i18n.t('subscriptions.subscribedToast'));
    },
    onError: (error: Error) => {
      setStage('idle');
      invalidate();
      if (error.message === FUNDING_ABORTED) return;
      const refused = tokenPayError(error);
      if (refused) {
        toast.error(refused);
        return;
      }
      toastTxError(error, _translateCopy("copy.f235711b36c4", { defaultValue: "Could not subscribe" }), { context: 'subscribe' });
    },
    onSettled: () => {
      setStage('idle');
      queryClient.invalidateQueries({ queryKey: [APP_TOKENS_QUERY_KEY] });
    },
  });

  return { ...mutation, stage, stageLabel: STAGE_LABELS[stage] };
}
