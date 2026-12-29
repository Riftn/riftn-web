import { listingPath } from '@/lib/store-links';
import { tokenLabel } from '@/lib/token-label';
import { walledRow } from '@/components/ErrorBoundary';
/**
 * Store Listing Card
 * ===================
 * Grid card for a single listing in the browse view.
 * Price is stored in USD and shown with what it comes to in tokens.
 */

import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTokenPrices } from '@/hooks/use-token-prices';
import dehubCoin from '@/assets/dehub-coin.png';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { podProviderLabel } from '@/lib/pod-providers';
import { listingPrice, usdText } from '@/lib/store-variants';
import { formatCount } from '@/lib/format-count';
import '@/components/app/page-kit/showroom.css';
import './store-front.css';

interface StoreListingCardProps {
  listing: any;
  onClick: () => void;
  /** On the store's own page, where every item is its own. */
  inStore?: boolean;
}

export const StoreListingCard = memo(walledRow(function StoreListingCard({ listing, onClick, inStore }: StoreListingCardProps) {
  const { t } = useTranslation();
  const images = (listing.images as string[]) || [];
  const firstImage = images[0];
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const storeName = listing.stores?.name || t('stores.unknownStore');
  const { data: prices } = useTokenPrices();
  const dhbPrice = prices?.DHB ?? 0;
  const { usd, from } = listingPrice(listing);

  return (
    <button type="button" data-store-card data-item-menu={listingPath(listing)} onClick={onClick} className="show-tile text-white">
      <div className="show-art">
        {firstImage && firstImage !== failedImage ? (
          <img src={firstImage} alt={listing.title} loading="lazy" onError={() => setFailedImage(firstImage)} />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <ThemedIcon icon="stores" alt="" className="h-14 w-14 object-contain opacity-80" />
          </div>
        )}
        {listing.is_digital && (
          <span data-keep-dark className="store-tile-badge start-2">{t('stores.digital')}</span>
        )}
        {listing.external_url && (
          <span data-keep-dark className="store-tile-badge end-2">
            {podProviderLabel(listing.pod_provider) ?? t('stores.podBadge')}
          </span>
        )}
        {listing.stock_quantity === 0 && (
          <div data-keep-dark className="store-tile-sold">{t('stores.soldOut')}</div>
        )}
      </div>
      <div className="show-tile-words">
        <h3 className="show-name">{listing.title}</h3>
        {inStore ? null : <p className="show-muted">{storeName}</p>}
        <p className="store-tile-price">
          <b>{from && `${t('stores.fromPrice', { defaultValue: 'From' })} `}{usdText(usd)}</b>
          {dhbPrice > 0 && <span><img src={dehubCoin} alt={tokenLabel()} />{formatCount(Math.ceil(usd / dhbPrice))}</span>}
        </p>
      </div>
    </button>
  );
}, (props) => props.listing, 'StoreListingCard'));
