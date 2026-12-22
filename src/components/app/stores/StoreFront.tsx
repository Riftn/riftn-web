/** The top of the Stores page: a big banner of new products, then a row of stores. */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useStoreRow } from '@/hooks/use-stores';
import { storageImage } from '@/lib/media-url';
import { featuredListings, listingPhoto, type FrontListing } from '@/lib/store-front';
import './store-front.css';

type Listing = FrontListing & { stores?: { name?: string | null } | null };

export function StoreFront({ listings, onOpen }: { listings: Listing[]; onOpen: (listing: Listing) => void }) {
  const { t } = useTranslation();
  const { data: stores = [] } = useStoreRow();
  const [broken, setBroken] = useState<readonly string[]>([]);
  const featured = featuredListings(listings).filter((listing) => !broken.includes(listing.id));
  return (
    <>
      {featured.length > 0 && (
        <div className="store-banners" data-many={featured.length > 1 || undefined}>
          {featured.map((listing, index) => (
            <button key={listing.id} type="button" className="store-banner" data-on-media data-keep-dark onClick={() => onOpen(listing)}>
              <img
                src={storageImage(listingPhoto(listing), 1200)}
                alt=""
                loading={index ? 'lazy' : 'eager'}
                onError={() => setBroken((ids) => [...ids, listing.id])}
              />
              <span className="store-banner-words">
                <span className="store-banner-title">{listing.title}</span>
                {listing.stores?.name && <span className="store-banner-by">{t('stores.newFrom', { defaultValue: 'New from {{store}}', store: listing.stores.name })}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
      {stores.length > 0 && (
        <section>
          <h2 className="store-heading">{t('stores.title')}</h2>
          <ul className="store-row">
            {stores.map((store) => (
              <li key={store.id}>
                <Link to={`/stores/${store.id}`} className="store-row-link">
                  <Avatar className="store-row-logo">
                    <AvatarImage src={storageImage(store.avatar_url, 128)} alt="" className="object-cover" />
                    <AvatarFallback className="store-row-letter">{store.name.trim().charAt(0).toUpperCase() || 'S'}</AvatarFallback>
                  </Avatar>
                  <span className="store-row-name">{store.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
