import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Heart } from 'lucide-react';
import Eye from '@/components/ui/cut-icons/visibility';
import Gift from '@/components/ui/cut-icons/gifts';
import MessageCircle from '@/components/ui/cut-icons/messages';
import UserPlus from '@/components/ui/cut-icons/add-account';
import { DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { DhbAmount } from '@/components/app/DhbAmount';
import { LoadFailed } from '@/components/app/LoadFailed';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useAuth } from '@/contexts/AuthContext';
import { getBountyEligibility, submitBountyClaim } from '@/lib/bounty-claim';
import { formatCount } from '@/lib/format-count';

const ICONS = { viewer: Eye, commentor: MessageCircle, liker: Heart, follower: UserPlus } as const;

function Row({ kind, title, note, children }: {
  kind: keyof typeof ICONS;
  title: string;
  note?: string;
  children?: ReactNode;
}) {
  const Icon = ICONS[kind];
  return (
    <div className="flex min-h-12 items-center gap-3 py-2">
      <Icon className="h-5 w-5 shrink-0 text-zinc-400" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-white">{title}</p>
        {note ? <p className="text-xs text-zinc-400">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** The inside of a post's bounty drawer: who earns, what each one gets, and the claim. */
export default function BountySheet({ tokenId, open, views, comments, amount, currency, onView }: {
  tokenId: string;
  open: boolean;
  views?: number | null;
  comments?: number | null;
  amount?: number | null;
  currency?: string | null;
  /** On a feed card: opens the post, where the bounty is earned. */
  onView?: () => void;
}) {
  const { t } = useTranslation();
  const { walletAddress, openLoginModal } = useAuth();
  const [pending, setPending] = useState(false);
  const [claimed, setClaimed] = useState<Record<string, boolean>>({});
  const eligibility = useQuery({
    queryKey: ['bounty-eligibility', tokenId, walletAddress],
    queryFn: () => getBountyEligibility(tokenId, !!walletAddress),
    enabled: open && !!tokenId,
    staleTime: 0,
    retry: false,
  });

  const auto = eligibility.data?.auto;
  const result = eligibility.data?.result;
  // The bounty itself is out of money: a sentence of ours, not the server's "Not Eligible".
  const refused = typeof eligibility.data?.error === 'string' && !eligibility.data.result && eligibility.data.error !== 'Not Eligible'
    ? eligibility.data.error
    : null;

  const claim = async (type: 'viewer' | 'commentor') => {
    if (pending) return;
    setPending(true);
    try {
      await submitBountyClaim(tokenId, type);
      setClaimed(previous => ({ ...previous, [`${walletAddress}:${tokenId}:${type}`]: true }));
      toast.success(t('toasts.rewards_claimed'));
      await eligibility.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('toasts.claim_failed'));
    } finally {
      setPending(false);
    }
  };

  const status = (type: 'viewer' | 'commentor') => {
    if (claimed[`${walletAddress}:${tokenId}:${type}`] || result?.[`${type}_claimed`]) {
      return <span role="status" className="shrink-0 text-xs text-zinc-400">{t('toasts.rewards_claimed')}</span>;
    }
    if (result?.[type]) {
      return <KitButton disabled={pending} onClick={() => void claim(type)}>{t('staking.claim')}</KitButton>;
    }
    return walletAddress && !refused && !eligibility.isError
      ? <span className="shrink-0 text-xs text-zinc-400">{t('drawers.bountyNotEligible')}</span>
      : null;
  };

  return (
    <div onClick={event => event.stopPropagation()}>
      <DrawerHeader className="px-0 pb-1 text-left">
        <DrawerTitle className="flex items-center gap-2 text-white">
          <Gift className="h-5 w-5" />
          {t('drawers.bountyTitle')}
        </DrawerTitle>
      </DrawerHeader>
      {eligibility.isLoading ? (
        <PageRowsLoading rows={3} bare oneLine noTail label={t('common.loading')} className="gap-3 py-2" />
      ) : (
        <div className="divide-y divide-white/10">
          {auto ? (
            <>
              {(['viewer', 'commentor'] as const).filter(type => auto[type].seats > 0).map(type => (
                <Row
                  key={type}
                  kind={type}
                  title={t(type === 'viewer' ? 'appTokens.bountyViewersPaid' : 'appTokens.bountyCommentersPaid', {
                    paid: formatCount(auto[type].paid), seats: formatCount(auto[type].seats),
                  })}
                  note={auto[type].mine ? t('appTokens.bountyYouGotPaid') : undefined}
                />
              ))}
              {(['liker', 'follower'] as const).map(type => {
                const slot = auto[type];
                if (!slot || slot.seats <= 0) return null;
                return (
                  <Row
                    key={type}
                    kind={type}
                    title={t(type === 'liker' ? 'appTokens.bountyLikesPaid' : 'appTokens.bountyFollowsPaid', {
                      paid: formatCount(slot.paid), seats: formatCount(slot.seats),
                    })}
                    note={[
                      slot.held > 0 ? t('appTokens.bountyOnHold', { held: formatCount(slot.held) }) : null,
                      slot.mine ? t('appTokens.bountyYouGotPaid') : slot.myReleaseAt ? t('appTokens.bountyYoursOnHold') : null,
                    ].filter(Boolean).join(' · ')}
                  />
                );
              })}
            </>
          ) : (
            <>
              {Number(views) > 0 ? <Row kind="viewer" title={t('drawers.firstViews', { count: Number(views) })}>{status('viewer')}</Row> : null}
              {Number(comments) > 0 ? <Row kind="commentor" title={t('drawers.firstComments', { count: Number(comments) })}>{status('commentor')}</Row> : null}
            </>
          )}
          {auto || Number(amount) > 0 ? (
            <div className="flex min-h-12 items-center justify-between gap-3 text-white">
              <span className="text-sm">{t('drawers.rewardPerUser')}</span>
              <DhbAmount
                amount={(auto?.perPerson ?? Number(amount)).toLocaleString(undefined, { maximumFractionDigits: 6 })}
                currency={auto ? undefined : currency}
                className="text-lg font-bold"
                iconClassName="h-5 w-5"
              />
            </div>
          ) : null}
        </div>
      )}
      {eligibility.isLoadingError ? (
        <LoadFailed onRetry={() => void eligibility.refetch()} busy={eligibility.isFetching} />
      ) : refused || auto ? (
        <p role="status" className="pt-1 text-xs text-zinc-400">
          {refused ?? t(auto!.ended ? 'appTokens.bountyEnded' : 'appTokens.bountyAutoPayViewer')}
        </p>
      ) : null}
      {onView || (!walletAddress && !auto) ? (
        <div className="flex gap-3 pt-3">
          {!walletAddress && !auto ? (
            <KitButton className="flex-1" onClick={() => openLoginModal()}>{t('nav.login')}</KitButton>
          ) : null}
          {onView ? <KitButton variant="quiet" className="flex-1" onClick={onView}>{t('drawers.bountyView')}</KitButton> : null}
        </div>
      ) : null}
    </div>
  );
}
