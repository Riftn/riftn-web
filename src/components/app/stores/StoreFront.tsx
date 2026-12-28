/** The large picture on the Stores page: the newest product from each store. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { ShowEmpty, ShowHero } from '@/components/app/page-kit/Showroom';
import { storageImage } from '@/lib/media-url';
import { listingPrice, usdText } from '@/lib/store-variants';
import { featuredListings, listingPhoto, type ShopListing } from '@/lib/store-front';

type Listing = ShopListing & { price: number | string; variants?: unknown };

export function StoreFront({ listings, onOpen, onOpenStore }: { listings: Listing[]; onOpen: (listing: Listing) => void; onOpenStore: () => void }) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState<readonly string[]>([]);
  const featured = featuredListings(listings).filter((listing) => !broken.includes(listing.id));
  const slides = featured.map((listing) => {
    const { usd, from } = listingPrice(listing);
    return {
      id: listing.id,
      picture: storageImage(listingPhoto(listing), 1200),
      content: (
        <>
          {listing.stores?.name && <p>{t('stores.newFrom', { defaultValue: 'New from {{store}}', store: listing.stores.name })}</p>}
          <h2>{listing.title}</h2>
          <p className="show-price">{from && `${t('stores.fromPrice', { defaultValue: 'From' })} `}{usdText(usd)}</p>
          <KitButton onClick={() => onOpen(listing)}>{t('stores.buyNow', { defaultValue: 'Buy now' })}</KitButton>
        </>
      ),
    };
  });
  if (!slides.length) {
    return (
      <ShowEmpty
        object="gift"
        title={t('stores.openStore', { defaultValue: 'Open a store' })}
        body={t('stores.openStoreHint', { defaultValue: 'Your own shop with one link to share' })}
        action={<KitButton onClick={onOpenStore}>{t('stores.openStore', { defaultValue: 'Open a store' })}</KitButton>}
      />
    );
  }
  return <ShowHero framed label={t('stores.title')} onBroken={(id) => setBroken((ids) => [...ids, id])} slides={slides} />;
}
