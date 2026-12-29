import { PageSearch } from '@/components/app/navigation/ImmersiveSearch';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
/**
 * Browse Tab
 * ===========
 * The shop front: one large picture, the newest products, then a row for each
 * store. Picking a category, a filter or a search shows one plain grid.
 */

import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import SlidersHorizontal from "@/components/ui/cut-icons/settings";
import X from "@/components/ui/cut-icons/close";

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChipRow, MarketChip } from '@/components/app/market/MarketChips';
import { KitButton, PageEmpty } from '@/components/app/page-kit/PageKit';
import { useBrowseListings } from '@/hooks/use-stores';
import { ShowShelf } from '@/components/app/page-kit/Showroom';
import { shopRows, type ShopListing } from '@/lib/store-front';
import { StoreFront } from './StoreFront';
import { StoreListingCard } from './StoreListingCard';
import { ListingDetailDrawer } from './ListingDetailDrawer';
import Search from '@/components/ui/cut-icons/search';
import { LoadFailed } from '@/components/app/LoadFailed';

const CATEGORIES = [
  { value: 'all', labelKey: 'stores.catAll' },
  { value: 'digital', labelKey: 'stores.catDigital' },
  { value: 'merch', labelKey: 'stores.catMerch' },
  { value: 'art', labelKey: 'stores.catArt' },
  { value: 'service', labelKey: 'stores.catServices' },
  { value: 'other', labelKey: 'stores.catOther' },
];

const PRICE_PRESETS = [
  { labelKey: 'stores.priceUnder10', min: 0, max: 10 },
  { labelKey: 'stores.price10to50', min: 10, max: 50 },
  { labelKey: 'stores.price50to100', min: 50, max: 100 },
  { labelKey: 'stores.price100to500', min: 100, max: 500 },
  { labelKey: 'stores.price500plus', min: 500, max: Infinity },
];

const SORT_OPTIONS = [
  { value: 'newest', labelKey: 'stores.sortNewest' },
  { value: 'price_asc', labelKey: 'stores.sortPriceAsc' },
  { value: 'price_desc', labelKey: 'stores.sortPriceDesc' },
];

export function BrowseTab({ searching, onOpenStore }: { searching: boolean; onOpenStore: () => void }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useSurfaceDraft("components/app/stores/BrowseTab.tsx:search", '');
  const [selectedListing, setSelectedListing] = useState<any>(null);
  const [minPrice, setMinPrice] = useSurfaceDraft("components/app/stores/BrowseTab.tsx:minPrice", '');
  const [maxPrice, setMaxPrice] = useSurfaceDraft("components/app/stores/BrowseTab.tsx:maxPrice", '');
  const [filterOpen, setFilterOpen] = useState(false);

  const { data: listings = [], isLoading, hasNextPage, fetchNextPage, isFetching, isError, isLoadingError, refetch } = useBrowseListings(category, sort, search);

  const hasPriceFilter = minPrice !== '' || maxPrice !== '';
  const hasActiveFilters = hasPriceFilter || sort !== 'newest';

  const filteredListings = useMemo(() => {
    if (!hasPriceFilter) return listings;
    const min = minPrice !== '' ? Number(minPrice) : 0;
    const max = maxPrice !== '' ? Number(maxPrice) : Infinity;
    return listings.filter((l: any) => {
      const p = Number(l.price);
      return p >= min && p <= max;
    });
  }, [listings, minPrice, maxPrice, hasPriceFilter]);

  const applyPreset = (preset: typeof PRICE_PRESETS[0]) => {
    setMinPrice(String(preset.min));
    setMaxPrice(preset.max === Infinity ? '' : String(preset.max));
  };

  const clearPrice = () => {
    setMinPrice.complete(minPrice, '');
    setMaxPrice.complete(maxPrice, '');
  };

  const clearAll = () => {
    clearPrice();
    setSort('newest');
  };

  // The large picture and the rows belong to the shop front, not to a search.
  const front = category === 'all' && !search.trim() && !hasActiveFilters;
  const rows = useMemo(() => shopRows(listings as ShopListing[]), [listings]);

  const priceLabel = hasPriceFilter
    ? `$${minPrice || '0'}${maxPrice ? ` – $${maxPrice}` : '+'}`
    : null;

  const searchBox = (
    <PageSearch path="/stores">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-white/40" />
        <Input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('stores.searchListings')}
          autoFocus
          className="h-11 border-white/10 bg-white/5 pl-9 text-white placeholder:text-white/40"
        />
      </div>
    </PageSearch>
  );

  const controls = (
    <div className="grid gap-2.5">
      <div className="flex items-center gap-2">
        <ChipRow>
          {CATEGORIES.map(c => (
            <MarketChip key={c.value} on={category === c.value} onClick={() => setCategory(c.value)}>{t(c.labelKey)}</MarketChip>
          ))}
        </ChipRow>
      <Popover open={filterOpen} onOpenChange={setFilterOpen}>
        <PopoverTrigger asChild>
          <button type="button" data-market-chip aria-label={t('stores.sortBy')} title={t('stores.sortBy')}
            className="relative flex h-8 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-300 transition-colors after:absolute after:-inset-y-1.5 after:inset-x-0 [@media(hover:hover)]:hover:text-white">
            <SlidersHorizontal className="h-4 w-4" />
            {hasActiveFilters && <span className="absolute end-1 top-1 h-1.5 w-1.5 rounded-full bg-current" />}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 bg-black/80 backdrop-blur-2xl border-white/10 p-4 space-y-4" align="end">
          {/* Sort */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-400">{t('stores.sortBy')}</p>
            <div className="flex flex-wrap gap-1.5">
              {SORT_OPTIONS.map(o => (
                <button
                  aria-pressed={sort === o.value}
                  key={o.value}
                  onClick={() => setSort(o.value)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    sort === o.value
                      ? 'bg-white/15 text-white'
                      : 'bg-white/5 text-muted-foreground hover:bg-white/10'
                  }`}
                >
                  {t(o.labelKey)}
                </button>
              ))}
            </div>
          </div>

          {/* Price range */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-400">{t('stores.priceRange')}</p>
            <div className="flex flex-wrap gap-1.5">
              {PRICE_PRESETS.map(p => (
                <button
                  aria-pressed={minPrice === String(p.min) && (p.max === Infinity ? maxPrice === '' : maxPrice === String(p.max))}
                  key={p.labelKey}
                  onClick={() => applyPreset(p)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    minPrice === String(p.min) && (p.max === Infinity ? maxPrice === '' : maxPrice === String(p.max))
                      ? 'bg-white/15 text-white'
                      : 'bg-white/5 text-muted-foreground hover:bg-white/10'
                  }`}
                >
                  {t(p.labelKey)}
                </button>
              ))}
            </div>

            {/* Custom inputs */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Label className="text-[11px] text-zinc-400">{t('stores.min')}</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={minPrice}
                  onChange={e => setMinPrice(e.target.value)}
                  className="h-8 text-xs bg-white/5 border-white/10"
                />
              </div>
              <span className="text-zinc-500 mt-4">–</span>
              <div className="flex-1">
                <Label className="text-[11px] text-zinc-400">{t('stores.max')}</Label>
                <Input
                  type="number"
                  placeholder={t('stores.anyPlaceholder')}
                  value={maxPrice}
                  onChange={e => setMaxPrice(e.target.value)}
                  className="h-8 text-xs bg-white/5 border-white/10"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <Button size="sm" variant="ghost" onClick={clearAll} className="flex-1 text-xs h-7 text-muted-foreground">
              {t('stores.reset')}
            </Button>
            <Button size="sm" onClick={() => setFilterOpen(false)} className="flex-1 text-xs h-7">
              {t('stores.done')}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      </div>
      {hasActiveFilters && (
        <ChipRow>
          {sort !== 'newest' && (
            <MarketChip on onClick={() => setSort('newest')}>
              {t(SORT_OPTIONS.find(o => o.value === sort)?.labelKey ?? 'stores.sortNewest')}<X className="h-3 w-3" />
            </MarketChip>
          )}
          {hasPriceFilter && <MarketChip on onClick={clearPrice}>{priceLabel}<X className="h-3 w-3" /></MarketChip>}
          <MarketChip on={false} onClick={clearAll}>{t('stores.clearAll')}</MarketChip>
        </ChipRow>
      )}
    </div>
  );
  // Under a shop's own name the products don't say that name again.
  const card = (listing: ShopListing, inStore = false) => <StoreListingCard key={listing.id} inStore={inStore} listing={listing} onClick={() => setSelectedListing(listing)} />;

  return (
    <>
      {searching && searchBox}
      {front && (isLoading
        ? <section className="show-hero" data-waiting aria-hidden="true" />
        : <StoreFront listings={listings} onOpen={setSelectedListing} onOpenStore={onOpenStore} />)}
      {controls}

      {isLoading ? (
        <div className="store-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div data-skeleton-group key={i} className="animate-pulse">
              <div className="show-art" />
              <div className="show-tile-words">
                <div className="h-3 w-3/4 rounded bg-white/10" />
                <div className="h-3 w-1/2 rounded bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      ) : isLoadingError && !listings.length ? (
        <LoadFailed icon="stores" onRetry={refetch} size="section" />
      ) : filteredListings.length === 0 ? (
        // The large picture already says it when there is nothing at all.
        !front && <PageEmpty icon="stores" title={hasPriceFilter ? t('stores.emptyPriceRange') : t('stores.emptyNoListings')} />
      ) : front && rows.shops.length > 0 ? (
        <>
          <ShowShelf title={t('stores.justDropped', { defaultValue: 'Just dropped' })}>{rows.fresh.map(listing => card(listing))}</ShowShelf>
          {rows.shops.map((shop) => (
            <ShowShelf key={shop.id} title={shop.name} to={`/stores/${shop.id}`}>{shop.listings.map(listing => card(listing, true))}</ShowShelf>
          ))}
          {rows.rest.length > 0 && (
            <section>
              <h2 className="show-head mb-2.5">{t('stores.moreToSee', { defaultValue: 'More to see' })}</h2>
              <div className="store-grid">{rows.rest.map(listing => card(listing))}</div>
            </section>
          )}
        </>
      ) : (
        <div className="store-grid">{filteredListings.map(listing => card(listing))}</div>
      )}

      {isError && listings.length > 0 && <KitButton variant="quiet" onClick={() => refetch()}>{t('common.retry')}</KitButton>}
      {hasNextPage && <KitButton variant="quiet" disabled={isFetching} onClick={() => fetchNextPage()}>{t('common.loadMore', { defaultValue: 'Load more' })}</KitButton>}

      <ListingDetailDrawer
        listing={selectedListing}
        open={!!selectedListing}
        onClose={() => setSelectedListing(null)}
      />
    </>
  );
}
