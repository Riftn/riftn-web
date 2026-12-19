import { useTranslation as _useCopy } from 'react-i18next';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Rocket } from 'lucide-react';
import Wallet from "@/components/ui/cut-icons/wallet";

import Plus from "@/components/ui/cut-icons/add";

import { Button } from '@/components/ui/button';
import { AdTopUpModal } from '@/components/app/ads/AdTopUpModal';
import { useAdAccount, useAdCampaigns } from '@/hooks/use-ads';
import { CAMPAIGN_STATUS_LABELS, formatUsd, type AdCampaign } from '@/lib/ads/povr';
import { cn } from '@/lib/utils';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-500/15 text-emerald-500',
  pending_review: 'bg-yellow-500/15 text-yellow-500',
  paused: 'bg-zinc-500/15 text-muted-foreground',
  draft: 'bg-foreground/10 text-muted-foreground',
  rejected: 'bg-red-500/15 text-red-500',
  completed: 'bg-blue-500/15 text-blue-400',
  archived: 'bg-foreground/5 text-muted-foreground',
};

export function StatusPill({ status }: { status: AdCampaign['status'] }) {
  return (
    <span className={cn('px-2 py-0.5 rounded-full text-[11px] font-medium', STATUS_STYLES[status] || STATUS_STYLES.draft)}>
      {CAMPAIGN_STATUS_LABELS[status] ?? status}
    </span>
  );
}

interface AdsOverviewTabProps {
  onOpenCampaign: (id: string) => void;
  onNewCampaign: () => void;
  onGoBilling: () => void;
  dashboard: ReactNode;
}

export function AdsOverviewTab({ onOpenCampaign, onNewCampaign, onGoBilling, dashboard }: AdsOverviewTabProps) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { data: account, isLoading: loadingAccount } = useAdAccount();
  const { data: campaigns = [], isLoading } = useAdCampaigns();
  const [topUpOpen, setTopUpOpen] = useState(false);

  // An unfunded account is not an error anywhere — ads-serve just skips its
  // campaigns — so the portal has to be the thing that says it out loud.
  const waitingOnMoney = campaigns.filter((c) => c.status === 'active' || c.status === 'pending_review');
  const unfunded = !loadingAccount && Number(account?.balance_usd ?? 0) <= 0 && waitingOnMoney.length > 0;
  const suggestedUsd = waitingOnMoney.length
    ? Math.max(25, Math.ceil(Math.min(...waitingOnMoney.map((c) => Number(c.daily_budget_usd) || 25))))
    : 25;

  const recent = campaigns.slice(0, 5);

  return (
    <div className="space-y-4">
      {unfunded && (
        <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/10 p-4 flex flex-col items-stretch gap-3">
          <div className="flex items-center gap-2.5">
            <Wallet className="w-4 h-4 text-yellow-500 shrink-0" />
            <div>
              <p className="text-sm font-medium text-yellow-500">
                {t('ads.notServingCount', { count: waitingOnMoney.length })}
              </p>
              <p className="text-xs text-muted-foreground">{_copy("copy.1f74d6b9d9eb", { defaultValue: "Ads only serve while the balance is above $0. Top up and delivery starts on the next request." })}</p>
            </div>
          </div>
          <Button variant="glass" size="sm" className="w-full" onClick={() => setTopUpOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />{_copy("copy.dacfd4686c02", { defaultValue: " Top up" })}</Button>
        </div>
      )}

      {dashboard}
      <div className="grid gap-3">
        <button
          type="button"
          onClick={onGoBilling}
          className="rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4 text-left hover:bg-foreground/[0.06] transition-colors"
        >
          <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Wallet className="w-3.5 h-3.5" /> {t('ads.balance')}</div>
          <p className="text-xl font-bold text-foreground">{formatUsd(account?.balance_usd)}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">{t('ads.topUp')}</p>
        </button>
      </div>

      {/* Recent campaigns */}
      <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.03] p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-foreground">{t('ads.campaigns')}</p>
          <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground" onClick={onNewCampaign}>
            <Plus className="w-4 h-4 mr-1" />{_copy("copy.c80638f5f901", { defaultValue: " New" })}</Button>
        </div>
        {isLoading ? (
          <p className="text-sm text-muted-foreground py-4 text-center">{t('ads.loading')}</p>
        ) : recent.length === 0 ? (
          <div className="text-center py-8 space-y-3">
            <Rocket className="w-7 h-7 text-muted-foreground mx-auto" />
            <p className="text-sm text-muted-foreground">{t('ads.noCampaignsYet')}</p>
            <Button variant="glass" size="sm" onClick={onNewCampaign}>
              <Plus className="w-4 h-4 mr-1" />{_copy("copy.4b0bd5e5b077", { defaultValue: " Create campaign" })}</Button>
          </div>
        ) : (
          <div className="space-y-2">
            {recent.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onOpenCampaign(c.id)}
                className="w-full flex items-center justify-between gap-3 rounded-xl border border-foreground/10 px-3.5 py-3 hover:bg-foreground/5 transition-colors text-left"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatUsd(c.spent_usd)} / {formatUsd(c.total_budget_usd)}{_copy("copy.c76418035cab", { defaultValue: " spent" })}</p>
                </div>
                <StatusPill status={c.status} />
              </button>
            ))}
          </div>
        )}
      </div>

      <AdTopUpModal open={topUpOpen} onOpenChange={setTopUpOpen} suggestedUsd={suggestedUsd} />
    </div>
  );
}
