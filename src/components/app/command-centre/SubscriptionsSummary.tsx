import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useMySubscriptions, useCreatorPlans } from '@/hooks/use-subscriptions';
import { isLiveSubscription, monthlySpend } from '@/lib/api/dehub';
import { useTokenPrices } from '@/hooks/use-token-prices';
import { formatCount } from '@/lib/format-count';
import { PageSection } from '@/components/app/page-kit/PageKit';
import { LoadFailed } from '@/components/app/LoadFailed';

/** What you pay for and what you sell, one line each. Someone with neither sees nothing. */
export function SubscriptionsSummary() {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress } = useAuth();
  const { subscriptions, isLoading: subsLoading, isLoadingError: subsFailed, refetch: refetchSubs } = useMySubscriptions();
  const { plans, isLoading: plansLoading } = useCreatorPlans(walletAddress || undefined);
  const { data: tokenPrices = {} } = useTokenPrices();

  if (!isAuthenticated || subsLoading || plansLoading) return null;

  const active = subscriptions.filter(isLiveSubscription);
  const spend = monthlySpend(active, Number(tokenPrices.DHB));
  const failed = subsFailed && !subscriptions.length;
  const rows = [
    active.length > 0 && { label: t('commandCentre.active'), value: formatCount(active.length) },
    spend > 0 && { label: t('commandCentre.estMonthlySpend'), value: `${spend.toLocaleString(undefined, { maximumFractionDigits: 2 })} USD` },
    plans.length > 0 && { label: t('copy.dfe8b2f0de26', { defaultValue: 'Plans' }), value: formatCount(plans.length) },
  ].filter(Boolean);

  if (!failed && !rows.length) return null;

  return (
    <PageSection title={t('commandCentre.subscriptionsSummary')}>
      {failed ? (
        <LoadFailed size="section" onRetry={refetchSubs} />
      ) : (
        <dl className="divide-y divide-white/10">
          {rows.map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <dt className="text-sm text-zinc-400">{label}</dt>
              <dd className="text-sm font-semibold tabular-nums text-white">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </PageSection>
  );
}
