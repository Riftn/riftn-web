import { useAdCampaigns, useAllAdCreatives, useAllCampaignStats } from '@/hooks/use-ads';
import type { AdCampaign, AdCreative, AdDailyStat } from '@/lib/ads/povr';

export interface AdsData { campaigns: AdCampaign[]; creatives: AdCreative[]; stats: AdDailyStat[]; isLoading: boolean; failed: boolean; retry: () => void }

const NONE: never[] = [];

/** Everything Ads Manager draws from: campaigns, their ads and their numbers. */
export function useAdsData(): AdsData {
  const { data: campaigns = NONE, isLoading, isLoadingError, refetch } = useAdCampaigns();
  const ids = campaigns.map((campaign) => campaign.id);
  const { data: creatives = NONE } = useAllAdCreatives(ids);
  const { data: stats = NONE } = useAllCampaignStats(ids);
  return { campaigns, creatives, stats, isLoading, failed: isLoadingError, retry: () => void refetch() };
}
