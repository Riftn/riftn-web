import { Skeleton } from "@/components/ui/skeleton";
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * DAO Page
 * ========
 * The treasury and who funded it. Anyone can add Tokens from their balance; the
 * page ranks contributors by how much of the pool they put in, on chain before
 * and in Tokens since. That share is the weight their voice carries when the
 * DAO decides how the treasury is spent.
 */

import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Loader2, HeartHandshake, FilePenLine } from "lucide-react";
import ExternalLink from "@/components/ui/cut-icons/open-externally";
import RefreshCw from "@/components/ui/cut-icons/refresh";
import Info from "@/components/ui/cut-icons/information";

import { toast } from 'sonner';
import { DhbAmount } from '@/components/app/DhbAmount';
import { SEOHead } from '@/components/SEOHead';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { UserAvatar } from '@/components/app/UserAvatar';
import { IslandAction, PageBody, PageIsland } from '@/components/app/page-kit/PageKit';
import { DaoProposalExperience } from '@/components/app/dao/DaoProposals';
import { useAuth } from '@/contexts/AuthContext';
import { useProfileAvatar } from '@/hooks/use-profile-avatar-cache';
import { useAppTokens, useAppTokensConfig } from '@/hooks/use-app-tokens';
import { useDaoTreasury, useContributeToDao } from '@/hooks/use-dao-treasury';
import { getAccountInfo } from '@/lib/api/dehub';
import { IN_APP_CHAIN_ID, daoTxUrl, type DaoContributor, type DaoContribution } from '@/lib/dao-treasury';
import { toastTokensShort } from '@/lib/riftn-pay';
import { toastTxError } from '@/lib/tx-error-toast';
import { personName, personHandle } from '@/lib/person-name';
import { ProfileFaceLink } from '@/components/app/ProfileFaceLink';
import { LoadFailed } from '@/components/app/LoadFailed';

const QUICK_AMOUNTS = [100, 1_000, 10_000];

function formatDhb(amount: number): string {
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 10_000) return Math.round(amount).toLocaleString();
  if (amount >= 1) return amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return amount.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function formatShare(share: number): string {
  const pct = share * 100;
  if (pct === 0) return '0%';
  if (pct < 0.01) return '<0.01%';
  return `${pct.toFixed(pct < 1 ? 2 : 1)}%`;
}

function useContributorProfile(address: string) {
  const avatar = useProfileAvatar(address);
  const { data: user } = useQuery({
    queryKey: ['dao-contributor-profile', address],
    queryFn: () => getAccountInfo(address).catch(() => null),
    staleTime: 10 * 60_000,
  });
  const username = user?.username || null;
  return {
    avatar,
    name: personName({ displayName: user?.displayName, username }),
    handle: personHandle({ username }),
  };
}

function ContributorRow({ row, rank, isSelf }: { row: DaoContributor; rank: number; isSelf: boolean }) {
  const { t } = useTranslation();
  const profile = useContributorProfile(row.address);
  return (
    <div className={`flex items-center gap-3 rounded-xl px-3 py-3 ${isSelf ? 'bg-white/10' : 'bg-white/[0.03]'}`}>
      <span className="w-6 text-center text-xs font-semibold text-zinc-500 tabular-nums">{rank}</span>
      <ProfileFaceLink person={{ address: row.address }} name={profile.name}>
        <UserAvatar name={profile.name} handle={profile.handle} avatarUrl={profile.avatar} size="sm" />
      </ProfileFaceLink>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-white truncate">{profile.name}</span>
          {isSelf && <span className="text-xs text-zinc-400">{t('dao.you')}</span>}
        </div>
        <div className="text-xs text-zinc-500 truncate">
          {[profile.handle, t('dao.transferCount', { count: row.txCount })].filter(Boolean).join(' · ')}
        </div>
        <div className="mt-1.5 h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-white/70 rounded-full" style={{ width: `${Math.max(1, row.share * 100)}%` }} />
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-sm font-semibold text-white tabular-nums"><DhbAmount amount={formatDhb(row.amount)} /></div>
        <div className="text-xs text-zinc-400 tabular-nums">{formatShare(row.share)} {t('dao.power')}</div>
      </div>
    </div>
  );
}

function RecentRow({ item }: { item: DaoContribution }) {
  const profile = useContributorProfile(item.from);
  const when = item.timestamp ? new Date(item.timestamp * 1000).toLocaleDateString() : '';
  const row = 'grid grid-cols-[minmax(0,1fr)_4.75rem_5rem_0.875rem] items-center gap-2 rounded-xl px-3 py-2 bg-white/[0.03]';
  const cells = (
    <>
      <span className="min-w-0 text-sm text-zinc-300 truncate">{profile.name}</span>
      <span className="text-xs text-zinc-500 tabular-nums text-right whitespace-nowrap">{when}</span>
      <span className="text-sm font-medium text-white tabular-nums text-right whitespace-nowrap">+{formatDhb(item.amount)}</span>
    </>
  );
  // Only the ones made on chain have a transaction page to open.
  if (item.chainId === IN_APP_CHAIN_ID) return <div className={row}>{cells}</div>;
  return (
    <a
      href={daoTxUrl(item.chainId, item.txHash)}
      target="_blank"
      rel="noopener noreferrer"
      className={`${row} [@media(hover:hover)]:hover:bg-white/[0.06] transition-colors`}
    >
      {cells}
      <ExternalLink className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
    </a>
  );
}

function ContributeDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [amount, setAmount] = useSurfaceDraft("pages/app/DaoPage.tsx:amount", '');
  const { mutate: contribute, isPending } = useContributeToDao();
  const { data: config } = useAppTokensConfig(open);
  const { data: tokens } = useAppTokens(open);
  const sendingRef = useRef(false);

  const held = tokens ? Math.floor(Number(tokens.balance)) : null;
  const parsed = Math.floor(Number(amount));
  const valid = Number.isFinite(parsed) && parsed > 0;
  const short = valid && held !== null && parsed > held;
  const ready = config?.dao === true;

  const handleSend = () => {
    if (short) { navigate('/app/buy'); return; }
    // A latch, not `isPending`: a double click can run this from a closure
    // that still reads false.
    if (!valid || !ready || sendingRef.current) return;
    sendingRef.current = true;
    contribute(parsed, {
      onSuccess: () => {
        toast.success(t('dao.sentTitle'), { description: t('dao.yourContribution', { amount: parsed.toLocaleString() }) });
        setAmount.complete(amount, '');
        onOpenChange(false);
      },
      onError: (err) => {
        if (toastTokensShort(err)) return;
        toastTxError(err, t('dao.sendFailed'), { description: err instanceof Error ? err.message : undefined });
      },
      onSettled: () => { sendingRef.current = false; },
    });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent column className="bg-black/60 backdrop-blur-[24px] border-white/10 max-h-[85dvh]">
        <DrawerHeader>
          <DrawerTitle className="text-white text-lg font-bold">{t('dao.contribute')}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-4">
          <p className="text-sm text-zinc-400">{t('dao.contributeIntro')}</p>

          <div>
            <label className="text-zinc-400 text-xs font-medium mb-1 block">{t('dao.amountLabel')}</label>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1000"
              className="bg-zinc-900 border-zinc-800 text-white placeholder:text-zinc-600 rounded-xl"
            />
            <div className="flex items-center justify-between mt-2 gap-2">
              <div className="flex gap-1.5">
                {QUICK_AMOUNTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setAmount(String(q))}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-zinc-300 transition-colors"
                  >
                    {q.toLocaleString()}
                  </button>
                ))}
              </div>
              {held !== null && (
                <button
                  type="button"
                  onClick={() => setAmount(String(held))}
                  className="text-xs text-zinc-400 [@media(hover:hover)]:hover:text-zinc-200"
                >
                  {t('dao.youHold', { amount: formatDhb(held) })}
                </button>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs text-zinc-400">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>{config && !ready ? t('stores.tokensSoon') : t('dao.irreversible')}</span>
          </div>

          <Button
            onClick={handleSend}
            disabled={isPending || !valid || (!short && !ready)}
            variant="glass"
            className="w-full rounded-xl font-semibold"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : short ? (
              t('badgeShowcase.buyTokens')
            ) : (
              <>
                <HeartHandshake className="w-4 h-4" />
                {valid ? t('dao.sendAmount', { amount: parsed.toLocaleString() }) : t('dao.contribute')}
              </>
            )}
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export default function DaoPage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const { data, isLoading, isFetching, refetch, isError } = useDaoTreasury();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [proposalDrawerOpen, setProposalDrawerOpen] = useState(false);

  const self = walletAddress?.toLowerCase() ?? null;
  const ownRow = useMemo(
    () => (self ? data?.contributors.find((c) => c.address === self) ?? null : null),
    [data, self],
  );

  const handleContribute = () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    setDrawerOpen(true);
  };

  const handlePropose = () => {
    if (!isAuthenticated) { openLoginModal(); return; }
    setProposalDrawerOpen(true);
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={_copy("copy.b87b467906e6", { defaultValue: "DAO Treasury: Fund Riftn and Earn a Say" })}
        description={_copy("copy.02ce53459982", { defaultValue: "The Riftn DAO treasury: one wallet anyone can send tokens to. See its live balance, who has contributed, and the share of the pool each contributor holds when the DAO decides how it is spent." })}
        url="https://riftn.com/dao"
        image="https://riftn.com/og/dao.jpg"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Riftn DAO Treasury',
          url: 'https://riftn.com/dao',
          description: _copy("copy.9bab7b8fd081", { defaultValue: "The Riftn DAO treasury: live balance, contributors and their decision-making share." }),
          isPartOf: { '@type': 'WebSite', name: 'Riftn', url: 'https://riftn.com' },
        }}
      />
      <h1 className="sr-only">{_copy("copy.730f5eed0d6e", { defaultValue: "Riftn DAO Treasury: Decentralised, User Owned Social Media" })}</h1>

      <PageIsland
        icon="dao"
        title={t('dao.title')}
        subtitle={t('dao.subtitle')}
        actions={
          <>
            <IslandAction label={t('dao.contribute')} onClick={handleContribute}>
              <HeartHandshake className="h-[18px] w-[18px]" />
            </IslandAction>
            <IslandAction label={_copy("copy.1cbd9e713d93", { defaultValue: "Propose" })} onClick={handlePropose}>
              <FilePenLine className="h-[18px] w-[18px]" />
            </IslandAction>
          </>
        }
      />

      <PageBody>
        {/* Balance */}
        <section data-kit-section className="bg-zinc-900 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-zinc-500">{t('dao.treasuryBalance')}</div>
              <div className="text-3xl sm:text-4xl font-bold text-white tabular-nums mt-1">
                {isLoading ? <Skeleton className="h-9 sm:h-10 w-44 rounded-lg" aria-hidden /> : <DhbAmount amount={formatDhb(data?.totalBalance ?? 0)} iconClassName="h-7 w-7 sm:h-8 sm:w-8" className="gap-2" />}
              </div>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label={t('dao.refresh')}
              className="p-2 rounded-lg text-zinc-500 hover:text-white hover:bg-white/5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {isError && !data && (
            <LoadFailed onRetry={refetch} />
          )}
        </section>

        <DaoProposalExperience proposeOpen={proposalDrawerOpen} onProposeOpenChange={setProposalDrawerOpen} />

        {/* Your share */}
        {isAuthenticated && data && (ownRow || !data.partial) && (
          <section data-kit-section className="bg-zinc-900 p-4 sm:p-6">
            <div className="text-xs text-zinc-500 mb-2">{t('dao.yourPower')}</div>
            {ownRow ? (
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-2xl font-bold text-white tabular-nums">{formatShare(ownRow.share)}</div>
                  <div className="text-sm text-zinc-400">{t('dao.yourContribution', { amount: formatDhb(ownRow.amount) })}</div>
                </div>
                <Button onClick={handleContribute} variant="glass" size="sm" className="rounded-xl">
                  {t('dao.addMore')}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-zinc-400">{t('dao.noContributionYet')}</p>
                <Button onClick={handleContribute} variant="glass" size="sm" className="rounded-xl shrink-0">
                  {t('dao.contribute')}
                </Button>
              </div>
            )}
          </section>
        )}

        {/* How power works */}
        <section data-kit-section className="bg-zinc-900 p-4 sm:p-6">
          <h2 className="text-sm font-semibold text-white mb-1">{t('dao.howItWorksTitle')}</h2>
          <p className="text-sm text-zinc-400">{t('dao.howItWorksBody')}</p>
        </section>

        {/* Contributors */}
        <section data-kit-section className="bg-zinc-900 p-4 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-white">{t('dao.contributors')}</h2>
            {data && !data.partial && (
              <span className="text-xs text-zinc-500">
                {t('dao.pooledTotal', { amount: formatDhb(data.totalContributed) })}
              </span>
            )}
          </div>
          {isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl theme-skeleton animate-pulse" />)}
            </div>
          ) : data && data.contributors.length > 0 ? (
            <div className="space-y-2">
              {data.contributors.map((row, i) => (
                <ContributorRow key={row.address} row={row} rank={i + 1} isSelf={row.address === self} />
              ))}
            </div>
          ) : data?.partial || (isError && !data) ? (
            <LoadFailed onRetry={refetch} />
          ) : (
            data && <p className="text-sm text-zinc-500">{t('dao.noContributors')}</p>
          )}
        </section>

        {/* Recent */}
        {data && data.recent.length > 0 && (
          <section data-kit-section className="bg-zinc-900 p-4 sm:p-6">
            <h2 className="text-sm font-semibold text-white mb-3">{t('dao.recent')}</h2>
            <div className="space-y-1.5">
              {data.recent.map((item) => <RecentRow key={`${item.chainId}-${item.txHash}`} item={item} />)}
            </div>
          </section>
        )}
      </PageBody>

      <ContributeDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  );
}
