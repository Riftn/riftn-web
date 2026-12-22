/**
 * Fractions
 * =========
 * The Market's Fractions tab, with the same sections as the NFTs tab next to
 * it: Browse, Create, Sell, My orders and Activity, kept in `?view=`.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Search from '@/components/ui/cut-icons/search';
import { Input } from '@/components/ui/input';
import { PageTabs } from '@/components/app/page-kit/PageKit';
import { ChainChips, ChipRow, MarketChip } from '@/components/app/market/MarketChips';
import { CreateNftPanel } from '@/components/app/nft-market/CreateNftPanel';
import type { MarketSort } from '@/hooks/use-fraction-marketplace';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { CHAIN_ORDER } from '@/lib/market/chain-dot';
import { CHAIN_LABEL } from '@/lib/market/market';
import { ActivityTab } from './ActivityTab';
import { BrowseFractionsTab } from './BrowseFractionsTab';
import type { NftTarget } from './FractionsOverview';
import { PortfolioTab } from './PortfolioTab';

type View = 'browse' | 'create' | 'sell' | 'mine' | 'activity';
const VIEWS: View[] = ['browse', 'create', 'sell', 'mine', 'activity'];
const asView = (v: string | null): View => (VIEWS as string[]).includes(v ?? '') ? (v as View) : 'browse';

export default function FractionsMarket({ controlSlot, searchSlot, onOpenNft }: {
  /** Where the sections and filters go: the island on computers, the top of the page on phones. */
  controlSlot: HTMLElement | null;
  /** Phones: the search that slides out of the top bar. */
  searchSlot: HTMLElement | null;
  onOpenNft: (n: NftTarget) => void;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [view, setViewState] = useState<View>(() => asView(params.get('view')));
  const [sort, setSort] = useState<MarketSort>('newest');
  const [chains, setChains] = useState<number[]>([]);
  const [search, setSearch] = useSurfaceDraft('components/app/fractions/BrowseFractionsTab.tsx:search', '');

  const setView = (next: View) => {
    setViewState(next);
    const p = new URLSearchParams(window.location.search);
    if (next === 'browse') p.delete('view');
    else p.set('view', next);
    setParams(p, { replace: true });
  };

  const searchBox = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
      <Input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('fractions.searchPlaceholder')}
        className="h-9 border-white/10 bg-white/5 pl-9 text-white placeholder:text-white/30"
      />
    </div>
  );
  const sorts: [MarketSort, string][] = [
    ['newest', t('fractions.sortNewest')],
    ['price_asc', t('fractions.sortCheapestEach', { defaultValue: 'Cheapest per fraction' })],
    ['price_desc', t('fractions.sortPriciestEach', { defaultValue: 'Priciest per fraction' })],
  ];
  const controls = (
    <>
      <PageTabs<View>
        variant="underline"
        size="sm"
        value={view}
        onChange={setView}
        tabs={[
          { id: 'browse', label: t('nftMarket.tabBrowse', { defaultValue: 'Browse' }) },
          { id: 'create', label: t('nftMarket.tabCreate', { defaultValue: 'Create' }) },
          { id: 'sell', label: t('nftMarket.tabSell', { defaultValue: 'Sell' }) },
          { id: 'mine', label: t('nftMarket.tabMine', { defaultValue: 'My orders' }) },
          { id: 'activity', label: t('fractions.tabActivity', { defaultValue: 'Activity' }) },
        ]}
      />
      {view === 'browse' ? (
        <>
          <div className="flex items-center gap-3">
            <ChipRow>
              {sorts.map(([id, label]) => (
                <MarketChip key={id} on={sort === id} onClick={() => setSort(id)}>{label}</MarketChip>
              ))}
            </ChipRow>
            {searchSlot ? null : <div className="ml-auto hidden w-72 shrink-0 lg:block">{searchBox}</div>}
          </div>
          <ChainChips chains={CHAIN_ORDER} labels={CHAIN_LABEL} value={chains} onChange={setChains} />
        </>
      ) : null}
    </>
  );

  return (
    <div data-fractions-market={view}>
      {controlSlot ? createPortal(controls, controlSlot) : null}
      {searchSlot && view === 'browse' ? createPortal(searchBox, searchSlot) : null}
      {view === 'browse' ? <BrowseFractionsTab sort={sort} search={search} chains={chains} /> : null}
      {view === 'create' ? <CreateNftPanel start="fraction" onOpen={onOpenNft} /> : null}
      {view === 'sell' ? <PortfolioTab part="sell" /> : null}
      {view === 'mine' ? <PortfolioTab part="orders" /> : null}
      {view === 'activity' ? <ActivityTab only="fractions" includePayments={false} onOpenNft={onOpenNft} /> : null}
    </div>
  );
}
