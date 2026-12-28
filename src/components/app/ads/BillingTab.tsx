import { shortDay } from '@/lib/short-date';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * BillingTab
 * ==========
 * Advertiser wallet: prepaid USD balance (funded by verified on-chain DHB
 * transfers), lifetime totals, DHB top-up entry point, a manual
 * "credit a transaction" recovery input, and the full payment ledger.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';
import { ArrowDownToLine, Loader2 } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";
import ExternalLink from "@/components/ui/cut-icons/open-externally";

import Plus from "@/components/ui/cut-icons/add";

import { KitButton } from '@/components/app/page-kit/PageKit';
import { Input } from '@/components/ui/input';
import { useAdAccount, useAdPayments, useTopUpCredit } from '@/hooks/use-ads';
import { AdTopUpModal } from '@/components/app/ads/AdTopUpModal';
import { formatCompact, formatUsd } from '@/lib/ads/povr';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { LoadFailed } from '@/components/app/LoadFailed';

const EXPLORERS: Record<string, string> = {
  Base: 'https://basescan.org/tx/',
  BNB: 'https://bscscan.com/tx/',
};

export function BillingTab() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { data: account } = useAdAccount();
  const { data: payments = [], isLoading, isLoadingError, refetch } = useAdPayments();
  const topUp = useTopUpCredit();
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [manualHash, setManualHash] = useSurfaceDraft("components/app/ads/BillingTab.tsx:manualHash", '');

  return (
    <div className="space-y-3 text-white">
      {/* Balance card */}
      <div data-page-bento className="rounded-xl bg-zinc-900 p-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 text-zinc-400 text-xs mb-1">
              <Wallet className="w-3.5 h-3.5" />{_copy("copy.0ba9edde1a98", { defaultValue: " Ads balance" })}</div>
            <p className="text-[26px] font-bold leading-tight text-white">{formatUsd(account?.balance_usd)}</p>
            <p className="text-xs text-zinc-400 mt-1">{_copy("copy.bd18f70caac4", { defaultValue: "Deposited " })}{formatUsd(account?.total_deposited_usd)}{_copy("copy.c9aed7193ddf", { defaultValue: " · Spent " })}{formatUsd(account?.total_spent_usd)}
            </p>
          </div>
          <KitButton onClick={() => setTopUpOpen(true)}>
            <Plus className="w-4 h-4" /> {t('ads.addToBalance', 'Add to your ads')}
          </KitButton>
        </div>
      </div>

      {/* Manual credit recovery */}
      <div data-page-bento className="rounded-xl bg-zinc-900 p-4">
        <p className="text-sm font-semibold text-white mb-1">{t('ads.creditATransaction')}</p>
        <p className="text-xs text-zinc-400 mb-3">
          {t('ads.sentTokensNotCredited')}
        </p>
        <div className="flex gap-2">
          <Input
            placeholder={_copy("copy.564fb0c997ad", { defaultValue: "0x… transaction hash" })}
            value={manualHash}
            onChange={(e) => setManualHash(e.target.value)}
            className="font-mono text-xs"
          />
          <KitButton
            variant="quiet"
            aria-label={t('ads.creditATransaction')}
            disabled={!/^0x[a-fA-F0-9]{64}$/.test(manualHash.trim()) || topUp.isPending}
            onClick={() => topUp.mutate(manualHash.trim(), { onSuccess: () => setManualHash.complete(manualHash, '') })}
          >
            {topUp.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowDownToLine className="w-4 h-4" />}
          </KitButton>
        </div>
      </div>

      {/* Payment history */}
      <div data-page-bento className="rounded-xl bg-zinc-900 p-4">
        <p className="text-sm font-semibold text-white mb-1">{t('ads.paymentHistory')}</p>
        {isLoading ? (
          <PageRowsLoading rows={3} bare label={t('ads.loading')} className="py-3" />
        ) : isLoadingError && !payments.length ? (
          <LoadFailed onRetry={refetch} />
        ) : payments.length === 0 ? (
          <p className="text-sm text-zinc-400 py-4 text-center">{t('ads.noTopUpsYet')}</p>
        ) : (
          <div>
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 border-b border-white/10 py-2.5 last:border-b-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">+{formatUsd(p.usd_value)}</p>
                  <p className="text-xs text-zinc-400">
                    {formatCompact(Number(p.dhb_amount))} <DhbCoin /> · {p.chain === 'App' ? t('ads.fromApp', 'Riftn balance') : p.chain} · {shortDay(p.created_at)}
                  </p>
                </div>
                {p.chain !== 'App' && <a
                  href={`${EXPLORERS[p.chain] ?? EXPLORERS.Base}${p.tx_hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-zinc-400 hover:text-white transition-colors shrink-0"
                  aria-label={t('ads.viewTransaction')}
                >
                  <ExternalLink className="w-4 h-4" />
                </a>}
              </div>
            ))}
          </div>
        )}
      </div>

      <AdTopUpModal open={topUpOpen} onOpenChange={setTopUpOpen} />
    </div>
  );
}
