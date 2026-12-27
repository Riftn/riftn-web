import { useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import Check from '@/components/ui/cut-icons/check';
import { AuthContext } from '@/contexts/AuthContext';
import { KitButton, PageEmpty, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import {
  claimEarnNft,
  endEarnNft,
  fetchClaimedEarnNfts,
  fetchEarnEligibility,
  fetchEarnNfts,
  type EarnAction,
  type EarnNft,
} from '@/lib/api/dehub/earn';
import { formatCount } from '@/lib/format-count';
import { cn } from '@/lib/utils';
import { pollLoaded } from '@/lib/poll-loaded';
import { fitImage } from '@/lib/media-url';

type T = ReturnType<typeof useTranslation>['t'];

/** "Join Dog lovers to earn it", or "Like this post…" when you are already on it. */
export function earnHowLine(t: T, e: Pick<EarnNft, 'action' | 'targetName'>, here = false): string {
  const name = here ? '' : e.targetName;
  if (e.action === 'jackpot_win') return t('earnNft.howJackpotWin', { name: e.targetName, defaultValue: 'Won {{name}}' });
  if (e.action === 'jackpot_entry') return t('earnNft.howJackpotEntry', { name: e.targetName, defaultValue: 'Played {{name}}' });
  if (e.action === 'join_community') {
    return name
      ? t('earnNft.howJoinNamed', { name, defaultValue: 'Join {{name}} to earn it' })
      : t('earnNft.howJoin', { defaultValue: 'Join this group to earn it' });
  }
  if (e.action === 'like_post') {
    return name
      ? t('earnNft.howLikeNamed', { name, defaultValue: 'Like "{{name}}" to earn it' })
      : t('earnNft.howLike', { defaultValue: 'Like this post to earn it' });
  }
  return name
    ? t('earnNft.howBuyNamed', { name, defaultValue: 'Buy {{name}} to earn it' })
    : t('earnNft.howBuy', { defaultValue: 'Buy this product to earn it' });
}

const leftLine = (t: T, e: EarnNft) =>
  e.left > 0
    ? t('earnNft.left', { left: formatCount(e.left), copies: formatCount(e.copies), defaultValue: '{{left}} of {{copies}} left' })
    : t('earnNft.allTaken', { defaultValue: 'All claimed' });

interface RowProps {
  item: EarnNft;
  /** Shown on the group, post or product itself (no "Go" button, shorter line). */
  here?: boolean;
  /** You did the action (null = not known yet). */
  eligible?: boolean | null;
  /** The creator's own list: claimed count + End. */
  owner?: boolean;
  onChanged?: () => void;
}

/** One earned NFT: art, how to earn it, copies left, and the Claim button. */
export function EarnNftRow({ item, here = false, eligible = null, owner = false, onChanged }: RowProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const auth = useContext(AuthContext);
  const me = String(auth?.walletAddress ?? '').toLowerCase();
  const [busy, setBusy] = useState(false);
  const claim = item.claim;
  const mine = !!me && item.creator === me;

  const doClaim = async () => {
    if (!me) { auth?.openLoginModal?.(); return; }
    if (busy) return;
    setBusy(true);
    try {
      const res = await claimEarnNft(item.id, me);
      if (res.status === 'minted') toast.success(t('earnNft.claimedToast', { name: item.name, defaultValue: '"{{name}}" is in your wallet' }));
      else if (res.status === 'pending') toast(t('earnNft.sendingToast', { defaultValue: 'Sending it to your wallet. This takes a few seconds.' }));
      else if (res.error) toast.error(res.error);
    } catch (e) {
      toast.error((e as Error)?.message || t('earnNft.claimFailed', { defaultValue: 'Could not claim it. Try again.' }));
    } finally {
      setBusy(false);
      onChanged?.();
    }
  };

  const doEnd = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await endEarnNft(item.id);
      toast.success(t('earnNft.ended', { defaultValue: 'Stopped giving it out' }));
    } catch (e) {
      toast.error((e as Error)?.message || t('earnNft.endFailed', { defaultValue: 'Could not stop it. Try again.' }));
    } finally {
      setBusy(false);
      onChanged?.();
    }
  };

  let action: JSX.Element | null = null;
  if (owner) {
    action = item.status === 'open' ? (
      <KitButton variant="quiet" disabled={busy} onClick={doEnd}>{t('earnNft.end', { defaultValue: 'End' })}</KitButton>
    ) : (
      <span className="text-[13px] text-white/55">{t('earnNft.endedLabel', { defaultValue: 'Ended' })}</span>
    );
  } else if (claim?.status === 'minted') {
    action = (
      <KitButton
        variant="quiet"
        data-earn-claimed
        onClick={() => { if (claim.txUrl) window.open(claim.txUrl, '_blank', 'noopener'); }}
      >
        <Check className="h-4 w-4" />
        {t('earnNft.claimed', { defaultValue: 'Claimed' })}
      </KitButton>
    );
  } else if (claim?.status === 'pending' || busy) {
    action = (
      <KitButton variant="quiet" disabled>
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('earnNft.sending', { defaultValue: 'Sending…' })}
      </KitButton>
    );
  } else if (mine) {
    action = null;
  } else if (item.left <= 0 || item.status !== 'open') {
    action = <KitButton variant="quiet" disabled>{t('earnNft.allTakenShort', { defaultValue: 'All gone' })}</KitButton>;
  } else if (!here && eligible === false && item.targetLink) {
    action = <KitButton variant="quiet" onClick={() => navigate(item.targetLink)}>{t('earnNft.go', { defaultValue: 'Go' })}</KitButton>;
  } else {
    action = <KitButton data-earn-claim onClick={doClaim}>{t('earnNft.claim', { defaultValue: 'Claim' })}</KitButton>;
  }

  const line = owner || mine
    ? t('earnNft.claimedCount', { claimed: formatCount(item.claimed), copies: formatCount(item.copies), defaultValue: '{{claimed}} of {{copies}} claimed' })
    : claim?.status === 'minted'
      ? t('earnNft.inWallet', { defaultValue: 'In your wallet' })
      : eligible && item.left > 0
        ? t('earnNft.ready', { defaultValue: 'You earned it. Claim it free.' })
        : `${earnHowLine(t, item, here)} · ${leftLine(t, item)}`;

  return (
    <div data-earn-nft={item.id} className="flex min-h-[80px] items-center gap-3 border-b border-white/[0.08] px-3 py-3 last:border-b-0">
      <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
        {item.image ? <img src={fitImage(item.image, 56)} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-white">{item.name}</span>
        <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-white/60">{line}</span>
      </span>
      {action ? <span className="shrink-0">{action}</span> : null}
    </div>
  );
}

function useEligibility(items: EarnNft[], me: string, refreshKey?: unknown) {
  const ids = useMemo(() => items.filter((e) => !e.claim && e.creator !== me && e.left > 0).map((e) => e.id), [items, me]);
  return useQuery({
    queryKey: ['earn-eligible', ids.join(','), me, refreshKey],
    queryFn: () => fetchEarnEligibility(ids, me),
    enabled: !!me && ids.length > 0,
    staleTime: 10_000,
    // You might like, join or buy while the card is on screen.
    refetchInterval: pollLoaded(20_000),
  });
}

/**
 * Earned NFTs for one group, post or product, shown on it. Renders nothing when
 * the creator has not made one, which is most of the time.
 */
export default function EarnNftStrip({ action, targetId, refreshKey, className }: { action: EarnAction; targetId: string; refreshKey?: unknown; className?: string }) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const me = String(auth?.walletAddress ?? '').toLowerCase();
  const queryClient = useQueryClient();
  const key = ['earn-nfts', action, targetId, me];
  const list = useQuery({
    queryKey: key,
    queryFn: () => fetchEarnNfts({ action, targetId }),
    enabled: !!targetId,
    staleTime: 30_000,
    refetchInterval: (q) => ((q.state.data as { items: EarnNft[] } | undefined)?.items.some((e) => e.claim?.status === 'pending') ? 4_000 : false),
  });
  const items = list.data?.items ?? [];
  const eligible = useEligibility(items, me, refreshKey);
  useEffect(() => { void eligible.refetch(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return null;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['earn-nfts'] });
    void queryClient.invalidateQueries({ queryKey: ['earn-eligible'] });
  };
  return (
    <section data-earn-strip className={cn('my-3', className)}>
      <h3 className="px-1 pb-2 text-[13px] font-semibold text-white/60">{t('earnNft.stripTitle', { defaultValue: 'Earn an NFT' })}</h3>
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-white/[0.05]">
        {items.map((e) => (
          <EarnNftRow key={e.id} item={e} here eligible={eligible.data?.items[e.id] ?? null} onChanged={refresh} />
        ))}
      </div>
    </section>
  );
}

/**
 * The NFT market's Earn tab: every earned NFT still given out, the ones you
 * claimed, and the ones you made.
 */
export function EarnTab({ onMake, preview }: { onMake: () => void; preview?: { open: EarnNft[]; claimed?: EarnNft[]; made?: EarnNft[]; eligible?: Record<string, boolean> } }) {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const me = String(auth?.walletAddress ?? '').toLowerCase();
  const queryClient = useQueryClient();
  const open = useQuery({
    queryKey: ['earn-nfts', 'all', me],
    queryFn: () => fetchEarnNfts({ limit: 60 }),
    enabled: !preview,
    staleTime: 20_000,
    refetchInterval: (q) => ((q.state.data as { items: EarnNft[] } | undefined)?.items.some((e) => e.claim?.status === 'pending') ? 4_000 : false),
  });
  const claimed = useQuery({ queryKey: ['earn-nfts', 'claimed', me], queryFn: fetchClaimedEarnNfts, enabled: !preview && !!me, staleTime: 20_000 });
  const made = useQuery({ queryKey: ['earn-nfts', 'made', me], queryFn: () => fetchEarnNfts({ creator: me }), enabled: !preview && !!me, staleTime: 20_000 });
  const openItems = (preview?.open ?? open.data?.items ?? []).filter((e) => e.creator !== me);
  const claimedItems = preview?.claimed ?? claimed.data?.items ?? [];
  const madeItems = preview?.made ?? made.data?.items ?? [];
  const eligibleQ = useEligibility(preview ? [] : openItems, me);
  const eligible = preview?.eligible ?? eligibleQ.data?.items ?? {};
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['earn-nfts'] });
    void queryClient.invalidateQueries({ queryKey: ['earn-eligible'] });
  };

  const box = (title: string, rows: JSX.Element[], id: string) => (
    <PageSection key={id} data-earn-section={id} title={title} flush className="mb-4">
      {rows}
    </PageSection>
  );

  const loading = !preview && open.isLoading;
  return (
    <div data-earn-tab className="mx-auto w-full max-w-[640px]">
      {openItems.length ? (
        <div data-on-scene data-scene-pane="bar" className="mb-4 flex items-center gap-3 px-1">
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-white/60">
            {t('earnNft.intro', { defaultValue: 'Join a group, like a post or buy a product, then claim the NFT free. We pay the fee.' })}
          </p>
          <KitButton variant="quiet" onClick={onMake}>{t('earnNft.make', { defaultValue: 'Make one' })}</KitButton>
        </div>
      ) : null}
      {loading ? (
        <PageRowsLoading rows={4} />
      ) : openItems.length ? (
        box(t('earnNft.toEarn', { defaultValue: 'To earn' }), openItems.map((e) => <EarnNftRow key={e.id} item={e} eligible={eligible[e.id] ?? null} onChanged={refresh} />), 'open')
      ) : (
        <PageEmpty
          icon="nfts"
          title={t('earnNft.emptyTitle', { defaultValue: 'No NFTs to earn yet' })}
          body={t('earnNft.emptyBody', { defaultValue: 'Creators give these out for joining their group, liking a post or buying a product.' })}
          action={<KitButton onClick={onMake}>{t('earnNft.make', { defaultValue: 'Make one' })}</KitButton>}
        />
      )}
      {claimedItems.length ? box(t('earnNft.yoursClaimed', { defaultValue: 'You claimed' }), claimedItems.map((e) => <EarnNftRow key={e.id} item={e} onChanged={refresh} />), 'claimed') : null}
      {madeItems.length ? box(t('earnNft.youMade', { defaultValue: 'You made' }), madeItems.map((e) => <EarnNftRow key={e.id} item={e} owner onChanged={refresh} />), 'made') : null}
    </div>
  );
}
