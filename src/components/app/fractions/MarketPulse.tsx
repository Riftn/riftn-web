/**
 * The Activity tab's numbers: six plain questions about real fraction sales
 * (see lib/market-pulse), for a period you pick, with the change against the
 * period just before.
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { FadeRow } from '@/components/ui/fade-row';
import { formatCount } from '@/lib/format-count';
import { getCommunityOwnership } from '@/lib/api/dehub/fraction-history';
import {
  PULSE_PERIODS, marketPulse, type PulseListing, type PulsePeriod, type PulseTrade,
} from '@/lib/market-pulse';

function useMarketPulseData() {
  return useQuery({
    queryKey: ['market-pulse'],
    queryFn: async () => {
      const [trades, listings] = await Promise.all([
        supabase
          .from('fraction_trades')
          .select('token_id,seller_address,buyer_address,quantity,price_per_fraction,status,created_at,listing_id')
          .eq('status', 'settled')
          .order('created_at', { ascending: false })
          .limit(5000),
        supabase
          .from('fraction_listings')
          .select('id,token_id,seller_address,creator_address,quantity,filled_quantity,updated_at')
          .limit(5000),
      ]);
      if (trades.error) throw trades.error;
      if (listings.error) throw listings.error;
      return { trades: (trades.data || []) as PulseTrade[], listings: (listings.data || []) as PulseListing[] };
    },
    staleTime: 60_000,
  });
}

/** What fans hold today. It has no period, so it sits under the sales numbers. */
function CommunityOwned() {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: ['community-ownership'], queryFn: getCommunityOwnership, staleTime: 10 * 60_000 });
  if (!data) return null;
  const stats = [
    { key: 'community', value: `${data.percent}%` },
    { key: 'communityFractions', value: formatCount(data.fractions) },
    { key: 'communityOwners', value: formatCount(data.owners) },
    { key: 'communityCreators', value: formatCount(data.creators) },
  ];
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/[0.06] pt-3 sm:grid-cols-4" data-community-owned>
      {stats.map((s) => (
        <div key={s.key} className="min-w-0">
          <span className="block truncate text-xs text-white/70">{t(`fractions.pulse.${s.key}`)}</span>
          <span className="mt-1 block text-lg font-semibold text-white tabular-nums">{s.value}</span>
        </div>
      ))}
    </div>
  );
}

export function MarketPulse() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<PulsePeriod>('7d');
  const { data, isLoading } = useMarketPulseData();
  const stats = useMemo(
    () => (data ? marketPulse(data.trades, data.listings, period) : null),
    [data, period],
  );
  // The six numbers sit on top of the feed: hold their space while they load.
  if (!stats) return isLoading ? (
    <div className="space-y-2.5" aria-hidden="true">
      <div className="theme-skeleton h-7 w-64 max-w-full rounded-full" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1 sm:grid-cols-3">
        {PULSE_PERIODS.map((p) => <div key={p} className="flex h-12 flex-col justify-between"><div className="theme-skeleton h-3 w-20 rounded" /><div className="theme-skeleton h-6 w-14 rounded" /></div>)}
      </div>
    </div>
  ) : null;

  return (
    <section className="space-y-2.5" data-market-pulse>
      <FadeRow className="flex gap-1.5 overflow-x-auto no-scrollbar" role="tablist">
        {PULSE_PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={p === period}
            onClick={() => setPeriod(p)}
            className={cn(
              'h-7 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors',
              p === period ? 'bg-white text-black' : 'bg-white/[0.06] text-white/60 hover:text-white',
            )}
          >
            {t(`fractions.pulse.period_${p}`)}
          </button>
        ))}
      </FadeRow>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.key} className="min-w-0">
            <span className="block truncate text-xs text-white/70">{t(`fractions.pulse.${s.key}`)}</span>
            <span className="mt-1 flex items-baseline gap-2">
              <span className="text-lg font-semibold text-white tabular-nums">{formatCount(s.value)}</span>
              {s.change?.kind === 'new' ? (
                <span className="text-[11px] font-medium text-white/50">{t('fractions.pulse.new')}</span>
              ) : s.change && s.change.kind !== 'same' ? (
                <span className={cn('flex items-center text-[11px] font-medium tabular-nums', s.change.kind === 'up' ? 'text-emerald-400' : 'text-red-400')}>
                  {s.change.kind === 'up' ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
                  {s.change.pct}%
                </span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
      <CommunityOwned />
    </section>
  );
}
