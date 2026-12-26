import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Governance Hook
 * ===============
 * Data fetching and mutations for the governance proposal board. Reads come
 * straight from Supabase; writes do not.
 *
 * Votes and proposals used to be written directly to PostgREST, with the
 * vote's badge weight computed here and sent up as a number. The table's RLS
 * authenticated those writes against the caller's own `x-wallet-address`
 * header, so both the voter and the weight were whatever the request said they
 * were. Both now go through edge functions that resolve the wallet from a
 * verified Riftn token and derive the weight server-side from the badge
 * balance the API holds. What `getVoteWeight` returns here is a preview of
 * that answer, for the panel that tells someone what their vote is worth.
 */

import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import i18n from 'i18next';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { getBadgeName, BADGE_LEVELS, type BadgeContext } from '@/lib/staking-badges';
import { useSelfBadge, preferLiveBalance } from '@/hooks/use-self-badge-balance';
import { useBadgeScale } from '@/hooks/use-badge-scale';
import { dehubAuthHeaders } from '@/lib/ai-invoke';
import { escapeFilterValue } from '@/lib/postgrest-filter';
import { toastTxError } from '@/lib/tx-error-toast';
import { toastTokensShort } from '@/lib/riftn-pay';

export type GovernanceSort = 'most_voted' | 'newest';
export type GovernanceStatus = 'open' | 'completed' | 'passed' | 'rejected';

export interface GovernanceProposal {
  id: string;
  title: string;
  description: string;
  status: GovernanceStatus;
  author_wallet_address: string;
  author_username: string | null;
  author_avatar: string | null;
  vote_count: number;
  like_count: number;
  dislike_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
  /** When voting closes. Null on the rows that predate the seven-day window. */
  voting_ends_at: string | null;
  /** Optional attachment, stored in the public feature-media bucket. */
  media_url?: string | null;
  media_type?: 'image' | 'video' | null;
  /** Public short number, /app/governance/<n>. Absent until the migration lands. */
  proposal_number?: number | null;
  /**
   * The answers of a multiple choice proposal (2 to 6). Null or absent on a
   * yes/no proposal, which is every proposal made before multiple choice.
   */
  options?: string[] | null;
  /** Weighted result per answer, same order as `options`. Kept by a trigger. */
  option_tallies?: { weight: number; voters: number }[] | null;
}

/** The viewer's vote on one proposal: the side, and on multiple choice the answer. */
export interface GovernanceUserVote {
  type: number;
  weight: number;
  /** The answer index on a multiple choice proposal. */
  option?: number | null;
}

/** A proposal attachment, uploaded as soon as it is picked so a draft keeps it. */
export interface ProposalMedia {
  url: string;
  type: 'image' | 'video';
}

export const MAX_PROPOSAL_MEDIA_BYTES = 50 * 1024 * 1024;

/**
 * Upload a proposal attachment to the author's own folder in `feature-media`.
 * The edge function only accepts URLs inside that folder.
 */
export async function uploadProposalMedia(file: File, walletAddress: string): Promise<ProposalMedia> {
  const type: ProposalMedia['type'] | null = file.type.startsWith('image/')
    ? 'image'
    : file.type.startsWith('video/')
      ? 'video'
      : null;
  if (!type) throw new Error(i18n.t('governance.mediaTypeInvalid'));
  if (file.size > MAX_PROPOSAL_MEDIA_BYTES) throw new Error(i18n.t('governance.mediaTooLarge'));
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || (type === 'image' ? 'jpg' : 'mp4');
  const path = `${walletAddress.toLowerCase()}/governance-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from('feature-media')
    .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' });
  if (error) throw new Error(i18n.t('governance.uploadFailedDetail', { message: error.message }));
  const { data } = supabase.storage.from('feature-media').getPublicUrl(path);
  return { url: data.publicUrl, type };
}

/**
 * Badge tier → vote weight mapping.
 * Crab (10k) = 1, up to Megalodon (50M) = 13.
 */
const BADGE_VOTE_WEIGHT: Record<string, number> = {
  "Crab": 1,
  "Ghost Lobster": 2,
  "Piranha": 3,
  "Giant Tortoise": 4,
  "King Cobra": 5,
  "Octopus": 6,
  "Crocodile": 7,
  "Dolphin": 8,
  "Tiger Shark": 9,
  "Great White Shark": 10,
  "Killer Whale": 11,
  "Blue Whale": 12,
  "Megalodon": 13,
};

/**
 * The weight a badge balance votes with.
 *
 * `context` carries the ladder scale and the holder's grandfathered tier, and
 * both matter here: without the lock this returns the tier the live ladder
 * gives them, which can be lower than the badge they are shown everywhere else
 * on the site. The server resolves the same three inputs, so passing them
 * keeps the number on screen equal to the number that gets recorded.
 */
export function getVoteWeight(
  badgeBalance: number | undefined | null,
  username?: string | null,
  context?: BadgeContext,
): { weight: number; badgeName: string | null } {
  const badgeName = getBadgeName(badgeBalance, username, context);
  if (!badgeName) return { weight: 0, badgeName: null };
  return { weight: BADGE_VOTE_WEIGHT[badgeName] || 1, badgeName };
}

/**
 * The signed-in user's own vote weight, resolved the way the server will.
 *
 * The account row's `badgeBalance` lags the chain, so a fresh buyer would be
 * told they cannot vote while the badge next to their name says otherwise;
 * `preferLiveBalance` promotes them the moment the tokens land, and the lock
 * and scale come from the same place every other badge on the page reads.
 */
export function useSelfVoteWeight(): { weight: number; badgeName: string | null; lent: boolean } {
  const { user } = useAuth();
  const self = useSelfBadge();
  const scale = useBadgeScale();
  const context = { scale, lock: self.lock };
  // Only DHB the voter holds counts. `badgeBalance` includes a badge lent to
  // them, which is shown everywhere but does not vote; `lent` says that is
  // why someone wearing a badge gets weight 0.
  const own = user?.ownBadgeBalance;
  const balance = preferLiveBalance((own ?? user?.badgeBalance) as number | undefined, self.balance);
  const result = getVoteWeight(balance, user?.username, context);
  const lent = result.weight === 0
    && own !== undefined
    && getVoteWeight(user?.badgeBalance as number | undefined, user?.username, context).weight > 0;
  return { ...result, lent };
}

/**
 * Tell someone why they cannot vote, with a way to fix it. A lent badge is
 * named as the reason, since it looks the same as an earned one.
 */
export function useExplainCannotVote(): (lent: boolean) => void {
  const navigate = useNavigate();
  return useCallback((lent: boolean) => {
    toast.error(
      lent
        ? i18n.t('governance.lentBadgeCantVote', {
          defaultValue: "Your badge is lent to you, and lent badges can't vote. Buy tokens to earn your own badge.",
        })
        : i18n.t('governance.mustHoldTokens'),
      {
        id: 'governance-cannot-vote',
        action: { label: i18n.t('governance.buyDhb', { defaultValue: 'Buy tokens' }), onClick: () => navigate('/app/buy') },
      },
    );
  }, [navigate]);
}

export { BADGE_VOTE_WEIGHT };

const PAGE_SIZE = 15;

/**
 * Call a governance edge function and surface the reason it refused.
 *
 * On a non-2xx, supabase-js nulls `data` and throws a FunctionsHttpError whose
 * message is the literal "Edge Function returned a non-2xx status code" — the
 * server's message is on `error.context`, an unread Response. Every refusal
 * here is one a voter needs to read ("voting has closed", "you need a badge"),
 * so it is worth unwrapping rather than showing that string.
 */
async function callGovernance<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, {
    body,
    headers: dehubAuthHeaders(),
  });
  if (error) {
    const context = (error as { context?: Response }).context;
    let detail: string | undefined;
    let code: string | undefined;
    let tokensReady = false;
    if (context) {
      try {
        const payload = await context.json();
        detail = payload?.error;
        code = typeof payload?.code === 'string' ? payload.code : undefined;
        tokensReady = payload?.tokensReady === true;
      } catch {
        // Body was not JSON — fall through to the generic message.
      }
    }
    throw Object.assign(new Error(detail || error.message || 'Request failed'), { httpStatus: context?.status, tokensReady, ...(code ? { code } : {}) });
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export function useGovernanceProposals(sort: GovernanceSort, search: string) {
  return useInfiniteQuery({
    queryKey: ['governance-proposals', sort, search],
    queryFn: async ({ pageParam = 0 }) => {
      // Only proposals still open to a vote. `neq('completed')` used to leave
      // passed/rejected ones here too, so a decided proposal showed in both
      // this tab and its verdict tab.
      let query = supabase
        .from('governance_proposals')
        .select('*')
        .eq('status', 'open');

      if (search.trim()) {
        const pattern = escapeFilterValue(`%${search.trim()}%`);
        query = query.or(`title.ilike.${pattern},description.ilike.${pattern}`);
      }

      switch (sort) {
        case 'most_voted':
          query = query.order('vote_count', { ascending: false }).order('created_at', { ascending: false });
          break;
        case 'newest':
          query = query.order('created_at', { ascending: false });
          break;
      }

      query = query.range(pageParam, pageParam + PAGE_SIZE - 1);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as GovernanceProposal[];
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < PAGE_SIZE) return undefined;
      return allPages.length * PAGE_SIZE;
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
  });
}

export function useCompletedProposals() {
  return useQuery({
    queryKey: ['governance-proposals-completed'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('governance_proposals')
        .select('*')
        .in('status', ['completed', 'passed', 'rejected'])
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []) as GovernanceProposal[];
    },
    staleTime: 60_000,
  });
}

export function useTotalGovernanceCount() {
  return useQuery({
    queryKey: ['governance-proposals-total-count'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('governance_proposals')
        .select('*', { count: 'exact', head: true });
      if (error) throw error;
      return count ?? 0;
    },
    staleTime: 60_000,
  });
}

export function useGovernanceUserVotes() {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['governance-votes', walletAddress],
    queryFn: async () => {
      if (!walletAddress) return {};
      const { data, error } = await supabase
        .from('governance_votes')
        .select('*')
        .eq('wallet_address', walletAddress.toLowerCase());
      if (error) throw error;
      const voteMap: Record<string, GovernanceUserVote> = {};
      for (const vote of (data || []) as { proposal_id: string; vote_type: number; vote_weight: number; option_index?: number | null }[]) {
        voteMap[vote.proposal_id] = { type: vote.vote_type, weight: vote.vote_weight, option: vote.option_index ?? null };
      }
      return voteMap;
    },
    enabled: !!walletAddress,
    staleTime: 60_000,
  });
}

const GOVERNANCE_PROPOSAL_FEE = 10000; // DHB per proposal

/** How long to wait when the server could not read the receipt just now. */
const FEE_RETRY_DELAYS_MS = [2000, 4000, 8000];

/**
 * Record the proposal against a fee already paid.
 *
 * The server distinguishes "could not read it yet" from a real refusal, and only the
 * first is worth retrying — a wrong amount or a spent hash will not become
 * right by asking again.
 */
async function submitWithPaidFee(
  title: string,
  description: string,
  txHash: string | null,
  media: ProposalMedia | null,
  options: string[] | null,
): Promise<{ proposal: GovernanceProposal }> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= FEE_RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await callGovernance<{ proposal: GovernanceProposal }>('governance-proposal', {
        title: title.trim(),
        description: description.trim(),
        ...(txHash ? { txHash } : {}),
        ...(media ? { mediaUrl: media.url, mediaType: media.type } : {}),
        ...(options && options.length > 0 ? { options } : {}),
      });
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      if (!/not on chain yet|wait a moment/i.test(message)) throw err;
      const wait = FEE_RETRY_DELAYS_MS[attempt];
      if (wait === undefined) break;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastError;
}

export function useSubmitGovernanceProposal() {
  const { t: _copy } = _useCopy();
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const { weight: selfWeight } = useSelfVoteWeight();

  return useMutation({
    mutationFn: async ({ title, description, media = null, options = null }: {
      title: string;
      description: string;
      media?: ProposalMedia | null;
      /** Two to six answers for a multiple choice proposal; null for yes/no. */
      options?: string[] | null;
    }) => {
      if (!walletAddress) throw new Error('Not authenticated');

      // Badge holders post free, and the server decides who that is. It answers
      // everyone else with the fee, before anything is written or charged.
      let tokensReady = false;
      try {
        const free = await submitWithPaidFee(title, description, null, media, options);
        return free.proposal;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (!/without a staking badge/i.test(message)) throw err;
        tokensReady = (err as { tokensReady?: boolean }).tokensReady === true;
      }

      // A fee that never bought a proposal is found again here instead of being
      // paid a second time.
      toast.loading(i18n.t('tokenPayments.paying', { amount: GOVERNANCE_PROPOSAL_FEE.toLocaleString() }), { id: 'governance-proposal-fee' });
      const { payRiftn } = await import('@/lib/riftn-pay');
      const fee = await payRiftn({
        wallet: walletAddress, purpose: 'governance', item: 'proposal', amount: GOVERNANCE_PROPOSAL_FEE, ready: tokensReady,
      });
      try {
        // The row is written by the edge function, not from here: the insert
        // this replaced had no idea a fee existed, so posting straight to
        // PostgREST created a free proposal.
        const result = await submitWithPaidFee(title, description, fee.txHash, media, options);
        fee.done();
        return result.proposal;
      } catch (err) {
        // 409: this fee already bought a proposal and only the answer got lost.
        if ((err as { httpStatus?: number }).httpStatus === 409) fee.done();
        throw err;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['governance-proposals'] });
      queryClient.invalidateQueries({ queryKey: ['governance-proposals-total-count'] });
      queryClient.invalidateQueries({ queryKey: ['app-tokens-me'] });
      toast.dismiss('governance-proposal-fee');
      toast.success(_copy("copy.d866de7ac5f2", { defaultValue: "Governance proposal submitted!" }));
    },
    onError: (err: any) => {
      toast.dismiss('governance-proposal-fee');
      if (toastTokensShort(err)) return;
      // The drawer's fields are drafts persisted per account, so nothing typed
      // is lost — say so, otherwise a failure reads as "my proposal vanished".
      toastTxError(err, err?.message || i18n.t('governance.submitFailed'), {
        description: i18n.t('governance.draftSavedRetry'),
      });
    },
  });
}

export function useVoteGovernanceProposal() {
  const queryClient = useQueryClient();
  const { walletAddress } = useAuth();
  const explainCannotVote = useExplainCannotVote();

  return useMutation({
    mutationFn: async ({ proposalId, voteType, voteWeight, optionIndex }: {
      proposalId: string;
      voteType: 1 | -1;
      currentVote: number | undefined;
      voteWeight: number;
      badgeName: string | null;
      /** The answer picked on a multiple choice proposal (voteType is then 1). */
      optionIndex?: number;
    }) => {
      if (!walletAddress) throw new Error('Not authenticated');
      if (voteWeight === 0) throw new Error('You must hold tokens to vote');

      // The weight and the badge name are deliberately not sent: the function
      // reads the badge balance for the wallet its token belongs to.
      // `voteWeight` stays in the arguments only because the optimistic update
      // needs a number to move the bar by.
      //
      // The voter signs exactly what happens, so a withdrawal has to be named
      // before the wallet opens. `onMutate` has just settled that against the
      // cache: no vote left there means this tap took it back. `currentVote`
      // is a render old and is not used.
      const mine = queryClient.getQueryData<Record<string, GovernanceUserVote>>(['governance-votes', walletAddress])?.[proposalId];
      const choice = mine
        ? optionIndex === undefined ? { voteType } : { voteType: 1 as const, optionIndex }
        : { voteType: 0 as const };
      const { signVote } = await import('@/lib/vote-signature');
      const signed = await signVote({ board: 'governance', proposalId, ...choice, wallet: walletAddress });
      return callGovernance<{ action: 'voted' | 'removed'; weight: number; badgeName: string | null }>(
        'governance-vote',
        { proposalId, ...choice, ...signed },
      );
    },
    onMutate: async ({ proposalId, voteType, voteWeight, optionIndex }) => {
      await queryClient.cancelQueries({ queryKey: ['governance-proposals'] });
      await queryClient.cancelQueries({ queryKey: ['governance-votes'] });
      await queryClient.cancelQueries({ queryKey: ['governance-proposal'] });

      const previousRequests = queryClient.getQueriesData({ queryKey: ['governance-proposals'] });
      const previousVotes = queryClient.getQueryData(['governance-votes', walletAddress]);
      const previousDetail = queryClient.getQueryData(['governance-proposal', proposalId]);

      // Read ACTUAL current vote from cache (not the stale prop)
      const cachedVotes = previousVotes as Record<string, GovernanceUserVote> | undefined;
      const cached = cachedVotes?.[proposalId];
      const actualCurrentVote = cached?.type;
      const oldWeight = cached?.weight ?? voteWeight;
      const multiple = optionIndex !== undefined;
      // On multiple choice the same answer again is the withdrawal; on yes/no
      // it is the same side again.
      const removing = multiple ? cached?.option === optionIndex : actualCurrentVote === voteType;

      // Optimistic vote map update
      queryClient.setQueryData(['governance-votes', walletAddress], (old: Record<string, GovernanceUserVote> | undefined) => {
        const newVotes = { ...(old || {}) };
        if (removing) {
          delete newVotes[proposalId];
        } else {
          newVotes[proposalId] = { type: multiple ? 1 : voteType, weight: voteWeight, option: multiple ? optionIndex : null };
        }
        return newVotes;
      });

      // Compute deltas once
      let likeDelta = 0;
      let dislikeDelta = 0;
      if (multiple) {
        // Every multiple choice vote is a vote_type 1 row: the total moves
        // only when a vote is cast or taken back, not when it changes answer.
        if (removing) likeDelta = -oldWeight;
        else if (cached) likeDelta = voteWeight - oldWeight;
        else likeDelta = voteWeight;
      } else if (actualCurrentVote === voteType) {
        // Removing vote — use old weight
        if (voteType === 1) likeDelta = -oldWeight;
        else dislikeDelta = -oldWeight;
      } else if (actualCurrentVote) {
        // Changing vote — remove old weight, add new weight
        if (actualCurrentVote === 1) { likeDelta = -oldWeight; dislikeDelta = voteWeight; }
        else { dislikeDelta = -oldWeight; likeDelta = voteWeight; }
      } else {
        // New vote
        if (voteType === 1) likeDelta = voteWeight;
        else dislikeDelta = voteWeight;
      }

      const patch = (p: GovernanceProposal): GovernanceProposal => {
        const next: GovernanceProposal = {
          ...p,
          vote_count: p.vote_count + likeDelta - dislikeDelta,
          like_count: (p.like_count ?? 0) + likeDelta,
          dislike_count: (p.dislike_count ?? 0) + dislikeDelta,
        };
        if (multiple && Array.isArray(p.options)) {
          const tallies = p.options.map((_, i) => ({
            weight: Number(p.option_tallies?.[i]?.weight) || 0,
            voters: Number(p.option_tallies?.[i]?.voters) || 0,
          }));
          const from = cached?.option;
          if (typeof from === 'number' && tallies[from]) {
            tallies[from] = { weight: Math.max(0, tallies[from].weight - oldWeight), voters: Math.max(0, tallies[from].voters - 1) };
          }
          if (!removing && tallies[optionIndex]) {
            tallies[optionIndex] = { weight: tallies[optionIndex].weight + voteWeight, voters: tallies[optionIndex].voters + 1 };
          }
          next.option_tallies = tallies;
        }
        return next;
      };

      // Optimistic vote count update on list pages (weighted)
      queryClient.setQueriesData({ queryKey: ['governance-proposals'] }, (old: any) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((page: GovernanceProposal[]) =>
            page.map((p) => (p.id === proposalId ? patch(p) : p))
          ),
        };
      });

      // Optimistic update on detail page query
      queryClient.setQueryData(['governance-proposal', proposalId], (old: GovernanceProposal | undefined) => {
        if (!old) return old;
        return patch(old);
      });

      return { previousRequests, previousVotes, previousDetail, proposalId };
    },
    onError: (err: any, _vars, context) => {
      toast.dismiss('governance-vote-fee');
      if (context?.previousRequests) {
        for (const [key, data] of context.previousRequests) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousVotes) {
        queryClient.setQueryData(['governance-votes', walletAddress], context.previousVotes);
      }
      if (context?.previousDetail && context?.proposalId) {
        queryClient.setQueryData(['governance-proposal', context.proposalId], context.previousDetail);
      }
      if (err?.code === 'LENT_BADGE' || err?.code === 'NO_BADGE') {
        explainCannotVote(err.code === 'LENT_BADGE');
        return;
      }
      toastTxError(err, err?.message || i18n.t('governance.voteFailedHoldTokens'));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['governance-proposals'] });
      queryClient.invalidateQueries({ queryKey: ['governance-proposal'] });
      queryClient.invalidateQueries({ queryKey: ['governance-votes'] });
    },
  });
}
