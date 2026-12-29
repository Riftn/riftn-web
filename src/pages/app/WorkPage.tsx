import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { tokensWord } from '@/lib/token-label';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import History from "@/components/ui/cut-icons/history";
import Plus from "@/components/ui/cut-icons/add";

import { useBrowseJobs, useRecentCompletedJobs } from '@/features/work/hooks/use-work';
import { JobCard, JobCardSkeleton, JobRows } from '@/features/work/components/JobCard';
import type { WorkJobType, WorkCurrency } from '@/features/work/types';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, KitButton, PageBody, PageEmpty, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import { LoadFailed } from '@/components/app/LoadFailed';


const TABS: Array<{ id: WorkJobType | 'all'; labelKey: string; icon: ThemeIconKey }> = [
  { id: 'all', labelKey: 'work.tabAll', icon: 'command' },
  { id: 'shill', labelKey: 'work.typeShillShort', icon: 'messages' },
  { id: 'clipping', labelKey: 'work.tabClipping', icon: 'videos' },
  { id: 'contract', labelKey: 'work.tabContracts', icon: 'careers' },
];

/** From this many bounties on, search and sort stand above them. */
const LONG_LIST = 4;

export default function WorkPage() {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [tab, setTab] = useState<WorkJobType | 'all'>('all');
  const [currency, setCurrency] = useState<WorkCurrency | 'all'>('all');
  const [sort, setSort] = useState<'newest' | 'highest_pay' | 'ending_soon'>('newest');
  const [search, setSearch] = useSurfaceDraft("pages/app/WorkPage.tsx:search", '');

  const { data: jobs = [], isLoading, isLoadingError, refetch } = useBrowseJobs({
    job_type: tab,
    currency,
    sort,
    search: search.trim() || undefined,
  });

  // An empty board is the common early state. If a filter caused it, say so and
  // offer to clear it; if nothing is open at all, fall back to recently
  // completed bounties so the page still shows what a bounty looks like.
  const hasFilters = tab !== 'all' || currency !== 'all' || search.trim().length > 0;
  // Asked for together with the open ones: "No open bounties" used to stand
  // alone until the finished ones dropped in under it.
  const { data: completedJobs = [], isLoading: completedLoading } = useRecentCompletedJobs(!hasFilters);
  const showCompletedFallback = !isLoading && jobs.length === 0 && !hasFilters;
  const waiting = isLoading || (showCompletedFallback && completedLoading);
  const clearFilters = () => { setTab('all'); setCurrency('all'); setSearch.complete(search, ''); };

  return (
    <div data-work-surface className="min-h-screen">
      <SEOHead title={_copy("copy.a88b006c29d6", { defaultValue: "Bounties: Post & Hunt Paid Tasks | Riftn" })} description={_copy("copy.835ec433c90c", { defaultValue: "Browse open bounties on Riftn: social media tasks, clipping bounties and fixed-price contracts. Claim a bounty as a hunter and get paid in tokens or USDC." })} url="https://riftn.com/work" />
      <PageIsland
        className="max-w-6xl mx-auto"
        icon="bounties"
        title={t('work.title')}
        actions={
          <>
            <IslandAction label={t('work.myBounties')} onClick={() => navigate('/work/history')}>
              <History className="h-[18px] w-[18px]" />
            </IslandAction>
            <IslandAction label={t('work.postBounty')} onClick={() => navigate('/work/post')}>
              <Plus className="h-[18px] w-[18px]" />
            </IslandAction>
          </>
        }
        tabs={
          <PageTabs
            value={tab}
            onChange={setTab}
            tabs={TABS.map((tabItem) => ({ id: tabItem.id, label: t(tabItem.labelKey), icon: tabItem.icon }))}
          />
        }
      >
        {/* Filter bar, once the list is too long to see whole */}
        {(jobs.length >= LONG_LIST || currency !== 'all' || !!search) && <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <ThemedIcon icon="search" alt="" className="w-5 h-5 absolute left-2.5 top-1/2 -translate-y-1/2 object-contain opacity-60" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('work.searchPlaceholder')}
              className="w-full pl-10 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-white/40 focus:outline-none"
            />
          </div>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as WorkCurrency | 'all')}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none"
          >
            <option value="all">{t('work.allCurrencies')}</option>
            <option value="DHB">{tokensWord()}</option>
            <option value="USDC">USDC</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white focus:outline-none"
          >
            <option value="newest">{t('work.sortNewest')}</option>
            <option value="highest_pay">{t('work.sortHighestPay')}</option>
            <option value="ending_soon">{t('work.sortEndingSoon')}</option>
          </select>
        </div>}
      </PageIsland>

      {/* List */}
      <PageBody className="max-w-6xl mx-auto">
        {waiting ? (
          <PageSection flush>
            <JobRows>{Array.from({ length: 6 }, (_, i) => <JobCardSkeleton key={i} />)}</JobRows>
          </PageSection>
        ) : isLoadingError && !jobs.length ? (
          <LoadFailed icon="bounties" onRetry={refetch} size="section" />
        ) : jobs.length === 0 ? (
          <div className="space-y-3">
            <PageEmpty
              icon="bounties"
              title={hasFilters ? t('work.emptyFiltered') : t('work.emptyNone')}
              action={
                <div className="flex items-center justify-center gap-3">
                  <KitButton variant="primary" onClick={() => navigate('/work/post')}>
                    {t('work.postBounty')}
                  </KitButton>
                  {hasFilters && (
                    <KitButton variant="quiet" onClick={clearFilters}>
                      {t('work.clearFilters')}
                    </KitButton>
                  )}
                </div>
              }
            />

            {showCompletedFallback && completedJobs.length > 0 && (
              <PageSection flush title={t('work.recentlyCompleted')}>
                <JobRows>{completedJobs.map((j) => <JobCard key={j.id} job={j} />)}</JobRows>
              </PageSection>
            )}
          </div>
        ) : (
          <PageSection flush>
            <JobRows>{jobs.map((j) => <JobCard key={j.id} job={j} />)}</JobRows>
          </PageSection>
        )}
      </PageBody>
    </div>
  );
}
