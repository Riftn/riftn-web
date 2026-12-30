/**
 * Fractions that match an NFT search, shown above the OpenSea results so a
 * search for NFTs also finds shares of Riftn posts for sale.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useMarketListings, useSellerStatsBatch, type FractionListing } from '@/hooks/use-fraction-marketplace';
import { useAuth } from '@/contexts/AuthContext';
import { FractionListingCard } from '@/components/app/fractions/FractionListingCard';
import { sharedTitles } from '@/lib/fraction-post-number';
import { BuyFractionDrawer } from '@/components/app/fractions/BuyFractionDrawer';

const SHOWN = 8;

export function FractionSearchResults({ search }: { search: string }) {
  const { t } = useTranslation();
  const { walletAddress } = useAuth();
  const [selected, setSelected] = useState<FractionListing | null>(null);
  const { data: listings = [] } = useMarketListings('newest', search);
  const shown = listings.slice(0, SHOWN);
  const shared = sharedTitles(shown);
  const { data: sellerStats = {} } = useSellerStatsBatch(shown.map(l => l.seller_address));
  const mine = walletAddress?.toLowerCase();
  if (!shown.length) return null;
  return (
    <section data-fraction-search-results className="flex min-w-0 flex-col gap-2">
      <BuyFractionDrawer listing={selected} open={!!selected} onOpenChange={(v) => { if (!v) setSelected(null); }} />
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-semibold">{t('fractions.title', { defaultValue: 'Fractions' })}</h3>
        {listings.length > SHOWN ? (
          <Link to="/app/fractions" className="text-[13px] font-semibold [@media(hover:hover)]:hover:underline">
            {t('fractions.seeAll', { defaultValue: 'See all' })}
          </Link>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((listing) => (
          <FractionListingCard
            key={listing.id}
            listing={listing}
            stats={sellerStats[listing.seller_address.toLowerCase()]}
            isMine={listing.seller_address.toLowerCase() === mine}
            numbered={shared.has(listing.post_title?.trim() ?? '')}
            onClick={() => setSelected(listing)}
          />
        ))}
      </div>
    </section>
  );
}
