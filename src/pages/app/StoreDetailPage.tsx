import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Store Detail Page
 * ==================
 * Shows a store's profile and all its active listings.
 */

import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { EntityCover } from '@/components/app/covers/EntityCover';
import MapPin from "@/components/ui/cut-icons/location";

import Share2 from "@/components/ui/cut-icons/feedshare";

import { useStoreById, useStoreListings, useStoreListing } from '@/hooks/use-stores';
import { StoreListingCard } from '@/components/app/stores/StoreListingCard';
import { ListingDetailDrawer } from '@/components/app/stores/ListingDetailDrawer';
import { ShareEntityDrawer } from '@/components/app/ShareEntityDrawer';
import { dehubLinkFor } from '@/lib/dehub-links';
import { isShortKey, storePath } from '@/lib/store-links';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';
import { ShowAction, ShowHero, ShowPage, ShowShelf } from '@/components/app/page-kit/Showroom';
import { storageImage, deviceWidth, isMdUp } from '@/lib/media-url';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import MessageSquare from '@/components/ui/cut-icons/messages';
import { useAuth } from '@/contexts/AuthContext';
import { openDmDock } from '@/hooks/use-dm-dock';
import { useSellerTakesMessages } from '@/hooks/use-seller-messages';
import { LoadFailed } from '@/components/app/LoadFailed';

/** Category slugs in the order a store page lists them. */
const CATEGORY_ORDER = ['merch', 'art', 'digital', 'service', 'other'] as const;
const CATEGORY_KEYS: Record<string, string> = {
  digital: 'stores.catDigital',
  merch: 'stores.catMerch',
  art: 'stores.catArt',
  service: 'stores.catService',
  other: 'stores.catOther',
};

export default function StoreDetailPage() {
  const { t: _copy } = _useCopy();
  const { storeId: shop, item } = useParams<{ storeId: string; item?: string }>();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  // /stores/<shop>/<item>: the item says which shop it is in.
  const linkedListingId = item || searchParams.get('listing');
  const { data: linkedListing, isLoading: linkedLoading } = useStoreListing(linkedListingId || undefined);
  const storeId = item ? linkedListing?.store_id : shop;
  const {
    data: store,
    isLoading: storeLoading,
    isLoadingError: storeFailed,
    isFetching: storeFetching,
    refetch: refetchStore,
  } = useStoreById(storeId);
  const { data: listings = [], isLoading: listingsLoading, isLoadingError: listingsFailed, refetch: refetchListings } = useStoreListings(store?.id ?? (isShortKey(storeId) ? undefined : storeId));
  const [selectedListing, setSelectedListing] = useState<any>(null);
  /** The link's item opens once: closing it must not bring it back. */
  const openedLink = useRef<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [failedBanner, setFailedBanner] = useState<string | null>(null);
  const { isAuthenticated, openLoginModal } = useAuth();
  const takesMessages = useSellerTakesMessages(store?.wallet_address);

  // Open the drawer when the link names an item (e.g. from a shared post embed).
  useEffect(() => {
    if (!linkedListingId) { openedLink.current = null; return; }
    if (!linkedListing || openedLink.current === linkedListingId) return;
    openedLink.current = linkedListingId;
    setSelectedListing(linkedListing);
  }, [linkedListing, linkedListingId]);

  const closeListing = () => {
    setSelectedListing(null);
    if (item) {
      if (store) navigate(storePath(store), { replace: true });
      return;
    }
    if (searchParams.get('listing')) {
      const next = new URLSearchParams(searchParams);
      next.delete('listing');
      setSearchParams(next, { replace: true });
    }
  };

  const storeInitial = (store?.name || 'S')[0].toUpperCase();
  const categoryGroups = CATEGORY_ORDER
    .map(category => ({ category, items: listings.filter((l: any) => (CATEGORY_KEYS[l.category] ? l.category : 'other') === category) }))
    .filter(group => group.items.length > 0);

  if (storeLoading || (item && linkedLoading)) {
    return (
      <div className="p-4 space-y-4 animate-pulse">
        <div className="h-32 rounded-xl bg-white/5" />
        <div className="h-6 w-1/2 bg-white/10 rounded" />
        <div className="h-4 w-3/4 bg-white/5 rounded" />
      </div>
    );
  }

  // useStoreById reads a missing store as null, so an error here is the read
  // failing -- not a deleted store.
  if (!store && storeFailed) {
    return (
      <div className="min-h-screen">
        <SEOHead title={_copy("copy.9a01cfe1592a", { defaultValue: "{{value1}} | Riftn Stores", value1: t('common.somethingWentWrong') })} description={t('common.somethingWentWrong')} noindex />
        <ShowPage back backFallback="/app/stores" icon="stores" title={t('stores.title')}>
        <LoadFailed icon="stores" size="page" onRetry={refetchStore} busy={storeFetching} />
        </ShowPage>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen">
        <SEOHead title={_copy("copy.9a01cfe1592a", { defaultValue: "{{value1}} | Riftn Stores", value1: t('stores.storeNotFound') })} description={t('stores.storeNotFound')} noindex />
        <ShowPage back backFallback="/app/stores" icon="stores" title={t('stores.title')}>
          <PageEmpty
            icon="stores"
            title={t('stores.storeNotFound')}
            action={<KitButton data-swipe-back onClick={() => navigate(-1)}>{t('common.goBack')}</KitButton>}
          />
        </ShowPage>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <SEOHead title={_copy("copy.9a01cfe1592a", { defaultValue: "{{value1}} | Riftn Stores", value1: store.name })} description={(store.description || _copy("copy.6730e5a02d90", { defaultValue: "Shop {{value1}} on Riftn. Peer-to-peer commerce paid in tokens or USDC.", value1: store.name })).slice(0, 155)} url={`https://riftn.com/app/stores/${store.id}`} />
      <h1 className="sr-only">{store.name || t('stores.store')}</h1>
      <ShowPage
        back
        backFallback="/app/stores"
        icon="stores"
        title={store.name || t('stores.store')}
        actions={
          <ShowAction label={t('stores.shareStore')} onClick={() => setShareOpen(true)}>
            <Share2 />
          </ShowAction>
        }
      >
      <ShowHero
        label={store.name || t('stores.store')}
        slides={[{
          id: store.id,
          cover: store.banner_url && failedBanner !== store.banner_url
            ? <img src={storageImage(store.banner_url, deviceWidth(isMdUp() ? 1030 : 430))} alt="" fetchPriority="high" onError={() => setFailedBanner(store.banner_url)} />
            : <EntityCover kind="store" source={{ id: store.id, title: store.name }} variant="scene" />,
          content: (
            <>
              <Avatar className="h-14 w-14">
                <AvatarImage src={store.avatar_url || undefined} alt="" className="object-cover" />
                <AvatarFallback className="bg-white/10 text-xl font-bold text-white">{storeInitial}</AvatarFallback>
              </Avatar>
              <h2>{store.name || t('stores.store')}</h2>
              {store.description && <p className="line-clamp-3">{store.description}</p>}
              {takesMessages && (
                <KitButton onClick={() => (isAuthenticated ? openDmDock({ address: store.wallet_address }) : openLoginModal())}>
                  <MessageSquare className="h-4 w-4" />
                  {t('stores.messageSeller')}
                </KitButton>
              )}
            </>
          ),
        }]}
      />

        {listingsLoading ? (
          <div className="store-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div data-skeleton-group key={i} className="animate-pulse rounded-xl bg-white/5">
                <div className="aspect-square bg-white/5" />
                <div className="p-3 space-y-2">
                  <div className="h-3 bg-white/10 rounded w-3/4" />
                  <div className="h-3 bg-white/10 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : listingsFailed && !listings.length ? (
          <LoadFailed icon="stores" onRetry={refetchListings} size="section" />
        ) : listings.length === 0 ? (
          <PageEmpty icon="stores" title={t('stores.noListingsYet')} />
        ) : categoryGroups.length > 1 ? (
          // Two or more categories: one row of cards for each.
          <>
            {categoryGroups.map(group => (
              <ShowShelf key={group.category} title={t(CATEGORY_KEYS[group.category] ?? 'stores.catOther')}>
                {group.items.map((listing: any) => (
                  <StoreListingCard key={listing.id} inStore listing={listing} onClick={() => setSelectedListing(listing)} />
                ))}
              </ShowShelf>
            ))}
          </>
        ) : (
          <div className="store-grid">
            {listings.map((listing: any) => (
              <StoreListingCard
                key={listing.id}
                inStore
                listing={listing}
                onClick={() => setSelectedListing(listing)}
              />
            ))}
          </div>
        )}
      </ShowPage>

      <ListingDetailDrawer
        listing={selectedListing}
        open={!!selectedListing}
        onClose={closeListing}
      />

      <ShareEntityDrawer
        open={shareOpen}
        onOpenChange={setShareOpen}
        url={dehubLinkFor.store(store)}
        shareTitle={store.name || t('stores.store')}
      />
    </div>
  );
}
