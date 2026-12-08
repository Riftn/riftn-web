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
 * The main view (no `?tab=`) is one scrolling page with every part in tab
 * order, each in a fixed row with "See all"; the tab bar follows the scroll
 * and a tab tap scrolls to its part. `?tab=<id>` is that part's full view.
 */

import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShoppingBag, Activity, AtSign, Gem, Loader2, Sparkles, Users } from "lucide-react";
import Wallet from "@/components/ui/cut-icons/wallet";
import Plus from "@/components/ui/cut-icons/add";
import Diamond from "@/components/ui/cut-icons/diamond";
import PieChart from "@/components/ui/cut-icons/fractions";
import ChevronRight from "@/components/ui/cut-icons/next";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { BrowseFractionsTab } from '@/components/app/fractions/BrowseFractionsTab';
import { PortfolioTab } from '@/components/app/fractions/PortfolioTab';
import { ActivityTab } from '@/components/app/fractions/ActivityTab';
import { DropsTab } from '@/components/app/collect/DropsTab';
import { FractionsOverview, type NftTarget } from '@/components/app/fractions/FractionsOverview';
import { useOpenTrades } from '@/hooks/use-fraction-marketplace';
import { useAuth } from '@/contexts/AuthContext';
import { BrandIcon } from '@/components/app/war/WarHudIcon';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

// The market is the heavier half (Seaport builder, viem); load it on first visit.
const NftMarket = lazyWithRetry(() => import('@/pages/app/NftMarketPage'));
const MarketUsernames = lazyWithRetry(() => import('@/components/app/usernames/MarketUsernamesPart'));
const MarketAccounts = lazyWithRetry(() => import('@/components/app/accounts/MarketAccountsPart'));

type Tab = 'browse' | 'nfts' | 'drops' | 'accounts' | 'usernames' | 'portfolio' | 'activity';
const TABS: Tab[] = ['browse', 'nfts', 'drops', 'accounts', 'usernames', 'portfolio', 'activity'];
/** The main view, every part on one page, or one part in full. */
type View = 'overview' | Tab;
const MARKET_PARAMS = ['view', 'chain', 'contract', 'token', 'make'];
const viewOf = (p: URLSearchParams): View => {
  const asked = p.get('tab') as Tab | null;
  return asked && TABS.includes(asked) ? asked : 'overview';
};
/**
 * Which part is current at scroll position `y`. Parts too near the bottom to
 * ever reach the bar share the last stretch of the page evenly, so each still
 * gets its turn before the end.
 */
function activeAt(y: number, starts: number[], max: number): number {
  const at = starts.map((v, i) => (i === 0 ? 0 : Math.max(0, v)));
  let stuck = at.findIndex((v) => v > max - 1);
  if (stuck > 0) {
    // Start sharing earlier when the stretch left is too short to notice each turn.
    while (stuck > 1 && (max - at[stuck - 1]) / (at.length - stuck) < 72) stuck--;
    const from = at[stuck - 1];
    const share = (Math.max(max, from) - from) / (at.length - stuck);
    for (let i = stuck; i < at.length; i++) at[i] = from + (i - stuck + 1) * share;
  }
  let current = 0;
  for (let i = 0; i < at.length; i++) if (at[i] <= y + 1) current = i;
  return current;
}
const ON_PAGE = /^\/(app\/)?fractions\/?$/;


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
  const tab: Tab | null = view === 'overview' ? null : view;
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

  const rootRef = useRef<HTMLDivElement>(null);
  // The part the tab bar shows on the main view: follows the scroll, or the
  // tab just tapped until the person scrolls again themselves.
  const [spy, setSpy] = useState<Tab>('browse');
  const lockRef = useRef<Tab | null>(null);
  const pendingScroll = useRef<Tab | null>(null);
  const reduceMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const scrollToSection = useCallback((id: Tab, smooth: boolean) => {
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-fr-section="${id}"]`);
    if (!el) return;
    lockRef.current = id;
    setSpy(id);
    if (id === 'browse') window.scrollTo({ top: 0, behavior: smooth && !reduceMotion ? 'smooth' : 'instant' });
    else el.scrollIntoView({ behavior: smooth && !reduceMotion ? 'smooth' : 'instant', block: 'start' });
  }, [reduceMotion]);

  const setView = (next: View, extra?: Record<string, string>) => {
    setViewState(next);
    const p = new URLSearchParams(window.location.search);
    if (next === 'overview') p.delete('tab');
    else p.set('tab', next);
    // Only the main menu's Activity link includes wallet payments.
    p.delete('scope');
    // Market-only params do not belong to the other views.
    if (next !== 'nfts') MARKET_PARAMS.forEach((k) => p.delete(k));
    // Usernames and Accounts keep their own parts in ?sub=; a new view starts fresh.
    if (next !== view || (next !== 'usernames' && next !== 'accounts')) ['sub', 'username', 'handle'].forEach((k) => p.delete(k));
    for (const [k, v] of Object.entries(extra ?? {})) p.set(k, v);
    setParams(p, { replace: true });
  };
  const openFull = (next: Tab, extra?: Record<string, string>) => {
    setView(next, extra);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const backToOverview = (at: Tab) => {
    pendingScroll.current = at;
    setView('overview');
  };
  const openNft = (n: NftTarget) => openFull('nfts', { chain: String(n.chainId), contract: n.contract, token: n.tokenId });
  // A tab tap on the main view scrolls to its part; from a full view it goes
  // back to the main view, at that part.
  const onTab = (next: Tab) => {
    if (next === 'nfts' && view !== 'nfts') openFull('nfts');
    else if (view === 'overview') scrollToSection(next, true);
    else backToOverview(next);
  };

  useLayoutEffect(() => {
    if (view !== 'overview' || !pendingScroll.current) return;
    const at = pendingScroll.current;
    pendingScroll.current = null;
    scrollToSection(at, false);
  }, [view, scrollToSection]);

  useEffect(() => {
    if (view !== 'overview' || !onPage) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const root = rootRef.current;
      if (!root) return;
      const island = root.querySelector<HTMLElement>('[data-feed-nav-outer]');
      const stick = island ? (parseFloat(getComputedStyle(island).top) || 0) + island.offsetHeight : 0;
      root.style.setProperty('--fr-stick', `${Math.round(stick + 8)}px`);
      if (lockRef.current) return;
      const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-fr-section]'));
      if (!sections.length) return;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      // Where each part would start being current: as it passes just under the bar.
      const starts = sections.map((el) => el.getBoundingClientRect().top + y - stick - 48);
      setSpy(sections[activeAt(y, starts, max)].dataset.frSection as Tab);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    // The person scrolling themselves hands the bar back to the scroll.
    const release = () => { lockRef.current = null; };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    inputs.forEach((e) => window.addEventListener(e, release, { passive: true }));
    measure();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      inputs.forEach((e) => window.removeEventListener(e, release));
    };
  }, [view, onPage]);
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
  const startSale = (part: 'usernames' | 'accounts') => {
    setCreateOpen(false);
    setSaleKey((k) => k + 1);
    openFull(part, { sub: 'sell' });
  };
  const { data: openTrades } = useOpenTrades(walletAddress);

  // Anything with a clock on it gets a count on the tab, so a delivery window
  // cannot quietly run out while the user is on a different tab.
  const needsAction =
    (openTrades?.toDeliver.length || 0) + (openTrades?.toPay.length || 0);

  return (
    <div ref={rootRef} className="min-h-screen">
      {tab === 'drops' ? (
        <SEOHead
          title={t('collect.seoTitle', { defaultValue: 'Weekly NFT drop: hand-picked Riftn posts to collect | Riftn' })}
          description={t('collect.seoDescription', {
            defaultValue: 'A fresh set of minted Riftn posts every Monday, live auctions and this week\'s market numbers. Collect a copy and unlock what the creator left for owners.',
          })}
          url="https://riftn.com/fractions?tab=drops"
          image="https://riftn.com/og/nfts.jpg"
        />
      ) : tab === 'nfts' ? (
        <SEOHead
          title={t('nftMarket.seoTitle', { defaultValue: 'NFT Market: buy and sell NFTs on BNB and Base | Riftn' })}
          description={t('nftMarket.seoDescription', {
            defaultValue: 'Buy, sell and make offers on NFTs on BNB Chain and Base. Pay in BNB, ETH or tokens. Every trade swaps the NFT and the payment in one step.',
          })}
          url="https://riftn.com/fractions?tab=nfts"
          image="https://riftn.com/og/nfts.jpg"
          jsonLd={NFT_JSON_LD}
        />
      ) : tab === 'accounts' ? (
        <SEOHead
          title={t('accounts.seoTitle')}
          description={t('accounts.seoDescription')}
          url="https://riftn.com/accounts"
          image="https://riftn.com/og/accounts.jpg"
        />
      ) : tab === 'usernames' ? (
        <SEOHead
          title={t('usernames.seoTitle')}
          description={t('usernames.seoDescription')}
          url="https://riftn.com/usernames"
          image="https://riftn.com/og/usernames.jpg"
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
        className={tab === 'nfts' ? 'max-w-7xl mx-auto' : 'max-w-4xl mx-auto'}
        icon={
          <BrandIcon
            src="/theme-icons/system/fractions.webp"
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
        back={tab ? true : undefined}
        onBack={tab ? () => backToOverview(tab) : undefined}
        subtitle={tab === 'browse' ? t('fractions.perUpload') : tab === 'usernames' ? t('usernames.subtitle') : tab === 'accounts' ? t('accounts.subtitle') : undefined}
        tabs={
          <PageTabs
            variant="underline"
            value={tab ?? spy}
            onChange={onTab}
            followSelection
            tabs={[
              { id: 'browse', label: t('fractions.title'), icon: <ShoppingBag className="h-4 w-4" /> },
              { id: 'nfts', label: t('nftMarket.shortTitle', { defaultValue: 'NFTs' }), icon: <Gem className="h-4 w-4" /> },
              { id: 'drops', label: t('collect.dropsTab', { defaultValue: 'Drops' }), icon: <Sparkles className="h-4 w-4" /> },
              { id: 'accounts', label: t('accounts.title'), icon: <Users className="h-4 w-4" /> },
              { id: 'usernames', label: t('usernames.title'), icon: <AtSign className="h-4 w-4" /> },
              {
                id: 'portfolio',
                label: needsAction > 0 ? t('fractions.tabPortfolioCount', { count: needsAction }) : t('fractions.tabPortfolio'),
                icon: <Wallet className="h-4 w-4" />,
              },
              { id: 'activity', label: t('fractions.tabActivity'), icon: <Activity className="h-4 w-4" /> },
            ]}
          />
        }
      >
        {tab === 'nfts' ? <div ref={setSlot} data-nft-island-slot className="space-y-2.5" /> : null}
      </PageIsland>

      <PageBody className={tab === 'nfts' ? 'max-w-7xl mx-auto' : 'max-w-4xl mx-auto'}>
        {view === 'overview' && (
          <FractionsOverview
            sections={TABS}
            titles={{
              browse: t('fractions.title'),
              nfts: t('nftMarket.shortTitle', { defaultValue: 'NFTs' }),
              drops: t('collect.dropsTab', { defaultValue: 'Drops' }),
              accounts: t('accounts.title'),
              usernames: t('usernames.title'),
              portfolio: needsAction > 0 ? t('fractions.tabPortfolioCount', { count: needsAction }) : t('fractions.tabPortfolio'),
              activity: t('fractions.tabActivity'),
            }}
            onSeeAll={openFull}
            onOpenNft={openNft}
          />
        )}
        {tab === 'browse' && <BrowseFractionsTab />}
        {tab === 'nfts' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <NftMarket key={nftKey} embedded islandSlot={slot} />
          </Suspense>
        )}
        {tab === 'drops' && <DropsTab />}
        {tab === 'accounts' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <MarketAccounts key={saleKey} />
          </Suspense>
        )}
        {tab === 'usernames' && (
          <Suspense fallback={<div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-500" /></div>}>
            <MarketUsernames key={saleKey} />
          </Suspense>
        )}
        {tab === 'portfolio' && <PortfolioTab />}
        {tab === 'activity' && <ActivityTab includePayments={params.get('scope') === 'all'} onOpenNft={openNft} />}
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
