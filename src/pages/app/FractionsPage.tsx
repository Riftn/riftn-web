/**
 * Market Page (/fractions)
 * ========================
 * NFTs and fractions: browse, make, sell, what you hold, and the tape. The
 * menu calls it NFTs & Fractions; the route stays /fractions so every old link and
 * saved shortcut still lands here.
 *
 * A minted post is 1000 ERC-1155 units of one token id, so every minted post
 * on Riftn is already divisible. This page is the front door to trading them.
 *
 * Four tabs (Request 01a530f5):
 *   - NFTs (no `?tab=`, or `?tab=nfts`): the NFT market, its own sections in
 *     `?view=` (Browse, Create, Earn, Sell, My orders, Rankings, Activity).
 *     /nfts and /app/nfts redirect here.
 *   - Fractions (`?tab=fractions`): every fraction listing, with the same
 *     sections in `?view=` (Browse, Create, Sell, My orders, Activity).
 *   - My collection (`?tab=mine`): NFTs or fractions in `?kind=`, then owned,
 *     created, for sale or earnings in `?sub=`.
 *   - Activity (`?tab=activity`): the whole market tape, NFTs and fractions.
 *     /activity redirects here.
 * Old links keep working: `?tab=browse` opens Fractions, `?tab=portfolio`
 * opens My collection, `?tab=marketplace` and `?tab=collect` open NFTs, `?tab=drops`
 * opens the weekly drop under Fractions. Accounts, usernames and stores have
 * their own pages and menu rows, so `?tab=accounts|usernames|stores` goes there.
 */

import { Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Plus from "@/components/ui/cut-icons/add";
import Diamond from "@/components/ui/cut-icons/diamond";
import PieChart from "@/components/ui/cut-icons/fractions";
import Wallet from "@/components/ui/cut-icons/wallet";
import Stats from "@/components/ui/cut-icons/stats";
import ChevronRight from "@/components/ui/cut-icons/next";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageIsland, PageTabs, usePhonePill } from '@/components/app/page-kit/PageKit';
import { MyCollection } from '@/components/app/fractions/MyCollection';
import { ActivityTab } from '@/components/app/fractions/ActivityTab';
import { DropsTab } from '@/components/app/collect/DropsTab';
import type { NftTarget } from '@/components/app/fractions/FractionsOverview';
import { useOpenTrades } from '@/hooks/use-fraction-marketplace';
import { useAuth } from '@/contexts/AuthContext';
import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

// The market is the heavier half (Seaport builder, viem); load it on first visit.
const NftMarket = lazyWithRetry(() => import('@/pages/app/NftMarketPage'));
const FractionsMarket = lazyWithRetry(() => import('@/components/app/fractions/FractionsMarket'));

/** The Market's tabs. */
type Group = 'nfts' | 'fractions' | 'mine' | 'activity';
/** One part of a tab, shown in full: the weekly drop, under Fractions. */
type Part = 'drops';
type View = Group | Part;
const GROUP_OF: Record<View, Group> = {
  nfts: 'nfts',
  fractions: 'fractions', drops: 'fractions',
  mine: 'mine',
  activity: 'activity',
};
/** Old `?tab=` values and the tab they open now. */
const OLD_TABS: Record<string, View> = {
  collect: 'nfts', marketplace: 'nfts', browse: 'fractions', portfolio: 'mine',
};
/** Parts that moved to their own pages. */
const OWN_PAGES: Record<string, string> = {
  accounts: '/accounts', usernames: '/usernames', stores: '/stores',
};
const MARKET_PARAMS = ['view', 'chain', 'contract', 'token', 'make'];
const viewOf = (p: URLSearchParams): View => {
  const asked = p.get('tab');
  if (!asked) return 'nfts';
  if (Object.prototype.hasOwnProperty.call(OLD_TABS, asked)) return OLD_TABS[asked];
  return Object.prototype.hasOwnProperty.call(GROUP_OF, asked) ? (asked as View) : 'nfts';
};
const isPart = (v: View): v is Part => GROUP_OF[v] !== v;
const ON_PAGE = /^\/(app\/)?fractions\/?$/;

const NFT_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Riftn NFTs & Fractions',
  description: 'Buy, sell and make offers on NFTs on BNB Chain, Base and Ethereum, and trade fractions of minted Riftn posts.',
  url: 'https://riftn.com/fractions',
};

const FRACTIONS_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Riftn Fractions',
  description: 'Every open fraction listing on Riftn. Each minted post is 1000 pieces anyone can buy and sell.',
  url: 'https://riftn.com/fractions?tab=fractions',
};

/** The shape every tab lands in: a row of filters over a grid of cards. */
const loadingTab = (
  <div aria-hidden="true" className="flex flex-col gap-3 pt-3">
    <div className="flex gap-2">{[72, 84, 72, 96].map((width, i) => <div key={i} className="theme-skeleton h-8 rounded-lg" style={{ width }} />)}</div>
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="theme-skeleton aspect-[4/5] rounded-xl" />)}
    </div>
  </div>
);

export default function FractionsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [view, setViewState] = useState<View>(() => viewOf(params));
  const group = GROUP_OF[view];
  const part: Part | null = isPart(view) ? view : null;
  // Where the open tab puts its own sections and filters: the island on
  // computers, right on the page under the top bar on phones. Phones keep the
  // search itself behind the bar's search button.
  const phone = usePhonePill();
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [searchSlot, setSearchSlot] = useState<HTMLDivElement | null>(null);
  const section = params.get('view');
  const searchable = (view === 'nfts' || view === 'fractions') && (!section || section === 'browse');
  const location = useLocation();
  // The page stays mounted (hidden) on other routes, so only follow the URL
  // while it is the page on screen: a link into the open page, like a tile
  // that opens an NFT, or the browser's back button.
  const onPage = ON_PAGE.test(location.pathname);
  useEffect(() => {
    if (onPage) setViewState(viewOf(new URLSearchParams(location.search)));
  }, [onPage, location.search]);
  // "Create NFT" from the + menu lands here with ?make=. The page may already
  // be open in the background, so start the market fresh on its maker.
  // The market drops ?make= once it has opened the maker.
  const make = onPage ? new URLSearchParams(location.search).get('make') : null;
  const firstKey = useRef(location.key);
  useEffect(() => {
    if (make && location.key !== firstKey.current) setNftKey((k) => k + 1);
  }, [make, location.key]);

  const setView = (next: View, extra?: Record<string, string>) => {
    setViewState(next);
    const p = new URLSearchParams(window.location.search);
    if (next === 'nfts') p.delete('tab');
    else p.set('tab', next);
    // Only the old menu Activity link included wallet payments.
    if (next !== 'activity') p.delete('scope');
    // A section, a chain or a part belongs to the tab it was picked on.
    if (next !== view) [...MARKET_PARAMS, 'sub', 'kind', 'username', 'handle'].forEach((k) => p.delete(k));
    for (const [k, v] of Object.entries(extra ?? {})) p.set(k, v);
    setParams(p, { replace: true });
  };
  const openFull = (next: View, extra?: Record<string, string>) => {
    setView(next, extra);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const openNft = (n: NftTarget) => {
    openFull('nfts', { view: 'browse', chain: String(n.chainId), contract: n.contract, token: n.tokenId });
    setNftKey((k) => k + 1);
  };
  // A tab tap opens that tab; from one of its parts it goes back to the tab.
  const onTab = (next: Group) => {
    if (next !== view) openFull(next);
  };
  const { walletAddress } = useAuth();
  // Create (top right): both make the NFT first, without posting it; posting
  // is asked after.
  const [createOpen, setCreateOpen] = useState(false);
  const [nftKey, setNftKey] = useState(0);
  const startMaker = (kind: 'nft' | 'fraction') => {
    setCreateOpen(false);
    openFull('nfts', { view: 'create', make: kind });
    setNftKey((k) => k + 1);
  };
  const { data: openTrades } = useOpenTrades(walletAddress);

  // Open trades waiting on you: counted on My collection.
  const needsAction =
    (openTrades?.toDeliver.length || 0) + (openTrades?.toPay.length || 0);

  // Accounts, usernames and stores have their own pages now.
  const asked = onPage ? params.get('tab') : null;
  if (asked && Object.prototype.hasOwnProperty.call(OWN_PAGES, asked)) {
    const p = new URLSearchParams(params);
    p.delete('tab');
    const rest = p.toString();
    return <Navigate to={`${OWN_PAGES[asked]}${rest ? `?${rest}` : ''}`} replace />;
  }

  const wide = view !== 'activity' && view !== 'drops';
  const controls = wide ? <div ref={setSlot} data-market-controls className={phone ? 'mb-4 space-y-2.5 empty:hidden' : 'space-y-2.5'} /> : null;

  return (
    <div className="min-h-screen">
      {view === 'drops' ? (
        <SEOHead
          title={t('collect.seoTitle', { defaultValue: 'Weekly NFT drop: hand-picked Riftn posts to collect | Riftn' })}
          description={t('collect.seoDescription', {
            defaultValue: 'A fresh set of minted Riftn posts every Monday, live auctions and this week\'s market numbers. Collect a copy and unlock what the creator left for owners.',
          })}
          url="https://riftn.com/fractions?tab=drops"
          image="https://riftn.com/og/nfts.jpg"
        />
      ) : view === 'nfts' ? (
        <SEOHead
          title={t('nftMarket.seoTitle', { defaultValue: 'NFT Market: buy and sell NFTs on BNB and Base | Riftn' })}
          description={t('nftMarket.seoDescription', {
            defaultValue: 'Buy, sell and make offers on NFTs on BNB Chain and Base. Pay in BNB, ETH or tokens. Every trade swaps the NFT and the payment in one step.',
          })}
          url="https://riftn.com/fractions"
          image="https://riftn.com/og/nfts.jpg"
          jsonLd={NFT_JSON_LD}
        />
      ) : group === 'activity' ? (
        <SEOHead
          title={t('fractions.activitySeoTitle', { defaultValue: 'Market activity: live trades, mints and tips | Riftn' })}
          description={t('fractions.activitySeoDescription', { defaultValue: 'Every NFT and fraction trade, new mint and listing on Riftn as it happens.' })}
          url="https://riftn.com/fractions?tab=activity"
          image="https://riftn.com/og/fractions.jpg"
        />
      ) : (
        <SEOHead
          title={t('fractions.seoTitle')}
          description={t('fractions.seoDescription')}
          url={view === 'fractions' ? 'https://riftn.com/fractions?tab=fractions' : 'https://riftn.com/app/fractions'}
          image="https://riftn.com/og/fractions.jpg"
          jsonLd={view === 'fractions' ? FRACTIONS_JSON_LD : undefined}
        />
      )}

      <PageIsland
        className={wide ? 'max-w-7xl mx-auto' : 'max-w-4xl mx-auto'}
        icon={
          <BrandIcon
            src="/theme-icons/system/market.webp"
            alt=""
            className="h-8 w-8 shrink-0 object-contain"
          />
        }
        title={t('nav.nftMarket', { defaultValue: 'NFTs & Fractions' })}
        actions={
          <IslandAction label={t('fractions.create', { defaultValue: 'Create' })} onClick={() => setCreateOpen(true)}>
            <Plus className="h-[18px] w-[18px]" />
          </IslandAction>
        }
        back={part ? true : undefined}
        onBack={part ? () => openFull(group) : undefined}
        tabs={
          <PageTabs
            variant="underline"
            value={group}
            onChange={onTab}
            followSelection
            tabs={[
              { id: 'nfts', label: t('nftMarket.shortTitle', { defaultValue: 'NFTs' }), icon: <Diamond className="size-4" /> },
              { id: 'fractions', label: t('fractions.title', { defaultValue: 'Fractions' }), icon: <PieChart className="size-4" /> },
              // Anything with a clock on it gets a count, so a delivery window
              // cannot quietly run out while the user is on another tab.
              { id: 'mine', label: t('fractions.tabCollection', { defaultValue: 'My collection' }), icon: <Wallet className="size-4" />, count: needsAction > 0 ? needsAction : undefined },
              { id: 'activity', label: t('fractions.tabActivity'), icon: <Stats className="size-4" /> },
            ]}
          />
        }
      >
        {phone ? (searchable ? <div ref={setSearchSlot} /> : null) : controls}
      </PageIsland>

      <PageBody className={wide ? 'max-w-7xl mx-auto' : 'max-w-4xl mx-auto'}>
        {phone ? controls : null}
        {view === 'nfts' && (
          <Suspense fallback={loadingTab}>
            <NftMarket key={nftKey} embedded controlSlot={slot} searchSlot={searchSlot} />
          </Suspense>
        )}
        {view === 'fractions' && (
          <Suspense fallback={loadingTab}>
            <FractionsMarket controlSlot={slot} searchSlot={searchSlot} onOpenNft={openNft} />
          </Suspense>
        )}
        {view === 'drops' && <DropsTab />}
        {view === 'mine' && (
          <MyCollection
            controlSlot={slot}
            onOpenNft={openNft}
            onOpenMaker={(kind) => {
              if (kind === 'fractions') return openFull('fractions', { view: 'create' });
              openFull('nfts', { view: 'create' });
              setNftKey((k) => k + 1);
            }}
          />
        )}
        {view === 'activity' && <ActivityTab includePayments={params.get('scope') === 'all'} onOpenNft={openNft} />}
      </PageBody>

      <Drawer open={createOpen} onOpenChange={setCreateOpen}>
        <DrawerContent column glass>
          <DrawerHeader>
            <DrawerTitle className="text-white">{t('fractions.create', { defaultValue: 'Create' })}</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-6">
            <button type="button" onClick={() => startMaker('nft')}
              className="flex w-full items-center gap-3 rounded-xl py-3 text-left text-white">
              <Diamond className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('fractions.createNft', { defaultValue: 'NFT' })}</span>
                <span className="block text-xs text-white/55">{t('nftCreate.kindNftHint', { defaultValue: '1 of 1, or as many copies as you like' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
            <button type="button" onClick={() => startMaker('fraction')}
              className="flex w-full items-center gap-3 rounded-xl py-3 text-left text-white">
              <PieChart className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('fractions.createFraction', { defaultValue: 'Fraction' })}</span>
                <span className="block text-xs text-white/55">{t('nftCreate.kindFractionHint', { defaultValue: 'Split into 1K pieces people can buy and sell' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
