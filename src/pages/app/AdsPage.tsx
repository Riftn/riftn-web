import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Ads Manager Page (/app/ads)
 * ===========================
 * Opens easy: your ads and one Promote a post button. The Advanced switch adds
 * campaigns, ad sets, ads, A/B tests, feedback and billing.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { parsePlan, type Plan } from '@/lib/ads/plan';
import { managerRates, useFeedRates } from '@/lib/ads/use-feed-rates';
import { useTranslation } from 'react-i18next';
import { AdDashboard } from '@/components/app/ads/AdDashboard';
import { FlaskConical, Megaphone, MessageCircle, Rocket, Users } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";

import Plus from "@/components/ui/cut-icons/add";

import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { AdsAdvanced, type AdsLevel } from '@/components/app/ads/AdsAdvanced';
import { AdsEasyView, AdsWelcome } from '@/components/app/ads/AdsEasyView';
import { AdTopUpModal } from '@/components/app/ads/AdTopUpModal';
import { CampaignDetail } from '@/components/app/ads/CampaignDetail';
import { PromoteDrawer } from '@/components/app/ads/PromoteDrawer';
import { Switch } from '@/components/ui/switch';
import { BillingTab } from '@/components/app/ads/BillingTab';
import { CampaignWizard } from '@/components/app/ads/CampaignWizard';
import { KitButton, PageSection, PageTabs, type PageTab } from '@/components/app/page-kit/PageKit';
import { ShowAction, ShowPage } from '@/components/app/page-kit/Showroom';
import { useAdRevenue, useUpdateCampaign } from '@/hooks/use-ads';
import { formatUsd } from '@/lib/ads/povr';
import { useAdsMode } from '@/lib/ads/pay-with';
import { pendingAd, rememberPendingAd } from '@/lib/ads/pending-ad';
import { useAdsData } from '@/lib/ads/use-ads-data';
import '@/components/app/ads/ads-manager.css';

export default function AdsPage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [tab, setTab] = useState<AdsLevel | 'feedback' | 'billing'>('campaigns');
  const [campaign, select] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [promoting, setPromoting] = useState(false);
  const [mode, setMode] = useAdsMode();
  const advanced = mode === 'advanced';
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const data = useAdsData();
  // Back from the card shop: finish paying, then send off the ad that waited.
  const [returned, setReturned] = useState(() => new URLSearchParams(window.location.search).has('packReceipt'));
  const updateCampaign = useUpdateCampaign();
  const sendWaiting = () => {
    const ad = pendingAd();
    rememberPendingAd(null);
    if (ad) updateCampaign.mutate({ id: ad.id, status: ad.status }, { onSuccess: () => toast.success(t('ads.launched', 'Your ad is in. It starts once we have checked it.')) });
  };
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

  const tabs: PageTab<AdsLevel | 'feedback' | 'billing'>[] = [
    { id: 'campaigns', label: t('ads.tabCampaigns'), icon: <Rocket className="size-4" /> },
    { id: 'sets', label: t('ads.tabSets', 'Ad sets'), icon: <Users className="size-4" /> },
    { id: 'ads', label: t('ads.tabAds', 'Ads'), icon: <Megaphone className="size-4" /> },
    { id: 'tests', label: t('ads.tabTests', 'A/B tests'), icon: <FlaskConical className="size-4" /> },
    { id: 'feedback', label: t('ads.tabFeedback', 'Feedback'), icon: <MessageCircle className="size-4" /> },
    { id: 'billing', label: t('ads.tabBilling'), icon: <Wallet className="size-4" /> },
  ];

  const levels = isAuthenticated && advanced && !openId;

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('ads.seoTitle')}
        description={_copy("copy.dac3d679946e", { defaultValue: "Launch POVR ad campaigns on Riftn: proof-of-view-and-rank advertising that targets verified badge holders, with campaigns paid in tokens." })}
      />

      <h1 className="sr-only">{t('ads.adsManager')}</h1>
      <ShowPage
        icon="ads"
        title={t('ads.adsManager')}
        actions={
          isAuthenticated ? (
            <>
              <label className="ads-advanced text-white">
                {t('ads.advanced', 'Advanced')}
                <Switch checked={advanced} onCheckedChange={(on) => setMode(on ? 'advanced' : 'easy')} />
              </label>
              <ShowAction label={advanced ? t('ads.newCampaign') : t('ads.promotePost', 'Promote a post')} onClick={() => (advanced ? setWizardOpen(true) : setPromoting(true))}>
                <Plus />
              </ShowAction>
            </>
          ) : undefined
        }
        tabs={levels ? <PageTabs variant="underline" value={tab} onChange={setTab} tabs={tabs} /> : undefined}
      >
        {input && (!isAuthenticated || !ready) && (
          <PageSection className="text-white">
            {isAuthenticated ? (
              <p role="status" className="ads-muted">
                {prices.isFetching ? t('ads.checkingPrices', 'Checking prices...') : t('ads.planGone', 'This plan could not be checked. Look at the current prices and try again.')}
              </p>
            ) : <KitButton onClick={() => openLoginModal({ path: location.pathname + location.search })}>{t('ads.signInToGo', 'Sign in to continue')}</KitButton>}
          </PageSection>
        )}
        {!isAuthenticated ? (
          <AdsWelcome action={!input && <KitButton onClick={() => openLoginModal({ path: location.pathname + location.search })}>{t('ads.signInToGo', 'Sign in to continue')}</KitButton>} />
        ) : openId ? (
          <CampaignDetail id={openId} onBack={() => setOpenId(null)} />
        ) : (
          <div className={advanced ? 'ads-stack' : 'show-body'}>
            {levels ? <div ref={setSlot} className="empty:hidden" /> : null}
            {!advanced ? <AdsEasyView data={data} onOpen={setOpenId} onPromote={() => setPromoting(true)} />
              : tab === 'feedback' ? <AdDashboard campaign={campaign} select={select} />
                : tab === 'billing' ? <BillingTab />
                  : <AdsAdvanced controlSlot={slot} level={tab} data={data} onOpen={setOpenId} onNew={() => setWizardOpen(true)} />}
            <p className="ads-between ads-muted">
              <Link className="underline underline-offset-4" to="/advertise">{t('ads.seePrices', 'See prices')}</Link>
              {!!revenue.data && <span>{t('ads.youEarned', { defaultValue: 'You earned {{amount}} from ads', amount: formatUsd(revenue.data) })}</span>}
            </p>
          </div>
        )}
      </ShowPage>

      <CampaignWizard key={prefill ? 'planned' : 'standard'} plan={prefill} open={wizardOpen}
        onOpenChange={open => { setWizardOpen(open); if (!open) setPrefill(undefined); }} onCreated={setOpenId} />
      {promoting && <PromoteDrawer onClose={() => setPromoting(false)} onLaunched={() => setOpenId(null)} />}
      {isAuthenticated && <AdTopUpModal open={returned} onOpenChange={setReturned} suggestedUsd={pendingAd()?.usd} onCredited={sendWaiting} />}
    </div>
  );
}
