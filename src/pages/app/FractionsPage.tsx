/**
 * Market Page (/fractions)
 * ========================
 * The marketplace: fractions, NFTs, the weekly drop, accounts and usernames, what you
 * hold, and the tape. The menu calls it Market; the route stays /fractions so
 * every old link and saved shortcut still lands here.
 *
 * A minted post is 1000 ERC-1155 units of one token id, so every minted post
 * on Riftn is already divisible — but until this page the only way to trade
 * them was a panel on `/app/post/:id/info`, which meant you had to know which
 * post you wanted before you could discover it was for sale. This is the front
 * door that was missing.
 *
 * The NFT market lives here too, as the NFTs tab (`?tab=nfts`, sub views in
 * `?view=`). /nfts and /app/nfts redirect to it. The username market is the
 * Usernames tab (`?tab=usernames`, its own parts in `?sub=`); /usernames is
 * still its own page. The account marketplace is the Accounts tab
 * (`?tab=accounts`, Browse or Sell in `?sub=`); /accounts is still its own page.
 *
 * Four tabs (Requests 01a530f5, 6392636a, a34d8323):
 *   - NFTs & Fractions (no `?tab=`): Fractions, NFTs and Drops, each in a
 *     fixed row with "See all". Nothing else is mixed in.
 *   - Mine (`?tab=mine`, part in `?sub=`): owned, created, for sale, on auction.
 *   - Marketplace (`?tab=marketplace`): Accounts, Usernames and Stores.
 *   - Activity (`?tab=activity`): the tape. /activity redirects here; the
 *     menu no longer has its own Activity row.
 * `?tab=<part>` (browse, nfts, drops, accounts, usernames, stores) is one
 * part in full, under its tab; back returns to that tab. The old
 * `?tab=portfolio` opens Mine.
 */

import { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AtSign, Loader2, Users } from "lucide-react";
import Plus from "@/components/ui/cut-icons/add";
import Diamond from "@/components/ui/cut-icons/diamond";
import PieChart from "@/components/ui/cut-icons/fractions";
import ChevronRight from "@/components/ui/cut-icons/next";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { BrowseFractionsTab } from '@/components/app/fractions/BrowseFractionsTab';
import { MineTab, asMinePart } from '@/components/app/fractions/MineTab';
import { ActivityTab } from '@/components/app/fractions/ActivityTab';
import { DropsTab } from '@/components/app/collect/DropsTab';
import { FractionsOverview, type NftTarget, type OverviewSection } from '@/components/app/fractions/FractionsOverview';
import { useOpenTrades } from '@/hooks/use-fraction-marketplace';
import { useAuth } from '@/contexts/AuthContext';
import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

// The market is the heavier half (Seaport builder, viem); load it on first visit.
const NftMarket = lazyWithRetry(() => import('@/pages/app/NftMarketPage'));
const MarketUsernames = lazyWithRetry(() => import('@/components/app/usernames/MarketUsernamesPart'));
const MarketAccounts = lazyWithRetry(() => import('@/components/app/accounts/MarketAccountsPart'));
const StoresBrowse = lazyWithRetry(() => import('@/components/app/stores/BrowseTab').then((m) => ({ default: m.BrowseTab })));

/** The Market's tabs. */
type Group = 'collect' | 'mine' | 'marketplace' | 'activity';
/** One part of a tab, shown in full. */
type Part = 'browse' | 'nfts' | 'drops' | 'accounts' | 'usernames' | 'stores';
type View = Group | Part;
const GROUP_OF: Record<View, Group> = {
  collect: 'collect', browse: 'collect', nfts: 'collect', drops: 'collect',
  mine: 'mine',
  marketplace: 'marketplace', accounts: 'marketplace', usernames: 'marketplace', stores: 'marketplace',
  activity: 'activity',
};
const SECTIONS: Record<'collect' | 'marketplace', OverviewSection[]> = {
  collect: ['browse', 'nfts', 'drops'],
  marketplace: ['accounts', 'usernames', 'stores'],
};
const MARKET_PARAMS = ['view', 'chain', 'contract', 'token', 'make'];
const viewOf = (p: URLSearchParams): View => {
  const asked = p.get('tab');
  // Portfolio became the Mine tab.
  if (asked === 'portfolio') return 'mine';
  return asked && Object.prototype.hasOwnProperty.call(GROUP_OF, asked) ? (asked as View) : 'collect';
};
const isPart = (v: View): v is Part => GROUP_OF[v] !== v;
const ON_PAGE = /^\/(app\/)?fractions\/?$/;


const MARKETPLACE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Riftn Marketplace',
  description: 'Buy and sell Riftn accounts, usernames and store goods in one place.',
  url: 'https://riftn.com/fractions?tab=marketplace',
};

const NFT_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: 'Riftn NFT Market',
  description: 'Buy, sell and make offers on NFTs on BNB Chain, Base and Ethereum. Every trade swaps the NFT and the payment in one step.',
  url: 'https://riftn.com/fractions?tab=nfts',
};

export default function FractionsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [view, setViewState] = useState<View>(() => viewOf(params));
  const group = GROUP_OF[view];
  const part: Part | null = isPart(view) ? view : null;
  // The island slot the NFT market portals its own tabs and filters into.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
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
    if (next === 'collect') p.delete('tab');
    else p.set('tab', next);
    // Only the old menu Activity link included wallet payments.
    if (next !== 'activity') p.delete('scope');
    // Market-only params do not belong to the other views.
    if (next !== 'nfts') MARKET_PARAMS.forEach((k) => p.delete(k));
    // Usernames, Accounts and Mine keep their own parts in ?sub=; a new view starts fresh.
    if (next !== view || (next !== 'usernames' && next !== 'accounts')) ['sub', 'username', 'handle'].forEach((k) => p.delete(k));
    for (const [k, v] of Object.entries(extra ?? {})) p.set(k, v);
    setParams(p, { replace: true });
  };
  const openFull = (next: View, extra?: Record<string, string>) => {
    setView(next, extra);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const openNft = (n: NftTarget) => openFull('nfts', { chain: String(n.chainId), contract: n.contract, token: n.tokenId });
  // A tab tap opens that tab; from one of its parts it goes back to the tab.
  const onTab = (next: Group) => {
    if (next !== view) openFull(next);
  };
  const { walletAddress } = useAuth();
  // Create (top right): a fraction is a minted post, so it opens the post
  // composer with Mint on; an NFT opens the market's own create flow.
  const [createOpen, setCreateOpen] = useState(false);
  const [nftKey, setNftKey] = useState(0);
  // Both make the NFT first, without posting it; posting is asked after.
  const startFraction = () => {
    setCreateOpen(false);
    openFull('nfts', { view: 'create', make: 'fraction' });
  };
  const startNft = () => {
    setCreateOpen(false);
    openFull('nfts', { view: 'create', make: 'nft' });
  };
  // Selling a handle or a whole account opens that part on its Sell tab.
  const [saleKey, setSaleKey] = useState(0);
  const startSale = (to: 'usernames' | 'accounts') => {
    setCreateOpen(false);
    setSaleKey((k) => k + 1);
    openFull(to, { sub: 'sell' });
  };
  const { data: openTrades } = useOpenTrades(walletAddress);

  // Open trades waiting on you: counted on the Mine tab.
  const needsAction =
    (openTrades?.toDeliver.length || 0) + (openTrades?.toPay.length || 0);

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
          url="https://riftn.com/fractions?tab=nfts"
          image="https://riftn.com/og/nfts.jpg"
          jsonLd={NFT_JSON_LD}
        />
      ) : view === 'accounts' ? (
        <SEOHead
          title={t('accounts.seoTitle')}
          description={t('accounts.seoDescription')}
          url="https://riftn.com/accounts"
          image="https://riftn.com/og/accounts.jpg"
        />
      ) : view === 'usernames' ? (
        <SEOHead
          title={t('usernames.seoTitle')}
          description={t('usernames.seoDescription')}
          url="https://riftn.com/usernames"
          image="https://riftn.com/og/usernames.jpg"
        />
      ) : group === 'marketplace' ? (
        <SEOHead
          title={t('fractions.marketplaceSeoTitle', { defaultValue: 'Marketplace: accounts, usernames and stores | Riftn' })}
          description={t('fractions.marketplaceSeoDescription', { defaultValue: 'Buy and sell Riftn accounts, usernames and store goods in one place, paid in tokens.' })}
          url="https://riftn.com/fractions?tab=marketplace"
          image="https://riftn.com/og/stores.jpg"
          jsonLd={MARKETPLACE_JSON_LD}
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
          url="https://riftn.com/app/fractions"
          image="https://riftn.com/og/fractions.jpg"
        />
      )}

      <PageIsland
        className={view === 'nfts' ? 'max-w-7xl mx-auto' : 'max-w-4xl mx-auto'}
        icon={
          <BrandIcon
            src="/theme-icons/system/market.webp"
            alt=""
            className="h-8 w-8 shrink-0 object-contain"
          />
        }
        title={t('nav.market', { defaultValue: 'Market' })}
        actions={
          <IslandAction label={t('fractions.create', { defaultValue: 'Create' })} onClick={() => setCreateOpen(true)}>
            <Plus className="h-[18px] w-[18px]" />
          </IslandAction>
        }
        back={part ? true : undefined}
        onBack={part ? () => openFull(group) : undefined}
        subtitle={view === 'browse' ? t('fractions.perUpload') : view === 'usernames' ? t('usernames.subtitle') : view === 'accounts' ? t('accounts.subtitle') : undefined}
        tabs={
          <PageTabs
            variant="underline"
            value={group}
            onChange={onTab}
            followSelection
            tabs={[
              { id: 'collect', label: t('fractions.tabCollect', { defaultValue: 'NFTs & Fractions' }), icon: 'nfts' },
              // Anything with a clock on it gets a count, so a delivery window
              // cannot quietly run out while the user is on another tab.
              { id: 'mine', label: t('fractions.tabMine', { defaultValue: 'Mine' }), icon: 'wallet', count: needsAction > 0 ? needsAction : undefined },
              { id: 'marketplace', label: t('fractions.tabMarketplace', { defaultValue: 'Marketplace' }), icon: 'stores' },
              { id: 'activity', label: t('fractions.tabActivity'), icon: 'stats' },
            ]}
          />
        }
      >
        {view === 'nfts' ? <div ref={setSlot} data-nft-island-slot className="space-y-2.5" /> : null}
      </PageIsland>

      <PageBody className={view === 'nfts' ? 'max-w-7xl mx-auto' : 'max-w-4xl mx-auto'}>
        {view === 'collect' || view === 'marketplace' ? (
          <FractionsOverview
            key={view}
            sections={SECTIONS[view]}
            titles={{
              browse: t('fractions.title'),
              nfts: t('nftMarket.shortTitle', { defaultValue: 'NFTs' }),
              drops: t('collect.dropsTab', { defaultValue: 'Drops' }),
              accounts: t('accounts.title'),
              usernames: t('usernames.title'),
              stores: t('stores.title'),
            }}
            onSeeAll={(id) => openFull(id as Part)}
            onOpenNft={openNft}
          />
        ) : null}
        {view === 'browse' && <BrowseFractionsTab />}
        {view === 'nfts' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <NftMarket key={nftKey} embedded islandSlot={slot} />
          </Suspense>
        )}
        {view === 'drops' && <DropsTab />}
        {view === 'accounts' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <MarketAccounts key={saleKey} />
          </Suspense>
        )}
        {view === 'usernames' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <MarketUsernames key={saleKey} />
          </Suspense>
        )}
        {view === 'stores' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <StoresBrowse />
          </Suspense>
        )}
        {view === 'mine' && (
          <MineTab
            initialPart={asMinePart(params.get('sub'))}
            onOpenNft={openNft}
            onOpenWallet={() => openFull('nfts', { view: 'sell' })}
            onOpenMaker={() => openFull('nfts', { view: 'create' })}
          />
        )}
        {view === 'activity' && <ActivityTab includePayments={params.get('scope') === 'all'} onOpenNft={openNft} />}
      </PageBody>

      <Drawer open={createOpen} onOpenChange={setCreateOpen}>
        <DrawerContent column glass className="border-t border-white/10">
          <DrawerHeader className="border-b border-white/10">
            <DrawerTitle className="text-white">{t('fractions.create', { defaultValue: 'Create' })}</DrawerTitle>
          </DrawerHeader>
          <div className="p-4">
            <button type="button" onClick={startFraction}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white hover:bg-white/10">
              <PieChart className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('fractions.createFraction', { defaultValue: 'Fraction' })}</span>
                <span className="block text-xs text-white/55">{t('nftCreate.kindFractionHint', { defaultValue: 'Split into 1K pieces people can buy and sell' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
            <button type="button" onClick={startNft}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white hover:bg-white/10">
              <Diamond className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('fractions.createNft', { defaultValue: 'NFT' })}</span>
                <span className="block text-xs text-white/55">{t('nftCreate.kindNftHint', { defaultValue: '1 of 1, or as many copies as you like' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
            <button type="button" onClick={() => startSale('usernames')}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white hover:bg-white/10">
              <AtSign className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('fractions.createUsername', { defaultValue: 'Username' })}</span>
                <span className="block text-xs text-white/55">{t('fractions.createUsernameHint', { defaultValue: 'Put a handle you own up for sale' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
            <button type="button" onClick={() => startSale('accounts')}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white hover:bg-white/10">
              <Users className="h-5 w-5 shrink-0" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">{t('fractions.createAccount', { defaultValue: 'Account' })}</span>
                <span className="block text-xs text-white/55">{t('fractions.createAccountHint', { defaultValue: 'Sell your whole account' })}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
