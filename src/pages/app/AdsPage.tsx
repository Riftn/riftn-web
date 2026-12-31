/**
 * Ads Manager Page (/app/ads)
 * ===========================
 * Opens easy: your ads and one New ad button. The Advanced switch adds
 * campaigns, ad sets, ads, A/B tests, feedback and billing.
 */

import { useEffect, useLayoutEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { budgetUsd } from '@/lib/ads/plan';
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
import { PromoteDrawer, type PromoteDraft } from '@/components/app/ads/PromoteDrawer';
import { Switch } from '@/components/ui/switch';
import { BillingTab } from '@/components/app/ads/BillingTab';
import { CampaignWizard } from '@/components/app/ads/CampaignWizard';
import { KitButton, PageTabs, type PageTab } from '@/components/app/page-kit/PageKit';
import { ShowAction, ShowPage } from '@/components/app/page-kit/Showroom';
import { useAdRevenue, useUpdateCampaign } from '@/hooks/use-ads';
import { formatUsd } from '@/lib/ads/povr';
import { useAdsMode } from '@/lib/ads/pay-with';
import { adCheckout, forgetAdCheckout } from '@/lib/ads/pending-ad';
import { useAdsData } from '@/lib/ads/use-ads-data';
import '@/components/app/ads/ads-manager.css';

export default function AdsPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<AdsLevel | 'feedback' | 'billing'>('campaigns');
  const [campaign, select] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  // An ad opened from far down the list starts at its top.
  useLayoutEffect(() => { if (openId) window.scrollTo({ top: 0, behavior: 'instant' }); }, [openId]);
  const [promoting, setPromoting] = useState<PromoteDraft | boolean>(false);
  const [mode, setMode] = useAdsMode();
  const advanced = mode === 'advanced';
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const data = useAdsData();
  // Back from the card shop: finish paying, then send off the ad that waited.
  const { isAuthenticated, openLoginModal, walletAddress } = useAuth();
  const [receipt, setReceipt] = useState(() => new URLSearchParams(window.location.search).get('packReceipt') ?? '');
  const returned = adCheckout(receipt, walletAddress);
  const closeReturn = () => {
    forgetAdCheckout(receipt);
    setReceipt('');
  };
  const updateCampaign = useUpdateCampaign();
  const sendWaiting = (credited: number) => {
    const ad = returned?.ad;
    if (ad && credited >= ad.usd && (ad.status === 'active' || ad.status === 'pending_review')) {
      updateCampaign.mutate({ id: ad.id, status: ad.status }, { onSuccess: () => toast.success(t('ads.launched', 'Your ad is in. It starts once we have checked it.')) });
    }
  };
  const location = useLocation();
  const navigate = useNavigate();
  // A budget picked on /advertise opens the ad maker with it filled in.
  const planned = /^\/(?:app\/)?ads\/?$/.test(location.pathname) ? budgetUsd(new URLSearchParams(location.search).get('budget')) : null;
  const [budget, setBudget] = useState<number>();
  useEffect(() => {
    if (!planned || !isAuthenticated) return;
    setBudget(planned);
    setPromoting(true);
    const params = new URLSearchParams(location.search);
    for (const key of ['budget', 'audience', 'cpm']) params.delete(key);
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
  }, [planned, isAuthenticated, navigate, location]);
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
        description={t('ads.seoLine', 'Run an ad on Riftn with one picture and a link. $10 for every 1,000 views, paid in Tokens or by any way to buy them.')}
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
              <ShowAction label={advanced ? t('ads.newCampaign') : t('ads.newAd', 'New ad')} onClick={() => (advanced ? setWizardOpen(true) : setPromoting(true))}>
                <Plus />
              </ShowAction>
            </>
          ) : undefined
        }
        tabs={levels ? <PageTabs variant="underline" value={tab} onChange={setTab} tabs={tabs} /> : undefined}
      >
        {!isAuthenticated ? (
          <AdsWelcome action={<KitButton onClick={() => openLoginModal({ path: location.pathname + location.search })}>{t('ads.signInToGo', 'Sign in to continue')}</KitButton>} />
        ) : openId ? (
          <CampaignDetail id={openId} onBack={() => setOpenId(null)} />
        ) : (
          <div className={advanced ? 'ads-stack' : 'show-body'}>
            {levels ? <div ref={setSlot} className="empty:hidden" /> : null}
            {!advanced ? <AdsEasyView data={data} onOpen={setOpenId} onPromote={(draft) => setPromoting(draft ?? true)} />
              : tab === 'feedback' ? <AdDashboard campaign={campaign} select={select} />
                : tab === 'billing' ? <BillingTab />
                  : <AdsAdvanced controlSlot={slot} level={tab} data={data} onOpen={setOpenId} onNew={() => setWizardOpen(true)} />}
            {/* The first ad's own page has the prices next to its button. */}
            {(advanced || data.campaigns.length > 0 || !!revenue.data) && <p data-scene-pane className="ads-between ads-muted">
              <Link className="underline underline-offset-4" to="/advertise">{t('ads.seePrices', 'See prices')}</Link>
              {!!revenue.data && <span>{t('ads.youEarned', { defaultValue: 'You earned {{amount}} from ads', amount: formatUsd(revenue.data) })}</span>}
            </p>}
          </div>
        )}
      </ShowPage>

      <CampaignWizard open={wizardOpen} onOpenChange={setWizardOpen} onCreated={setOpenId} />
      {promoting && <PromoteDrawer draft={promoting === true ? undefined : promoting} budget={budget}
        onClose={() => { setPromoting(false); setBudget(undefined); }} onLaunched={() => setOpenId(null)} />}
      {isAuthenticated && <AdTopUpModal open={!!returned} onOpenChange={closeReturn} suggestedUsd={returned?.ad?.usd} onCredited={sendWaiting} />}
    </div>
  );
}
