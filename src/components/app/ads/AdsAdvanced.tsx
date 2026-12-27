/** Ads Manager with everything on: numbers, a chart and a table per level. */
import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { KitButton, PageSection } from '@/components/app/page-kit/PageKit';
import { ShowEmpty } from '@/components/app/page-kit/Showroom';
import { AbTestCard } from '@/components/app/ads/AbTestCard';
import { AdsFailed } from '@/components/app/ads/AdsFailed';
import { AdMoney } from '@/components/app/ads/AdMoney';
import { AdPicture } from '@/components/app/ads/AdPicture';
import { ChipRow, MarketChip } from '@/components/app/market/MarketChips';
import { AdTrend } from '@/components/app/ads/AdTrend';
import { targetingLines } from '@/components/app/ads/CampaignDetail';
import { useAbTestsReady } from '@/hooks/use-ads';
import { TOKENS_PER_USD, abPair, abState, adTotals, ctrText, perDay, reportCsv, sinceDay, type AdTotals } from '@/lib/ads/manager';
import { useAdPayWith } from '@/lib/ads/pay-with';
import { CAMPAIGN_STATUS_LABELS, formatCompact, formatUsd, type AdDailyStat } from '@/lib/ads/povr';
import type { AdsData } from '@/lib/ads/use-ads-data';
import './ads-manager.css';

export type AdsLevel = 'campaigns' | 'sets' | 'ads' | 'tests';
type Metric = 'spend' | 'views' | 'clicks';
type Range = '7' | '30' | 'all';

const metricOf: Record<Metric, (row: AdDailyStat) => number> = {
  spend: (row) => Number(row.spend_usd), views: (row) => row.impressions, clicks: (row) => row.clicks,
};

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function AdsAdvanced({ controlSlot, level, data, onOpen, onNew }: { /** Where the period and the currency go. */ controlSlot: HTMLElement | null; level: AdsLevel; data: AdsData; onOpen: (id: string) => void; onNew: () => void }) {
  const { t, i18n } = useTranslation();
  const [payWith, setPayWith] = useAdPayWith();
  const [range, setRange] = useState<Range>('7');
  const [metric, setMetric] = useState<Metric>('views');
  const abReady = useAbTestsReady();
  const { campaigns, creatives, stats } = data;

  const shown = useMemo(() => {
    const from = range === 'all' ? '' : sinceDay(Number(range));
    return stats.filter((row) => row.day >= from);
  }, [stats, range]);
  const days = useMemo(() => {
    if (range !== 'all') return Number(range);
    const first = stats.reduce((day, row) => (row.day < day ? row.day : day), sinceDay(7));
    return Math.max(7, Math.round((Date.parse(sinceDay(1)) - Date.parse(first)) / 86_400_000) + 1);
  }, [stats, range]);
  const tests = campaigns.flatMap((campaign) => {
    const pair = abPair(creatives.filter((creative) => creative.campaign_id === campaign.id));
    return pair ? [{ campaign, pair }] : [];
  });

  const ranges: [Range, string][] = [['7', t('ads.range7', '7 days')], ['30', t('ads.range30', '30 days')], ['all', t('ads.rangeAll', 'All')]];
  const controls = level !== 'tests' && controlSlot && createPortal(
    <div className="flex items-center gap-2">
      <ChipRow label={t('ads.period', 'Period')}>
        {ranges.map(([id, label]) => <MarketChip key={id} on={range === id} onClick={() => setRange(id)}>{label}</MarketChip>)}
      </ChipRow>
      <div className="ml-auto flex shrink-0 gap-2" role="group" aria-label={t('ads.showIn', 'Show amounts in')}>
        <MarketChip on={payWith === 'tokens'} onClick={() => setPayWith('tokens')}>{t('ads.tokensWord', 'Tokens')}</MarketChip>
        <MarketChip on={payWith === 'usd'} onClick={() => setPayWith('usd')}>$</MarketChip>
      </div>
    </div>, controlSlot);

  if (data.isLoading) return <PageSection className="h-60 animate-pulse"><span className="sr-only">{t('ads.loading')}</span></PageSection>;
  if (data.failed) return <AdsFailed retry={data.retry} />;
  if (!campaigns.length) {
    return <ShowEmpty object="megaphone" title={t('ads.noCampaigns')} action={<KitButton onClick={onNew}>{t('ads.newCampaign')}</KitButton>} />;
  }

  if (level === 'tests') {
    if (!abReady || !tests.length) {
      return <ShowEmpty small object="star" title={t('ads.noTests', 'No A/B tests yet')} body={abReady ? t('ads.noTestsBody', 'Add a second ad to a campaign, then turn its test on here.') : t('ads.testsSoon', 'A/B tests open shortly.')} />;
    }
    return (
      <>
        {controls}
        {tests.map(({ campaign, pair }) => {
          const rows = shown.filter((row) => row.campaign_id === campaign.id);
          const views = (id: string) => perDay(rows.filter((row) => row.creative_id === id), days, metricOf.views);
          const other = views(pair[1].id);
          return (
            <div key={campaign.id} data-page-bento className="ads-panel rounded-xl bg-zinc-900 p-3">
              <AbTestCard showName campaign={campaign} creatives={pair} stats={stats.filter((row) => row.campaign_id === campaign.id)} />
              {abState(campaign, pair).step !== 'off' && (
                <div className="mt-4">
                  <AdTrend name={t('ads.versionA', 'Version A')} otherName={t('ads.versionB', 'Version B')} points={views(pair[0].id).map((point, index) => ({ ...point, other: other[index].value }))} />
                  <p className="ads-muted text-white">{t('ads.trendKey', 'Views each day. Version A is solid, Version B is dashed.')}</p>
                </div>
              )}
            </div>
          );
        })}
      </>
    );
  }

  const totals = adTotals(shown);
  const tokens = payWith === 'tokens';
  const money = (usd: number) => (tokens ? formatCompact(Math.round(usd * TOKENS_PER_USD)) : formatUsd(usd));
  const names: Record<Metric, string> = { spend: t('ads.spentTile', 'Spent'), views: t('ads.viewsTile', 'Views'), clicks: t('ads.clicks') };
  const tiles: [Metric, ReactNode][] = [['spend', <AdMoney key="spend" usd={totals.spend} />], ['views', formatCompact(totals.views)], ['clicks', formatCompact(totals.clicks)]];
  const date = (value: string) => new Date(value).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' });
  const numbers = (sum: AdTotals) => (
    <>
      <td><AdMoney usd={sum.spend} /></td>
      <td>{formatCompact(sum.views)}</td>
      <td>{ctrText(sum)}</td>
    </>
  );
  const heads = level === 'sets' ? [t('ads.whoSees', 'Who sees it'), t('ads.dailyCap', 'Daily cap'), t('ads.schedule', 'Schedule')]
    : [names.spend, names.views, t('ads.ctr', 'CTR')];

  return (
    <>
      {controls}
      <div data-page-bento className="ads-strip rounded-xl bg-zinc-900 text-white">
        {tiles.map(([id, value]) => (
          <button key={id} type="button" aria-pressed={metric === id} onClick={() => setMetric(id)}>
            <span className="ads-muted">{names[id]}</span>
            <b>{value}</b>
          </button>
        ))}
      </div>
      <div data-page-bento className="ads-chart rounded-xl bg-zinc-900 p-3">
        <AdTrend fill name={names[metric]} points={perDay(shown, days, metricOf[metric])} format={metric === 'spend' ? money : formatCompact} />
      </div>
      <PageSection flush className="ads-table-box">
        <table className="ads-table text-white">
          <thead><tr><th>{level === 'ads' ? t('ads.adWord', 'Ad') : t('ads.campaignWord', 'Campaign')}</th>{heads.map((head) => <th key={head}>{head}</th>)}</tr></thead>
          <tbody>
            {level === 'ads' ? creatives.map((creative) => {
              const campaign = campaigns.find((row) => row.id === creative.campaign_id);
              return (
                <tr key={creative.id}>
                  <th scope="row">
                    <button type="button" className="ads-card-top" onClick={() => onOpen(creative.campaign_id)}>
                      <AdPicture creative={creative} />
                      <span className="min-w-0"><span className="ads-cut ads-strong">{creative.headline || campaign?.name}</span><span className="ads-muted ads-cut">{campaign?.name}</span></span>
                    </button>
                  </th>
                  {numbers(adTotals(shown.filter((row) => row.creative_id === creative.id)))}
                </tr>
              );
            }) : campaigns.map((campaign) => (
              <tr key={campaign.id}>
                <th scope="row">
                  <button type="button" className="ads-card-top" onClick={() => onOpen(campaign.id)}>
                    <AdPicture creative={creatives.find((creative) => creative.campaign_id === campaign.id)} />
                    <span className="min-w-0">
                      <span className="ads-cut ads-strong">{campaign.name}</span>
                      <span className="ads-muted ads-cut">{CAMPAIGN_STATUS_LABELS[campaign.status]}{campaign.ab_test && ` · ${t('ads.abTest', 'A/B test')}`}</span>
                    </span>
                  </button>
                </th>
                {level === 'campaigns' ? numbers(adTotals(shown.filter((row) => row.campaign_id === campaign.id))) : (
                  <>
                    <td className="ads-wrap">{targetingLines(t, campaign.targeting || {}).join(', ') || t('ads.everyone', 'Everyone')}</td>
                    <td><AdMoney usd={campaign.daily_budget_usd} /><span className="ads-muted block">{t('ads.perPerson', { defaultValue: '{{amount}} a day each', amount: campaign.frequency_cap })}</span></td>
                    <td className="ads-wrap">{date(campaign.start_at)}{campaign.end_at && ` - ${date(campaign.end_at)}`}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </PageSection>
      <div className="ads-inset"><KitButton variant="quiet" disabled={!shown.length} onClick={() => download(`riftn-ads-${sinceDay(1)}.csv`, reportCsv(campaigns, creatives, shown))}>
        <Download className="size-4" aria-hidden />{t('ads.downloadReport', 'Download report')}
      </KitButton></div>
    </>
  );
}
