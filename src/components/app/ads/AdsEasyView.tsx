/** Ads Manager as it opens: your ads and one button. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { KitButton, PageEmpty, PageSection } from '@/components/app/page-kit/PageKit';
import { AbTestCard } from '@/components/app/ads/AbTestCard';
import { AdsFailed } from '@/components/app/ads/AdsFailed';
import { AdMoney } from '@/components/app/ads/AdMoney';
import { AdPicture } from '@/components/app/ads/AdPicture';
import { AdTopUpModal } from '@/components/app/ads/AdTopUpModal';
import { useAdAccount } from '@/hooks/use-ads';
import { adTotals, daysLeft } from '@/lib/ads/manager';
import { CAMPAIGN_STATUS_LABELS, formatCompact, type AdCampaign } from '@/lib/ads/povr';
import type { AdsData } from '@/lib/ads/use-ads-data';
import './ads-manager.css';

const ORDER: AdCampaign['status'][] = ['active', 'pending_review', 'draft', 'paused', 'rejected', 'completed'];

export function AdsEasyView({ data, onOpen, onPromote }: { data: AdsData; onOpen: (id: string) => void; onPromote: () => void }) {
  const { t } = useTranslation();
  const { data: account } = useAdAccount();
  const [adding, setAdding] = useState(false);
  const ads = data.campaigns.filter((campaign) => campaign.status !== 'archived')
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  // The ad server skips an advertiser with nothing in their balance without a word.
  const stopped = !!account && Number(account.balance_usd) <= 0 && ads.some((campaign) => campaign.status === 'active');
  const promote = (
    <KitButton className="w-full" onClick={onPromote}><Megaphone className="size-4" aria-hidden />{t('ads.promotePost', 'Promote a post')}</KitButton>
  );

  if (data.isLoading) return <PageSection className="h-40 animate-pulse"><span className="sr-only">{t('ads.loading')}</span></PageSection>;
  if (data.failed) return <AdsFailed retry={data.retry} />;
  if (!ads.length) {
    return (
      <PageEmpty icon="ads" title={t('ads.emptyTitle', 'Get more people to see your posts')}
        body={t('ads.emptyBody', 'Pick a post, pick a budget, and we show it to people on Riftn.')} action={promote} />
    );
  }
  return (
    <>
      {stopped && (
        <PageSection className="text-white">
          <p className="ads-strong">{t('ads.stoppedTitle', 'Your ads have stopped')}</p>
          <p className="ads-muted mb-3">{t('ads.stoppedBody', 'Your ads balance is empty. Add to it and they carry on.')}</p>
          <KitButton onClick={() => setAdding(true)}>{t('ads.addToBalance', 'Add to your ads')}</KitButton>
        </PageSection>
      )}
      {ads.map((campaign) => {
        const creatives = data.creatives.filter((creative) => creative.campaign_id === campaign.id);
        const stats = data.stats.filter((row) => row.campaign_id === campaign.id);
        const left = campaign.status === 'active' ? daysLeft(campaign) : null;
        const used = Math.min(100, (Number(campaign.spent_usd) / Math.max(Number(campaign.total_budget_usd), 0.01)) * 100);
        return (
          <PageSection key={campaign.id} className="text-white">
            <button type="button" className="ads-card" onClick={() => onOpen(campaign.id)}>
              <span className="ads-card-top">
                <AdPicture creative={creatives[0]} />
                <span className="min-w-0">
                  <span className="ads-card-name">{campaign.name}</span>
                  <span className="ads-muted">
                    {CAMPAIGN_STATUS_LABELS[campaign.status]}
                    {left !== null && ` · ${t('ads.daysLeft', { count: left, defaultValue: '{{count}} days left' })}`}
                  </span>
                </span>
              </span>
              <span className="ads-between">
                <span><b>{formatCompact(adTotals(stats).views)}</b> {t('ads.viewsWord', 'views')}</span>
                <span className="ads-inline"><b><AdMoney usd={campaign.spent_usd} /></b> {t('ads.spentWord', 'spent')}</span>
              </span>
              <span className="ads-bar" role="progressbar" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100} aria-label={t('ads.budgetUsed', 'Budget used')}>
                <span style={{ width: `${used}%` }} />
              </span>
              {campaign.status === 'rejected' && campaign.review_note && <span className="ads-muted">{campaign.review_note}</span>}
            </button>
            {campaign.ab_test && <div className="mt-4"><AbTestCard campaign={campaign} creatives={creatives} stats={stats} /></div>}
          </PageSection>
        );
      })}
      <div className="ads-form">
        {promote}
        <p className="ads-muted text-white px-1">{t('ads.easyHint', 'Pay in Tokens or $. Turn on Advanced for ad sets, A/B tests, audiences and full reports.')}</p>
        <div className="ads-between text-white px-1">
          <span className="ads-inline"><span className="ads-muted">{t('ads.adsBalance', 'Ads balance')}</span> <b><AdMoney usd={account?.balance_usd} /></b></span>
          <KitButton variant="quiet" onClick={() => setAdding(true)}>{t('ads.addMoney', 'Add')}</KitButton>
        </div>
      </div>
      <AdTopUpModal open={adding} onOpenChange={setAdding} />
    </>
  );
}
