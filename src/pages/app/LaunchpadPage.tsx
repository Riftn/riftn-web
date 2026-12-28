import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { getLaunchpadBase } from '@/lib/launchpad/base-path';
import { SEOHead } from '@/components/SEOHead';
import { Rocket } from "lucide-react";
import Search from "@/components/ui/cut-icons/search";

import { useAuth } from '@/contexts/AuthContext';
import { useLaunchpadTokens, type LaunchpadFilter } from '@/hooks/use-launchpad-tokens';
import { CoinCard } from '@/components/app/launchpad/CoinCard';
import { LiveActivityTicker } from '@/components/app/launchpad/LiveActivityTicker';
import { TrendingBar } from '@/components/app/launchpad/TrendingBar';
import { useRememberedCount } from '@/lib/remembered-shape';
import { PageBody, PageEmpty, PageIsland, PageTabs, PageSection } from '@/components/app/page-kit/PageKit';
import { LoadFailed } from '@/components/app/LoadFailed';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

const FILTERS: { id: LaunchpadFilter; labelKey: string }[] = [
  { id: 'new', labelKey: 'launchpad.filterNew' },
  { id: 'graduating', labelKey: 'launchpad.filterGraduating' },
  { id: 'trending', labelKey: 'launchpad.filterTrending' },
  { id: 'graduated', labelKey: 'launchpad.filterGraduated' },
  { id: 'mine', labelKey: 'launchpad.filterMine' },
];

export default function LaunchpadPage() {
  const { t } = useTranslation();
  const { walletAddress } = useAuth() as { walletAddress?: string };
  const [filter, setFilter] = useState<LaunchpadFilter>('new');
  const [search, setSearch] = useSurfaceDraft("pages/app/LaunchpadPage.tsx:search", '');
  const location = useLocation();
  const base = getLaunchpadBase(location.pathname);
  const { data: tokens = [], isLoading, isLoadingError, refetch } = useLaunchpadTokens(filter, walletAddress);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tokens;
    return tokens.filter(t =>
      t.name.toLowerCase().includes(q) ||
      t.symbol.toLowerCase().includes(q) ||
      t.creator_address.toLowerCase().includes(q)
    );
  }, [tokens, search]);
  // Placeholders match how many coins this list had last time (none = the
  // empty note's size), so the activity box under it does not jump.
  const placeholderCoins = useRememberedCount(`launchpad-coins:${filter}`, isLoading || isLoadingError ? null : tokens.length, 0, 4);

  return (
    <div className="min-h-screen">
      {/* SEOHead writes the head imperatively — the raw Helmet this replaces
          rendered nothing, so the noindex never actually reached the DOM. */}
      <SEOHead
        title={t('launchpad.seoTitle')}
        description={t('launchpad.seoDescription')}
        url="https://riftn.com/launchpad"
        image="https://riftn.com/og/launchpad.jpg"
        noindex
      />

      <PageIsland
        className="max-w-7xl mx-auto"
        icon={<Rocket className="h-6 w-6 text-white" />}
        title={t('launchpad.srHeading')}
        subtitle={t('launchpad.phaseBadge')}
        tabs={
          <PageTabs
            value={filter}
            onChange={setFilter}
            tabs={FILTERS.map((f) => ({ id: f.id, label: t(f.labelKey) }))}
          />
        }
      >
        <div className="relative md:w-72">
          <Search className="h-4 w-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder={t('launchpad.searchPlaceholder')}
            className="w-full rounded-xl bg-white/5 border border-white/10 pl-9 pr-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none" />
        </div>
      </PageIsland>

      <PageBody className="max-w-7xl mx-auto">
      {/* Hero */}
      <PageSection as="div" className="flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex-1 min-w-0">
          <h2 className="text-white text-2xl md:text-3xl font-bold">{t('launchpad.heroTitle')}</h2>
          <p className="text-white/60 text-sm mt-1">{t('launchpad.heroSubtitle')}</p>
        </div>
        <Link to={`${base}/create`} data-kit-button="primary" className="self-start md:self-auto">
          {t('launchpad.createCoin')}
        </Link>
      </PageSection>

      <TrendingBar />

      <div data-kit-flat-skip className="flex flex-col gap-3 lg:flex-row lg:items-start">
        {isLoading
          ? <PageSection as="div" className="min-w-0 flex-1"><PageRowsLoading rows={Math.max(1, placeholderCoins)} picture="h-14 w-14" label={t('common.loading')} /></PageSection>
          : isLoadingError
            ? <PageSection className="min-w-0 flex-1"><LoadFailed onRetry={refetch} size="section" icon="market" /></PageSection>
            : filtered.length === 0
              ? <PageEmpty className="min-w-0 flex-1" icon="market" title={t('launchpad.noCoins')} />
              : <PageSection as="div" flush data-two-columns className="grid min-w-0 flex-1 grid-cols-1 divide-y divide-white/[0.08] md:grid-cols-2 md:divide-y-0">
                  {filtered.map(t => <CoinCard key={t.id} token={t} />)}
                </PageSection>}
        <LiveActivityTicker />
      </div>
      </PageBody>
      <Outlet />
    </div>
  );
}
