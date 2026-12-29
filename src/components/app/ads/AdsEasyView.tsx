/** Ads Manager as it opens: how your ads did this week, one button, then your ads. */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ShowEmpty, ShowHero, ShowLine, ShowShelf } from '@/components/app/page-kit/Showroom';
import { AbTestCard } from '@/components/app/ads/AbTestCard';
import { AdsFailed } from '@/components/app/ads/AdsFailed';
import { AdMoney } from '@/components/app/ads/AdMoney';
import { AdPicture } from '@/components/app/ads/AdPicture';
import { AdTopUpModal } from '@/components/app/ads/AdTopUpModal';
import { useAbTestsReady, useAdAccount } from '@/hooks/use-ads';
import { abPair, adTotals, daysLeft, sinceDay } from '@/lib/ads/manager';
import type { PromoteDraft } from '@/components/app/ads/PromoteDrawer';
import { AD_CPM_USD, CAMPAIGN_STATUS_LABELS, formatCompact, type AdCampaign } from '@/lib/ads/povr';
import type { AdsData } from '@/lib/ads/use-ads-data';
import { countWord } from '@/lib/count-word';
import './ads-manager.css';

const ORDER: AdCampaign['status'][] = ['active', 'pending_review', 'draft', 'paused', 'rejected', 'completed'];

export function AdsEasyView({ data, onOpen, onPromote }: { data: AdsData; onOpen: (id: string) => void; onPromote: (draft?: PromoteDraft) => void }) {
  const { t } = useTranslation();
  const { data: account } = useAdAccount();
  const [adding, setAdding] = useState(false);
  const ads = data.campaigns.filter((campaign) => campaign.status !== 'archived')
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  // The ad server skips an advertiser with nothing in their balance without a word.
  const stopped = !!account && Number(account.balance_usd) <= 0 && ads.some((campaign) => campaign.status === 'active');
  const rows = data.stats.filter((row) => ads.some((campaign) => campaign.id === row.campaign_id));
  const week = adTotals(rows.filter((row) => row.day >= sinceDay(7)));
  const totals = week.views ? week : adTotals(rows);
  const pictures = ads.map((campaign) => adImage(data.creatives.find((creative) => creative.campaign_id === campaign.id && adImage(creative))));
  const abReady = useAbTestsReady();
  const tested = ads.filter((campaign) => abReady && campaign.ab_test && abPair(data.creatives.filter((creative) => creative.campaign_id === campaign.id)));
  const promote = (
    <KitButton onClick={() => onPromote()}><Megaphone className="size-4" aria-hidden />{t('ads.newAd', 'New ad')}</KitButton>
  );

  if (data.isLoading) return <div className="show-hero" data-waiting><span className="sr-only">{t('ads.loading')}</span></div>;
  if (data.failed) return <AdsFailed retry={data.retry} />;
  if (!ads.length) return <AdsWelcome action={promote} />;
  return (
    <>
      <ShowHero
        label={t('ads.adsManager')}
        slides={[{
          id: 'week',
          picture: pictures.find(Boolean),
          cover: <img src="/brand-kit/bg/bg-11.jpg" alt="" />,
          content: (
            <>
              {totals.views > 0 && <p>{week.views ? t('ads.thisWeek', 'This week') : t('ads.soFar', 'So far')}</p>}
              <h2>{totals.views ? t('ads.heroViews', { defaultValue: 'Your ads got {{views}} views', views: formatCompact(totals.views) }) : t('ads.startTitle', 'Show your ad to people on Riftn')}</h2>
              {totals.views > 0 && (
                <p className="flex flex-wrap items-center gap-x-1.5">
                  {t('ads.clicks')} {formatCompact(totals.clicks)} · {t('ads.spentTile', 'Spent')} <AdMoney usd={totals.spend} />
                </p>
              )}
              {promote}
            </>
          ),
        }]}
      />
      <ShowLine action={<KitButton variant={stopped ? 'primary' : 'quiet'} onClick={() => setAdding(true)}>{t('ads.addMoney', 'Add')}</KitButton>}>
        <span className="flex flex-wrap items-center gap-x-3">
          {t('ads.adsBalance', 'Ads balance')} <span className="ads-balance-amount"><AdMoney usd={account?.balance_usd} /></span>
        </span>
        {stopped && <span className="show-muted block font-normal">{t('ads.stoppedTitle', 'Your ads have stopped')}. {t('ads.stoppedBody', 'Your ads balance is empty. Add to it and they carry on.')}</span>}
      </ShowLine>
      <ShowShelf wide title={t('ads.yourAds', 'Your ads')}>
        {ads.map((campaign) => {
          const picture = data.creatives.find((creative) => creative.campaign_id === campaign.id);
          const views = adTotals(data.stats.filter((row) => row.campaign_id === campaign.id)).views;
          const left = campaign.status === 'active' ? daysLeft(campaign) : null;
          const used = Math.min(100, (Number(campaign.spent_usd) / Math.max(Number(campaign.total_budget_usd), 0.01)) * 100);
          return (
            <button key={campaign.id} type="button" className="show-tile ads-card" onClick={() => (campaign.status === 'draft' ? onPromote({ campaign, creative: picture }) : onOpen(campaign.id))}>
              <span className="show-art" data-wide>
                <AdPicture creative={picture} wide />
                <span className="ads-card-badge" data-keep-dark>{CAMPAIGN_STATUS_LABELS[campaign.status]}</span>
              </span>
              <span className="show-tile-words">
                <span className="show-name">{campaign.name}</span>
                <span className="show-muted">
                  {formatCompact(views)} {countWord(t('ads.viewsWord', 'views'), views)}{left !== null && `, ${t('ads.daysLeft', { count: left, defaultValue: '{{count}} days left' })}`}
                </span>
                {campaign.status === 'draft' && <span className="show-muted">{t('ads.draftNext', 'Tap to finish and pay')}</span>}
                {campaign.status === 'rejected' && campaign.review_note && <span className="show-muted">{campaign.review_note}</span>}
                <span className="ads-bar" role="progressbar" aria-valuenow={Math.round(used)} aria-valuemin={0} aria-valuemax={100} aria-label={t('ads.budgetUsed', 'Budget used')}>
                  <span style={{ width: `${used}%` }} />
                </span>
              </span>
            </button>
          );
        })}
      </ShowShelf>
      {tested.length > 0 && <h2 className="show-head">{t('ads.tabTests', 'A/B tests')}</h2>}
      {tested.map((campaign) => (
        <div key={campaign.id} data-page-bento className="ads-panel rounded-xl bg-zinc-900 p-3">
          <AbTestCard showName campaign={campaign} creatives={data.creatives.filter((creative) => creative.campaign_id === campaign.id)} stats={data.stats.filter((row) => row.campaign_id === campaign.id)} />
        </div>
      ))}
      <p className="ads-muted">{t('ads.flatHint', { defaultValue: '{{amount}} for every 1,000 views, whoever sees your ad. Turn on Advanced for audiences and full reports.', amount: `$${AD_CPM_USD}` })}</p>
      <AdTopUpModal open={adding} onOpenChange={setAdding} />
    </>
  );
}

const adImage = (creative?: AdsData['creatives'][number]) => (creative?.kind === 'video' ? creative.thumbnail_url : creative?.media_url) || undefined;

/** Before the first ad, signed in or not. */
export function AdsWelcome({ action }: { action: ReactNode }) {
  const { t } = useTranslation();
  return (
    <ShowEmpty
      object="megaphone"
      title={t('ads.startTitle', 'Show your ad to people on Riftn')}
      body={t('ads.startBody', { defaultValue: 'Add a picture, add a link, choose a budget. {{amount}} for every 1,000 views.', amount: `$${AD_CPM_USD}` })}
      action={(
        <span className="flex flex-wrap items-center gap-2">
          {action}
          <Link data-kit-button="quiet" to="/advertise">{t('ads.seePrices', 'See prices')}</Link>
        </span>
      )}
    />
  );
}
