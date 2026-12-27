import { useTranslation as _useCopy } from 'react-i18next';
import { PageEmpty } from '@/components/app/page-kit/PageKit';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * CampaignDetail
 * ==============
 * One campaign: status lifecycle actions
 * (submit / withdraw / pause / resume / archive / delete), real analytics
 * (daily chart, per-tier POVR breakdown), budget & targeting editing, and
 * creative management (add / delete — edits re-enter moderation via the DB
 * guard trigger).
 */

import { useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Loader2, Rocket, Archive, PencilLine, AlertTriangle, ImageIcon, Film, Type } from "lucide-react";
import Trash2 from "@/components/ui/cut-icons/delete";
import Upload from "@/components/ui/cut-icons/upload";
import Wallet from "@/components/ui/cut-icons/wallet";

import Pause from "@/components/ui/cut-icons/pause";
import Play from "@/components/ui/cut-icons/play";
import Plus from "@/components/ui/cut-icons/add";

import { toast } from 'sonner';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import {
  useAdAccount, useAdCampaign, useAdCreatives, useCampaignStats,
  useCreateCreative, useDeleteCampaign, useDeleteCreative, useUpdateCampaign,
  uploadAdArt,
} from '@/hooks/use-ads';
import { AdTopUpModal } from '@/components/app/ads/AdTopUpModal';
import { StatusPill } from '@/components/app/ads/StatusPill';
import { AdTrend } from '@/components/app/ads/AdTrend';
import { perDay, sinceDay, stillOwed, type AdArt } from '@/lib/ads/manager';
import { AbTestCard } from '@/components/app/ads/AbTestCard';
import { rememberPendingAd } from '@/lib/ads/pending-ad';
import { AdSizes } from '@/components/app/ads/AdSizes';
import { FieldError } from '@/components/app/ads/FieldError';
import { adLink, mediaFits } from '@/lib/ads/ad-media';
import { TargetingEditor } from '@/components/app/ads/TargetingEditor';
import { askConfirm } from '@/lib/ask';
import { SponsoredAdCard } from '@/components/app/cards/SponsoredAdCard';
import {
  formatCompact, formatUsd, tierLabel,
  type AdCreative, type AdTargeting, type CreativeKind, type ServedAd,
} from '@/lib/ads/povr';
import { LoadFailed } from '@/components/app/LoadFailed';

// ---------------------------------------------------------------------------
// Campaign detail
// ---------------------------------------------------------------------------

export function CampaignDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { data: campaign, isLoading, isError, refetch } = useAdCampaign(id);
  const { data: creatives = [], isLoading: creativesLoading, isError: creativesFailed, refetch: refetchCreatives } = useAdCreatives(id);
  const { data: stats = [] } = useCampaignStats(id);
  const { data: account, isLoading: loadingAccount } = useAdAccount();
  const updateCampaign = useUpdateCampaign();
  const deleteCampaign = useDeleteCampaign();
  const [editingTargeting, setEditingTargeting] = useState(false);
  const [targetingDraft, setTargetingDraft] = useState<AdTargeting | null>(null);
  const [addingCreative, setAddingCreative] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  /** Status change parked behind a top-up: applied as soon as money lands. */
  const [pendingStatus, setPendingStatus] = useState<{ status: string; message: string } | null>(null);

  const balanceUsd = Number(account?.balance_usd ?? 0);
  // Unknown is not the same as empty — a still-loading account must not make a
  // funded advertiser's buttons say "Fund &".
  const unfunded = !loadingAccount && balanceUsd <= 0;

  const totals = useMemo(() => {
    let impressions = 0, clicks = 0, spend = 0;
    const byTier: Record<string, { impressions: number; clicks: number; spend: number }> = {};
    for (const s of stats) {
      impressions += s.impressions;
      clicks += s.clicks;
      spend += Number(s.spend_usd);
      for (const [tier, v] of Object.entries(s.by_tier || {})) {
        const agg = byTier[tier] ?? { impressions: 0, clicks: 0, spend: 0 };
        agg.impressions += v.impressions ?? 0;
        agg.clicks += v.clicks ?? 0;
        agg.spend += Number(v.spend ?? 0);
        byTier[tier] = agg;
      }
    }
    return { impressions, clicks, spend, ctr: impressions ? (clicks / impressions) * 100 : 0, byTier };
  }, [stats]);

  // A campaign can run several ads, so each day adds up its ads.
  const trend = useMemo(() => {
    if (!stats.length) return [];
    const days = Math.round((Date.parse(sinceDay(1)) - Date.parse(stats[0].day)) / 86_400_000) + 1;
    return perDay(stats, Math.max(2, days), (row) => row.impressions);
  }, [stats]);

  if (isLoading || !campaign) {
    return (
      isLoading
        ? <PageRowsLoading rows={5} className="py-3" />
        : isError ? <LoadFailed onRetry={refetch} size="section" />
        : <PageEmpty icon="ads" title={t('ads.campaignNotFound')} />
    );
  }

  const suggestedUsd = stillOwed(campaign, balanceUsd);
  const setStatus = (status: string, successMsg: string) =>
    updateCampaign.mutate({ id, status }, { onSuccess: () => toast.success(successMsg) });

  /**
   * Anything that puts a campaign back on the road to serving needs money
   * behind it — ads-serve drops every candidate whose advertiser balance is
   * zero, without telling anyone. Rather than let that happen quietly, the
   * top-up opens here and the status change goes through the moment it clears.
   */
  const setStatusFunded = (status: string, successMsg: string) => {
    if (unfunded) {
      setPendingStatus({ status, message: successMsg });
      rememberPendingAd({ id, status, usd: suggestedUsd });
      setTopUpOpen(true);
      return;
    }
    setStatus(status, successMsg);
  };

  const actions: Array<{ label: string; icon: typeof Play; onClick: () => void; danger?: boolean }> = [];
  if (campaign.status === 'draft') {
    actions.push({
      label: unfunded ? t('ads.fundAndSubmit') : t('ads.submitForReview'),
      icon: unfunded ? Wallet : Rocket,
      onClick: () => setStatusFunded('pending_review', t('ads.submittedForReviewToast')),
    });
    actions.push({
      label: _copy("copy.e2d0a54968ea", { defaultValue: "Delete" }), icon: Trash2, danger: true,
      onClick: () => deleteCampaign.mutate(id, { onSuccess: () => { toast.success(t('ads.draftDeleted')); onBack(); } }),
    });
  }
  if (campaign.status === 'pending_review') {
    actions.push({ label: t('ads.withdrawToDraft'), icon: PencilLine, onClick: () => setStatus('draft', t('ads.movedBackToDraft')) });
  }
  if (campaign.status === 'rejected') {
    actions.push({
      label: unfunded ? t('ads.fundAndResubmit') : t('ads.resubmit'),
      icon: unfunded ? Wallet : Rocket,
      onClick: () => setStatusFunded('pending_review', t('ads.resubmittedForReview')),
    });
  }
  if (campaign.status === 'active') {
    actions.push({ label: _copy("copy.858e4ba7a29f", { defaultValue: "Pause" }), icon: Pause, onClick: () => setStatus('paused', t('ads.campaignPaused')) });
  }
  if (campaign.status === 'paused') {
    actions.push({
      label: unfunded ? t('ads.fundAndResume') : t('ads.resume'),
      icon: unfunded ? Wallet : Play,
      onClick: () => setStatusFunded('active', t('ads.campaignResumed')),
    });
    actions.push({ label: _copy("copy.66f4804ee23d", { defaultValue: "Archive" }), icon: Archive, onClick: () => setStatus('archived', t('ads.campaignArchived')) });
  }
  if (campaign.status === 'completed') {
    actions.push({ label: _copy("copy.66f4804ee23d", { defaultValue: "Archive" }), icon: Archive, onClick: () => setStatus('archived', t('ads.campaignArchived')) });
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2 min-w-0">
          <Button data-swipe-back variant="ghost" size="icon" className="shrink-0 text-muted-foreground" onClick={onBack} aria-label={t('ads.back')}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-foreground truncate">{campaign.name}</h2>
              <StatusPill status={campaign.status} />
            </div>
            <p className="text-xs text-muted-foreground capitalize">{campaign.objective}{_copy("copy.69db30741f9c", { defaultValue: " · cap " })}{campaign.frequency_cap}{_copy("copy.ea30d1c554b8", { defaultValue: "/day" })}</p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {actions.map((a) => (
            <Button
              key={a.label}
              size="sm"
              variant={a.danger ? 'destructive' : 'glass'}
              disabled={updateCampaign.isPending || deleteCampaign.isPending}
              onClick={a.onClick}
            >
              <a.icon className="w-3.5 h-3.5 mr-1.5" /> {a.label}
            </Button>
          ))}
        </div>
      </div>

      {campaign.status === 'rejected' && campaign.review_note && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {campaign.review_note}
        </div>
      )}

      {/* An approved campaign on an empty balance is simply skipped by the ad
          server. Say so where the advertiser is looking at it. */}
      {unfunded && (campaign.status === 'active' || campaign.status === 'pending_review') && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 flex flex-col items-stretch gap-3">
          <div className="flex items-center gap-2 text-sm text-yellow-500">
            <Wallet className="w-4 h-4 shrink-0" />
            <span>
              {campaign.status === 'active'
                ? t('ads.notServingZeroBalance')
                : t('ads.zeroBalanceWarning')}
            </span>
          </div>
          <Button size="sm" variant="glass" className="w-full" onClick={() => setTopUpOpen(true)}>{_copy("copy.79f52e0ce619", { defaultValue: "Top up" })}</Button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          [t('ads.spend'), `${formatUsd(totals.spend)} / ${formatUsd(campaign.total_budget_usd)}`],
          [t('ads.impressions'), formatCompact(totals.impressions)],
          [t('ads.clicks'), `${formatCompact(totals.clicks)} · ${totals.ctr.toFixed(2)}%`],
          [t('ads.dailyBudgetShort'), `${formatUsd(campaign.daily_budget_usd)}/day`],
        ].map(([label, val]) => (
          <div key={label} data-page-bento className="rounded-xl bg-zinc-900 p-3.5">
            <p className="text-[11px] text-muted-foreground">{label}</p>
            <p className="text-base font-bold text-foreground">{val}</p>
          </div>
        ))}
      </div>

      {/* Performance chart */}
      <div data-page-bento className="rounded-xl bg-zinc-900 p-4">
        <p className="text-sm font-semibold text-foreground mb-3">{t('ads.dailyPerformance')}</p>
        {trend.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">{t('ads.noDeliveryYet')}</p>
        ) : <AdTrend points={trend} name={t('ads.viewsTile', 'Views')} />}
      </div>

      {/* POVR tier breakdown */}
      {Object.keys(totals.byTier).length > 0 && (
        <div data-page-bento className="rounded-xl bg-zinc-900 p-4">
          <p className="text-sm font-semibold text-foreground mb-3">{t('ads.performanceByTier')}</p>
          <div className="space-y-2">
            {Object.entries(totals.byTier)
              .sort((a, b) => b[1].spend - a[1].spend)
              .map(([tier, v]) => (
                <div key={tier} className="flex items-center justify-between gap-3 border-b border-foreground/10 py-2.5 text-sm last:border-b-0 last:pb-0">
                  <span className="font-medium text-foreground">{tierLabel(tier)}</span>
                  <span className="text-muted-foreground text-xs">
                    {formatCompact(v.impressions)}{_copy("copy.4a9c3a78d864", { defaultValue: " imp · " })}{formatCompact(v.clicks)}{_copy("copy.f12cc90aad82", { defaultValue: " clicks · " })}{formatUsd(v.spend)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Budget editing */}
      <BudgetEditor campaign={campaign} />

      {/* Targeting */}
      <div data-page-bento className="rounded-xl bg-zinc-900 p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-foreground">{t('ads.targeting')}</p>
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => {
              if (editingTargeting && targetingDraft) {
                updateCampaign.mutate(
                  { id, targeting: targetingDraft },
                  { onSuccess: () => toast.success(t('ads.targetingUpdated')) },
                );
              }
              setTargetingDraft(editingTargeting ? null : { ...(campaign.targeting || {}) });
              setEditingTargeting((v) => !v);
            }}
          >
            <PencilLine className="w-3.5 h-3.5 mr-1" /> {editingTargeting ? t('ads.saveTargeting') : _copy("copy.464c4ffd019e", { defaultValue: "Edit" })}
          </Button>
        </div>
        {editingTargeting && targetingDraft ? (
          <TargetingEditor value={targetingDraft} onChange={setTargetingDraft} />
        ) : (
          <TargetingSummary targeting={campaign.targeting || {}} />
        )}
      </div>

      {/* Creatives */}
      <div data-page-bento className="rounded-xl bg-zinc-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground">{t('ads.creatives')}</p>
          <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground" onClick={() => setAddingCreative((v) => !v)}>
            <Plus className="w-3.5 h-3.5 mr-1" /> {addingCreative ? t('ads.cancel') : t('ads.addCreative')}
          </Button>
        </div>

        {addingCreative && (
          <InlineCreativeForm campaignId={id} onDone={() => setAddingCreative(false)} />
        )}

        <AbTestCard campaign={campaign} creatives={creatives} stats={stats} />

        {creativesFailed && !creatives.length ? (
          <LoadFailed onRetry={refetchCreatives} />
        ) : creativesLoading ? null : creatives.length === 0 && !addingCreative ? (
          <p className="text-sm text-muted-foreground py-3 text-center">{t('ads.noCreatives')}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {creatives.map((cr) => <CreativeCard key={cr.id} creative={cr} />)}
          </div>
        )}
      </div>

      <AdTopUpModal
        open={topUpOpen}
        onOpenChange={(o) => { setTopUpOpen(o); if (!o) { setPendingStatus(null); rememberPendingAd(null); } }}
        suggestedUsd={suggestedUsd}
        onCredited={() => {
          if (pendingStatus) setStatus(pendingStatus.status, pendingStatus.message);
          setPendingStatus(null);
        }}
      />
    </div>
  );
}

/** Who a campaign is for, one line per filter. Empty means everyone. */
export function targetingLines(t: TFunction, targeting: AdTargeting): string[] {
  const rows: string[] = [];
  if (targeting.tiers?.length) rows.push(t("copy.1546afc33325", { defaultValue: "Tiers: {{value1}}", value1: targeting.tiers.map(tierLabel).join(', ') }));
  if (targeting.followerMin != null || targeting.followerMax != null) {
    rows.push(t("copy.aafb41401f0c", { defaultValue: "Followers: {{value1}}–{{value2}}", value1: targeting.followerMin ?? 0, value2: targeting.followerMax ?? '∞' }));
  }
  if (targeting.languages?.length) rows.push(t("copy.d5417f1eb0a5", { defaultValue: "Languages: {{value1}}", value1: targeting.languages.join(', ') }));
  if (targeting.premium) rows.push(t('ads.premiumOnly'));
  if (targeting.communities?.length) rows.push(t("copy.48330895c4a2", { count: targeting.communities.length, defaultValue: "{{count}} communities" }));
  if (targeting.behaviors?.length) rows.push(t("copy.8b9ea7c3fa4a", { defaultValue: "Behaviors: {{value1}}", value1: targeting.behaviors.join(', ') }));
  if (targeting.categories?.length) rows.push(t("copy.f1aa43ed0599", { defaultValue: "Categories: {{value1}}", value1: targeting.categories.map((c) => `#${c}`).join(' ') }));
  if (targeting.followedCreators?.length) rows.push(t("copy.31141bd66490", { count: targeting.followedCreators.length, defaultValue: "Followers of {{count}} creators" }));
  return rows;
}

function TargetingSummary({ targeting }: { targeting: AdTargeting }) {
  const { t } = useTranslation();
  const rows = targetingLines(t, targeting);
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{t('ads.everyoneNoFilters')}</p>;
  return (
    <ul className="text-sm text-muted-foreground space-y-1">
      {rows.map((r) => <li key={r}>· {r}</li>)}
    </ul>
  );
}

function BudgetEditor({ campaign }: { campaign: { id: string; daily_budget_usd: number; total_budget_usd: number; spent_usd: number } }) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const updateCampaign = useUpdateCampaign();
  const [daily, setDaily] = useSurfaceDraft("src/components/app/ads/CampaignsTab.tsx:daily", String(campaign.daily_budget_usd), campaign.id);
  const [total, setTotal] = useSurfaceDraft("src/components/app/ads/CampaignsTab.tsx:total", String(campaign.total_budget_usd), campaign.id);
  const dirty = Number(daily) !== Number(campaign.daily_budget_usd) || Number(total) !== Number(campaign.total_budget_usd);

  return (
    <div data-page-bento className="rounded-xl bg-zinc-900 p-4">
      <p className="text-sm font-semibold text-foreground mb-3">{t('ads.budget')}</p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="det-daily" className="text-foreground text-xs">{t('ads.dailyUsd')}</Label>
          <Input id="det-daily" type="number" min={1} value={daily} onChange={(e) => setDaily(e.target.value)} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="det-total" className="text-foreground text-xs">{t('ads.totalUsd')}</Label>
          <Input id="det-total" type="number" min={Math.max(1, Number(campaign.spent_usd))} value={total} onChange={(e) => setTotal(e.target.value)} className="mt-1" />
        </div>
      </div>
      {dirty && (
        <Button
          size="sm"
          variant="glass"
          className="mt-3"
          disabled={updateCampaign.isPending || Number(daily) < 1 || Number(total) < Number(campaign.spent_usd)}
          onClick={() =>
            updateCampaign.mutate(
              { id: campaign.id, daily_budget_usd: Number(daily), total_budget_usd: Number(total) },
              { onSuccess: () => toast.success(t('ads.budgetUpdated')) },
            )
          }
        >
          {updateCampaign.isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}{_copy("copy.6e85ceceef57", { defaultValue: " Save budget" })}</Button>
      )}
    </div>
  );
}

const CREATIVE_STATUS_STYLES: Record<string, string> = {
  approved: 'bg-emerald-500/15 text-emerald-500',
  pending: 'bg-yellow-500/15 text-yellow-500',
  rejected: 'bg-red-500/15 text-red-500',
};

function CreativeCard({ creative }: { creative: AdCreative }) {
  const { t } = useTranslation();
  const deleteCreative = useDeleteCreative();
  const ad: ServedAd = {
    serveId: `creative-${creative.id}`,
    token: '',
    campaignId: creative.campaign_id,
    creativeId: creative.id,
    kind: creative.kind,
    mediaUrl: creative.media_url,
    thumbnailUrl: creative.thumbnail_url,
    headline: creative.headline,
    body: creative.body,
    ctaLabel: creative.cta_label,
    ctaUrl: creative.cta_url,
    advertiser: creative.wallet_address,
    advertiserWallet: creative.wallet_address,
    width: creative.width,
    height: creative.height,
    durationSeconds: creative.duration_seconds,
  };
  return (
    <div className="rounded-xl border border-foreground/10 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className={cn('px-2 py-0.5 rounded-lg text-[11px] font-medium capitalize', CREATIVE_STATUS_STYLES[creative.status])}>
          {creative.status}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="w-7 h-7 text-muted-foreground hover:text-red-400"
          disabled={deleteCreative.isPending}
          onClick={async () => {
            if (!(await askConfirm(creative.headline ? t('skills.deleteConfirm', { name: creative.headline }) : `${t('ads.deleteCreative')}?`, { action: t('common.delete'), danger: true }))) return;
            deleteCreative.mutate(
              { id: creative.id, campaign_id: creative.campaign_id },
              { onSuccess: () => toast.success(t('ads.creativeDeleted')) },
            );
          }}
          aria-label={t('ads.deleteCreative')}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
      {creative.status === 'rejected' && creative.review_note && (
        <p className="text-xs text-red-400">{creative.review_note}</p>
      )}
      <div className="pointer-events-none">
        <SponsoredAdCard ad={ad} />
      </div>
    </div>
  );
}

function InlineCreativeForm({ campaignId, onDone }: { campaignId: string; onDone: () => void }) {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const createCreative = useCreateCreative();
  const [kind, setKind] = useState<CreativeKind>('image');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [art, setArt] = useState<AdArt | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [tried, setTried] = useState(false);
  const [headline, setHeadline] = useSurfaceDraft("components/app/ads/CampaignsTab.tsx:headline", '');
  const [body, setBody] = useSurfaceDraft("components/app/ads/CampaignsTab.tsx:body", '');
  const [ctaLabel, setCtaLabel] = useSurfaceDraft("components/app/ads/CampaignsTab.tsx:ctaLabel", 'Learn more');
  const [ctaUrl, setCtaUrl] = useSurfaceDraft("components/app/ads/CampaignsTab.tsx:ctaUrl", '');

  const link = adLink(ctaUrl);
  const missing = {
    media: kind === 'text' || mediaUrl ? '' : kind === 'video' ? t('ads.needVideo', 'Add a video to go on.') : t('ads.needPicture', 'Add a picture to go on.'),
    headline: headline.trim() || kind !== 'text' ? '' : t('ads.needHeadline', 'Type a headline to go on.'),
    link: link === null ? t('ads.needLink', 'Add the link people open when they tap your ad.') : link === false ? t('ads.badLink', "This link doesn't work. Try one like https://example.com.") : '',
  };

  return (
    <div className="rounded-xl border border-foreground/15 bg-foreground/[0.03] p-3.5 space-y-3">
      <div className="flex gap-2">
        {([['image', ImageIcon], ['video', Film], ['text', Type]] as const).map(([k, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => { setKind(k); setUploadError(''); if (!mediaFits(mediaUrl, k)) setMediaUrl(null); }}
            className={cn(
              'flex-1 flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs capitalize transition-colors',
              kind === k ? 'border-foreground/40 bg-foreground/10 text-foreground' : 'border-foreground/10 text-muted-foreground hover:bg-foreground/5',
            )}
          >
            <Icon className="w-3.5 h-3.5" /> {k}
          </button>
        ))}
      </div>
      {kind !== 'text' && (
        <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-foreground/15 px-3 py-4 cursor-pointer hover:bg-foreground/5 transition-colors">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin text-foreground" /> : (
            <>
              <Upload className="w-4 h-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">{mediaUrl ? t('ads.replaceFile') : _copy("copy.00ec9936bf43", { defaultValue: "Upload {{value1}}", value1: kind })}</span>
            </>
          )}
          <input
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f || !walletAddress) return;
              setUploading(true);
              setUploadError('');
              try {
                const next = await uploadAdArt(walletAddress, f);
                setArt(next);
                setKind(next.kind);
                setMediaUrl(next.media_url);
              } catch (err) {
                setUploadError(err instanceof Error ? err.message : t('ads.uploadFailed'));
              } finally {
                setUploading(false);
              }
            }}
          />
        </label>
      )}
      <FieldError text={uploadError || (tried && missing.media)} />
      {kind !== 'text' && <div className="text-foreground"><AdSizes /></div>}
      <Input placeholder={t('ads.headline')} value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={90} aria-invalid={tried && !!missing.headline} />
      <FieldError text={tried && missing.headline} />
      <Textarea placeholder={t('ads.bodyOptional')} value={body} onChange={(e) => setBody(e.target.value)} maxLength={280} rows={2} />
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder={t('ads.ctaLabel')} value={ctaLabel} onChange={(e) => setCtaLabel(e.target.value)} maxLength={24} />
        <Input placeholder={t('ads.ctaLinkPlaceholder')} value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} aria-invalid={tried && !!missing.link} />
      </div>
      <FieldError text={tried && missing.link} />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={onDone}>{t('ads.cancel')}</Button>
        <Button
          size="sm"
          variant="glass"
          disabled={createCreative.isPending || uploading}
          onClick={() => {
            if (missing.media || missing.headline || missing.link) { setTried(true); return; }
            createCreative.mutate({
              campaign_id: campaignId,
              ...(kind === 'text' || !art ? { kind, media_url: kind === 'text' ? null : mediaUrl } : art),
              headline: headline.trim(),
              body: body.trim() || null,
              cta_label: ctaLabel.trim() || t('ads.learnMore'),
              cta_url: link || null,
            }, {
              onSuccess: () => { toast.success(t('ads.creativeAdded')); onDone(); },
            });
          }}
        >
          {createCreative.isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}{_copy("copy.cf363753c3a6", { defaultValue: " Add creative" })}</Button>
      </div>
    </div>
  );
}
