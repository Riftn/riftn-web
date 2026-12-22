import { OutArrow } from '@/components/ui/out-arrow';
import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Ads Manager Page (/app/ads)
 * ===========================
 * Self-serve POVR advertising portal: overview KPIs, campaign management
 * (create → review → serve → analyze), and DHB-funded billing. Follows the
 * StoresPage shell (sticky data-page-bento nav + swallow clip + glass tabs).
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { parsePlan, type Plan } from '@/lib/ads/plan';
import { managerRates, useFeedRates } from '@/lib/ads/use-feed-rates';
import { useTranslation } from 'react-i18next';
import { AdDashboard } from '@/components/app/ads/AdDashboard';
import { Rocket, MessageCircle } from "lucide-react";
import LayoutDashboard from "@/components/ui/cut-icons/command";
import Wallet from "@/components/ui/cut-icons/wallet";

import Plus from "@/components/ui/cut-icons/add";

import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { AdsOverviewTab } from '@/components/app/ads/AdsOverviewTab';
import { CampaignsTab } from '@/components/app/ads/CampaignsTab';
import { BillingTab } from '@/components/app/ads/BillingTab';
import { CampaignWizard } from '@/components/app/ads/CampaignWizard';
import { IslandAction, PageBody, PageEmpty, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { useAdRevenue } from '@/hooks/use-ads';

export default function AdsPage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [tab, setTab] = useState<'overview' | 'campaigns' | 'feedback' | 'billing'>('overview');
  const [campaign, select] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [focusCampaignId, setFocusCampaignId] = useState<string | null>(null);
  const { isAuthenticated, openLoginModal } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [prefill, setPrefill] = useState<Plan>();
  const input = useMemo(() => {
    if (!/^\/(?:app\/)?ads\/?$/.test(location.pathname)) return;
    const params = new URLSearchParams(location.search);
    if (!params.has('budget') || !params.has('audience')) return;
    return { budget: params.get('budget'), audience: params.get('audience'), cpm: params.get('cpm') };
  }, [location.pathname, location.search]);
  const prices = useFeedRates(!!input && isAuthenticated);
  const plan = input && prices.data && parsePlan(input, managerRates, prices.data);
  const ready = !!plan && !prices.isError && !prices.isFetching &&
    prices.data?.some(row => row.name === plan.tier && row.cpmUsd === plan.cpm);
  useEffect(() => {
    if (!input || !isAuthenticated || !ready || !prices.data || wizardOpen) return;
    const selected = parsePlan(input, managerRates, prices.data);
    if (!selected) return;
    setPrefill(selected);
    setWizardOpen(true);
    const params = new URLSearchParams(location.search);
    for (const key of ['budget','audience','cpm']) params.delete(key);
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
  }, [input, isAuthenticated, ready, wizardOpen, navigate, location, prices.data]);
  const revenue = useAdRevenue();

  const openCampaign = (id: string) => {
    setFocusCampaignId(id);
    setTab('campaigns');
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('ads.seoTitle')}
        description={_copy("copy.dac3d679946e", { defaultValue: "Launch POVR ad campaigns on Riftn: proof-of-view-and-rank advertising that targets verified badge holders, with campaigns paid in tokens." })}
      />

      <PageIsland
        className="max-w-4xl mx-auto"
        icon="ads"
        title={t('ads.adsManager')}
        actions={
          isAuthenticated ? (
            <IslandAction label={t('ads.newCampaign')} onClick={() => setWizardOpen(true)}>
              <Plus className="h-[18px] w-[18px]" />
            </IslandAction>
          ) : undefined
        }
        tabs={
          <PageTabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
              { id: 'campaigns', label: t('ads.tabCampaigns'), icon: <Rocket className="w-4 h-4" /> },
              { id: 'feedback', label: 'Feedback', icon: <MessageCircle className="w-4 h-4" /> },
              { id: 'billing', label: t('ads.tabBilling'), icon: <Wallet className="w-4 h-4" /> },
            ]}
          />
        }
      />

      {/* Content */}
      <PageBody className="max-w-4xl mx-auto">
        <div data-kit-section className="rounded-xl border border-foreground/10 p-4">
          <Link className="font-semibold underline underline-offset-4" to="/advertise">Plan a campaign <OutArrow /></Link>
          {input && !isAuthenticated && <button className="ml-4" onClick={() => openLoginModal({ path: location.pathname + location.search })}>Sign in to continue</button>}
          {input && isAuthenticated && !ready && <p role="status" className="mt-2 text-sm">
            {prices.isFetching ? 'Checking current prices…' : 'This plan could not be verified. Check the current rates before continuing.'}
          </p>}
        </div>
        {isAuthenticated && revenue.data !== undefined ? <div data-kit-section className="rounded-xl border border-foreground/10 p-4">
          <p className="font-medium text-foreground">{_copy("copy.b7c8b1eb6338", { defaultValue: "Your ad revenue · $" })}{revenue.data.toFixed(4)}</p>
        </div> : null}
        {!isAuthenticated ? (
          <PageEmpty
            icon="ads"
            title={t('ads.advertiseOnDehub')}
            body={
              <>{_copy("copy.c2bb07748c24", { defaultValue: "Target verified badge holders with POVR — proof-of-view-and-rank advertising. Connect your wallet to create your first campaign." })}</>
            }
          />
        ) : tab === 'overview' ? (
          <AdsOverviewTab dashboard={<AdDashboard campaign={campaign} select={select} openInbox={() => setTab('feedback')} />} onOpenCampaign={openCampaign} onNewCampaign={() => setWizardOpen(true)} onGoBilling={() => setTab('billing')} />
        ) : tab === 'feedback' ? (
          <AdDashboard campaign={campaign} select={select} />
        ) : tab === 'campaigns' ? (
          <CampaignsTab
            focusCampaignId={focusCampaignId}
            onFocusHandled={() => setFocusCampaignId(null)}
            onNewCampaign={() => setWizardOpen(true)}
          />
        ) : (
          <BillingTab />
        )}
      </PageBody>

      <CampaignWizard key={prefill ? 'planned' : 'standard'} plan={prefill} open={wizardOpen}
        onOpenChange={open => { setWizardOpen(open); if (!open) setPrefill(undefined); }} onCreated={openCampaign} />
    </div>
  );
}
