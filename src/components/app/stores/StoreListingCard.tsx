import { tokenLabel } from '@/lib/token-label';
/**
 * Store Listing Card
 * ===================
 * Grid card for a single listing in the browse view.
 * Price is stored in USD; displayed as DHB equivalent with USD subtitle.
 */

import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTokenPrices } from '@/hooks/use-token-prices';
import dehubCoin from '@/assets/dehub-coin.png';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { podProviderLabel } from '@/lib/pod-providers';
import { fromPrice, readVariants } from '@/lib/store-variants';
import './store-front.css';

interface StoreListingCardProps {
  listing: any;
  onClick: () => void;
}

export const StoreListingCard = memo(function StoreListingCard({ listing, onClick }: StoreListingCardProps) {
  const { t } = useTranslation();
  const images = (listing.images as string[]) || [];
  const firstImage = images[0];
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const storeName = listing.stores?.name || t('stores.unknownStore');
  const { data: prices } = useTokenPrices();
  const dhbPrice = prices?.DHB ?? 0;
  // Options with different prices show the lowest one as "From".
  const lowest = fromPrice(Number(listing.price), readVariants(listing.variants));
  const priceUsd = lowest ?? Number(listing.price);
  const usdLabel = `$${priceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const priceDhb = dhbPrice > 0 ? priceUsd / dhbPrice : 0;

  return (
    <button type="button" onClick={onClick} className="store-tile text-white">
      <div className="store-tile-photo">
        {firstImage && firstImage !== failedImage ? (
          <img src={firstImage} alt={listing.title} loading="lazy" onError={() => setFailedImage(firstImage)} />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <ThemedIcon icon="stores" alt="" className="h-14 w-14 object-contain opacity-80" />
          </div>
        )}
        {listing.is_digital && (
          <span data-keep-dark className="absolute start-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">{t('stores.digital')}</span>
        )}
        {listing.external_url && (
          <span data-keep-dark className="absolute end-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
            {podProviderLabel(listing.pod_provider) ?? t('stores.podBadge')}
          </span>
        )}
        {listing.stock_quantity === 0 && (
          <div data-keep-dark className="absolute inset-0 flex items-center justify-center bg-black/60">
            <span className="text-xs font-bold text-white">{t('stores.soldOut')}</span>
          </div>
        )}
      </div>
      <div className="store-tile-words">
        <h3 className="store-tile-name">{listing.title}</h3>
        <p className="store-tile-price">
          {lowest != null && <span className="font-medium opacity-80">{t('stores.fromPrice', { defaultValue: 'From' })}</span>}
          {dhbPrice > 0 ? (
            <><img src={dehubCoin} alt={tokenLabel()} className="h-4 w-4" />{Math.ceil(priceDhb).toLocaleString()}<span className="font-medium opacity-80">{usdLabel}</span></>
          ) : (
            usdLabel
          )}
        </p>
        <p className="store-tile-muted">{storeName}</p>
      </div>
    </button>
  );
});
