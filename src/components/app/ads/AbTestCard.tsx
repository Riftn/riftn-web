/** A campaign's two versions side by side, and how the test stands. */
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/switch';
import { useAbTestsReady, useUpdateCampaign } from '@/hooks/use-ads';
import { AB_TEST_DAYS, abPair, abState, adTotals, ctrText } from '@/lib/ads/manager';
import { formatCompact, type AdCampaign, type AdCreative, type AdDailyStat } from '@/lib/ads/povr';
import { AdPicture } from './AdPicture';
import { countWord } from '@/lib/count-word';
import './ads-manager.css';

export function AbTestCard({ campaign, creatives, stats, showName }: {
  campaign: AdCampaign;
  creatives: readonly AdCreative[];
  stats: readonly AdDailyStat[];
  showName?: boolean;
}) {
  const { t } = useTranslation();
  const ready = useAbTestsReady();
  const update = useUpdateCampaign();
  const pair = abPair(creatives);
  if (!ready || !pair) return null;
  const state = abState(campaign, pair);
  const names = [t('ads.versionA', 'Version A'), t('ads.versionB', 'Version B')];
  const note = state.step === 'running' ? t('ads.testDay', { defaultValue: 'Day {{day}} of {{days}}. Then the winner gets all the budget.', day: state.day, days: AB_TEST_DAYS })
    : state.step === 'won' ? t('ads.testWon', { defaultValue: '{{version}} won and gets all the budget.', version: names[state.winner] })
      : state.step === 'waiting' ? t('ads.testWaiting', 'The test starts with the first views.')
        : t('ads.winnerHint', 'After 3 days the winner gets all the budget.');
  return (
    <div className="ads-test text-white">
      <label className="ads-between">
        <span className="ads-strong">{showName ? campaign.name : t('ads.testTwo', 'Test two versions')}</span>
        <Switch
          checked={state.step !== 'off'} disabled={update.isPending} aria-label={t('ads.testTwo', 'Test two versions')}
          onCheckedChange={(ab_test) => update.mutate({ id: campaign.id, ab_test })}
        />
      </label>
      <div className="ads-pair">
        {pair.map((creative, index) => {
          const totals = adTotals(stats.filter((row) => row.creative_id === creative.id));
          const share = state.step === 'won' ? (state.winner === index ? '100%' : '0%') : '50%';
          return (
            <div key={creative.id} className="min-w-0" data-dim={(state.step === 'won' && state.winner !== index) || undefined}>
              <AdPicture creative={creative} wide />
              <p className="ads-version">{names[index]}{state.step !== 'off' && ` · ${share}`}</p>
              <p className="ads-muted ads-cut">{creative.headline}</p>
              <p className="ads-muted">{formatCompact(totals.views)} {countWord(t('ads.viewsWord', 'views'), totals.views)} · {ctrText(totals)}</p>
            </div>
          );
        })}
      </div>
      <p className="ads-muted">{note}</p>
    </div>
  );
}
