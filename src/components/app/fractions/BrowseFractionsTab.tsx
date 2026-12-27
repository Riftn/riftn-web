/**
 * Browse Fractions
 * ================
 * Every open listing across every post — the thing this market did not have.
 *
 * Fractions were only tradeable from `/app/post/:id/info`, a page you reach by
 * opening a post and pressing an info button, so the only way to buy into a
 * post was to already know which one you wanted. A market needs a front door.
 * Search, sort and chains are picked above, in FractionsMarket.
 */

import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DhbCoin } from '@/components/app/DhbAmount';

import { useMarketListings, useSellerStatsBatch, type MarketSort, type FractionListing } from '@/hooks/use-fraction-marketplace';
import { useAuth } from '@/contexts/AuthContext';
import { FractionListingCard } from './FractionListingCard';
import { BuyFractionDrawer } from './BuyFractionDrawer';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { LoadFailed } from '@/components/app/LoadFailed';

export function BrowseFractionsTab({ sort, search, chains }: { sort: MarketSort; search: string; chains: number[] }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<FractionListing | null>(null);
  const { walletAddress } = useAuth();

  const { data: listings = [], isLoading, isError, refetch } = useMarketListings(sort, search, chains);
  const { data: sellerStats = {} } = useSellerStatsBatch(listings.map(l => l.seller_address));

  const mine = walletAddress?.toLowerCase();

  // Cheapest ask on the whole board — the one number that tells you whether
  // fractions are currently worth anything at all.
  const floor = useMemo(() => {
    // Free giveaways are not an asking price.
    const paid = listings.filter(l => l.price_per_fraction > 0);
    if (!paid.length) return null;
    return Math.min(...paid.map(l => l.price_per_fraction));
  }, [listings]);

  return (
    <div className="space-y-4">
      <BuyFractionDrawer
        listing={selected}
        open={!!selected}
        onOpenChange={(v) => { if (!v) setSelected(null); }}
      />

      {floor !== null && (
        <p data-on-scene data-scene-pane="note" className="text-xs text-white/60">
          {t('fractions.listingsFloor', { count: listings.length })}{' '}
          <span className="text-white/70">{floor.toLocaleString(undefined, { maximumFractionDigits: 4 })} <DhbCoin /></span>{' '}
          {t('fractions.perFraction')}
        </p>
      )}

      {isLoading ? (
        <PageRowsLoading rows={5} className="py-3" />
      ) : isError && !listings.length ? (
        <LoadFailed onRetry={refetch} size="section" />
      ) : listings.length === 0 ? (
        <div className="text-center py-16">
          <ThemedIcon icon="fractions" alt="" className="h-14 w-14 object-contain mx-auto mb-3" />
          <p className="text-white/40 text-sm">
            {t(search ? 'fractions.noSearchMatch' : 'fractions.noneForSale')}
          </p>
          {!search && (
            <p className="text-white/25 text-xs mt-1">
              {t('fractions.startTheMarketHint')}
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {listings.map((listing) => (
            <FractionListingCard
              key={listing.id}
              listing={listing}
              stats={sellerStats[listing.seller_address.toLowerCase()]}
              isMine={listing.seller_address.toLowerCase() === mine}
              onClick={() => setSelected(listing)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
