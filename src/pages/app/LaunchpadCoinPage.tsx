import { useTranslation as _useCopy } from 'react-i18next';
import { tokenLabel } from '@/lib/token-label';
import { useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { getLaunchpadBase } from '@/lib/launchpad/base-path';
import { SEOHead } from '@/components/SEOHead';
import { Rocket } from 'lucide-react';
import { useLaunchpadToken } from '@/hooks/use-launchpad-tokens';
import { useLaunchpadTrades } from '@/hooks/use-launchpad-trades';
import { TradePanel } from '@/components/app/launchpad/TradePanel';
import { BondingCurveProgress } from '@/components/app/launchpad/BondingCurveProgress';
import { FeeBreakdown } from '@/components/app/launchpad/FeeBreakdown';
import { PageBody, PageEmpty, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { formatCount } from '@/lib/format-count';
import { PersonName } from '@/components/app/person/PersonName';
import { usePersonName } from '@/hooks/use-person-name';
import { LoadFailed } from '@/components/app/LoadFailed';

/** Curve type and status are database slugs; the panel wants the reader's language. */
const CURVE_KEYS: Record<string, string> = {
  standard: 'launchpad.curveStandard',
  fair: 'launchpad.curveFair',
  stealth: 'launchpad.curveStealth',
};
const STATUS_KEYS: Record<string, string> = {
  graduating: 'launchpad.statusGraduating',
  graduated: 'launchpad.statusGraduated',
};

function fmtUsd(n: number) {
  if (n >= 1_000_000) return `$${(n/1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n/1_000).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

export default function LaunchpadCoinPage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { mintId } = useParams<{ mintId: string }>();
  const location = useLocation();
  const base = getLaunchpadBase(location.pathname);
  const { data: token, isLoading, isError, refetch } = useLaunchpadToken(mintId);
  const { data: trades = [], isLoading: tradesLoading, isError: tradesFailed, refetch: refetchTrades } = useLaunchpadTrades(mintId);
  const creatorName = usePersonName(token?.creator_address);

  const island = (
    <PageIsland back backFallback={base} className="max-w-6xl mx-auto" icon={<Rocket className="h-6 w-6 text-white" />} title={token?.name ?? t('launchpad.srHeading')} />
  );
  if (!token) return (
    <div className="min-h-screen">
      {island}
      <PageBody className="max-w-6xl mx-auto">
        {isLoading ? (
          <div aria-hidden data-kit-flat-skip className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_340px]">
            <div className="space-y-3">
              <PageSection as="div">
                <div className="flex items-center gap-4">
                  <div className="theme-skeleton h-16 w-16 shrink-0 animate-pulse rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="theme-skeleton h-4 w-2/5 animate-pulse rounded" />
                    <div className="theme-skeleton h-3 w-1/4 animate-pulse rounded" />
                  </div>
                </div>
                <div className="mt-3 flex h-7 items-end border-t border-white/10"><div className="theme-skeleton h-3 w-3/5 animate-pulse rounded" /></div>
              </PageSection>
              <PageSection as="div"><div className="theme-skeleton h-56 animate-pulse rounded-lg" /></PageSection>
            </div>
            <PageSection as="div" className="h-64"><div className="theme-skeleton h-full animate-pulse rounded-lg" /></PageSection>
          </div>
        ) : isError ? (
          <PageSection><LoadFailed onRetry={refetch} size="section" icon="market" /></PageSection>
        ) : (
          <PageEmpty icon="search" title={t('launchpad.coinNotFound')} />
        )}
      </PageBody>
    </div>
  );

  const target = Number(token.graduation_target_usd) || 42000;
  // Chart scale — computed once, not per bar (the old inline version spread
  // the whole trades array inside every bar's style calculation).
  const maxTradePrice = Math.max(...trades.map(x => Number(x.price_per_token)), 1e-9);

  return (
    <div className="min-h-screen">
      <SEOHead
        title={_copy("copy.504ef1fa2003", { defaultValue: "${{value1}} {{value2}}: Launchpad", value1: token.symbol, value2: token.name })}
        description={t('launchpad.coinSeoDescription', { symbol: token.symbol })}
        noindex
      />
      {island}
      <PageBody className="max-w-6xl mx-auto">
        <div data-kit-flat-skip className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-3">
            <PageSection as="div">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-xl overflow-hidden border border-white/10 bg-white/5 shrink-0">
                  {token.image_url
                    ? <img src={token.image_url} alt={token.symbol} className="h-full w-full object-cover" />
                    : <div className="h-full w-full flex items-center justify-center text-white/60 font-bold">{token.symbol.slice(0,2)}</div>}
                </div>
                <div className="flex-1 min-w-0">
                  <h1 className="text-white text-xl md:text-2xl font-bold truncate">{token.name} <span className="text-white/50 text-sm uppercase">${token.symbol}</span></h1>
                  <div className="text-white/60 text-xs mt-0.5">{t('launchpad.byCreator', { creator: creatorName })} · {token.chain_id === 8453 ? 'Base' : 'BNB'}</div>
                </div>
                <BondingCurveProgress progressBps={token.progress_bps} size={64} />
              </div>

              <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs text-white/70">
                <span>{t('launchpad.mcapToGraduation', { current: fmtUsd(token.market_cap_usd), target: fmtUsd(target) })}</span>
                {STATUS_KEYS[token.status] && <span className="shrink-0 text-white">{t(STATUS_KEYS[token.status])}</span>}
              </div>
            </PageSection>

            {trades.length > 0 && <PageSection as="div" className="flex h-64 items-end gap-1 text-white">
              {trades.slice().reverse().slice(-40).map((trade, i) => (
                <div key={trade.id} data-keep-square className="flex-1 bg-current rounded-sm" style={{
                  height: `${Math.max(4, Math.min(100, (Number(trade.price_per_token) / maxTradePrice) * 100))}%`,
                  opacity: 0.25 + (i / 40) * 0.4,
                }} />
              ))}
            </PageSection>}

            {token.description && <PageSection as="div" className="text-sm text-white/80">{token.description}</PageSection>}

            <PageSection title={t('launchpad.recentTrades')} flush>
              <div className="max-h-80 divide-y divide-white/10 overflow-y-auto">
                {tradesFailed && !trades.length && <LoadFailed onRetry={refetchTrades} />}
                {trades.length === 0 && !tradesLoading && !tradesFailed && <div className="px-4 pb-4 text-sm text-white/60">{t('launchpad.noTrades')}</div>}
                {/* Named `trade`, not `t` — the row now translates its own side
                    label, and `t` here is the translator. */}
                {trades.map(trade => (
                  <div key={trade.id} className="grid grid-cols-[auto_1fr_auto_auto] gap-3 px-4 py-2.5 text-xs">
                    <span className={trade.side === 'buy' ? 'text-white' : 'text-white/60'}>{t(trade.side === 'buy' ? 'launchpad.sideBuy' : 'launchpad.sideSell')}</span>
                    <span className="truncate text-white/70"><PersonName address={trade.trader_address} /></span>
                    <span className="text-white tabular-nums text-right">{Number(trade.dhb_in).toFixed(2)} <DhbCoin /></span>
                    <span className="text-white/50 tabular-nums text-right">{new Date(trade.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                  </div>
                ))}
              </div>
            </PageSection>
          </div>

          {/* Right: trade + meta */}
          <div className="space-y-3">
            <TradePanel token={token} />
            <PageSection as="div" className="space-y-2 text-sm">
              <Row k={t('launchpad.marketCap')} v={fmtUsd(token.market_cap_usd)} />
              <Row k={t('launchpad.volume24h')} v={fmtUsd(token.volume_24h)} />
              <Row k={t('launchpad.supplySold')} v={formatCount(Math.floor(Number(token.supply_sold)))} />
              <Row k={t('launchpad.curve')} v={t(CURVE_KEYS[(token as unknown as { curve_type?: string }).curve_type ?? 'standard'] ?? 'launchpad.curveStandard')} />
              <Row k={t('launchpad.pair')} v={tokenLabel()} />
            </PageSection>
            <FeeBreakdown />
          </div>
        </div>
      </PageBody>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between"><span className="text-white/50">{k}</span><span className="text-white capitalize">{v}</span></div>;
}
