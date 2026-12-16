/**
 * riftn.com/nftmarket: the trader desk. Every collection in one dense table
 * with the live tape beside it; open one for its grid, sweep bar, depth and
 * offer ladder. Riftn Posts sit pinned at the top and sweep in one
 * transaction.
 *
 * URL: ?c=<collection slug | riftn>, ?tab=collections|riftn|activity.
 */
import { useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { ThemedIcon } from '@/components/app/war/WarHudIcon';
import { AuthContext } from '@/contexts/AuthContext';
import { FractionSearchResults } from '@/components/app/nft-market/FractionSearchResults';
import { RankingsDesk } from '@/components/app/nft-pro/RankingsDesk';
import { CollectionDesk } from '@/components/app/nft-pro/CollectionDesk';
import { LiveTape } from '@/components/app/nft-pro/LiveTape';
import {
  RIFTN, useDesk, useRankings, useRiftnRow, useWatchlist,
  type ProBoard, type ProChain, type ProPeriod, type Ranked,
} from '@/lib/market/proMarket';
import '@/components/app/nft-pro/nft-pro.css';

const PAGE_URL = 'https://riftn.com/nftmarket';
const OG_IMAGE = 'https://riftn.com/og/nftmarket.jpg';

type Tab = 'collections' | 'riftn' | 'activity';

export default function NftMarketProPage() {
  const { t } = useTranslation();
  const auth = useContext(AuthContext);
  const viewer = String(auth?.walletAddress ?? '').toLowerCase();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const slugParam = params.get('c') || '';
  const tab: Tab = tabParam === 'riftn' || tabParam === 'activity' ? tabParam : slugParam === RIFTN ? 'riftn' : 'collections';
  const slug = tab === 'riftn' ? RIFTN : tab === 'collections' ? slugParam : '';

  const [board, setBoard] = useState<ProBoard>('trending');
  const [period, setPeriod] = useState<ProPeriod>('24h');
  const [chain, setChain] = useState<ProChain>('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(search.trim()), 300);
    return () => window.clearTimeout(id);
  }, [search]);

  const listView = tab === 'collections' && !slug;
  const rankings = useRankings(board, period, chain, query, listView);
  const riftnRow = useRiftnRow(true);
  const watch = useWatchlist(viewer);
  const [riftnChain, setRiftnChain] = useState<number | null>(null);
  const riftnChainId = riftnChain ?? riftnRow.busiestChain;

  const rows: Ranked[] = useMemo(() => {
    if (board === 'saved' && query.length < 2) return watch.rows;
    const all = rankings.data?.rows ?? [];
    return chain ? all.filter((r) => !r.chain || r.chain === chain) : all;
  }, [board, query, watch.rows, rankings.data, chain]);

  const go = (next: { tab?: Tab; c?: string }) => {
    const p = new URLSearchParams(params);
    if (next.tab && next.tab !== 'collections') p.set('tab', next.tab); else p.delete('tab');
    if (next.c) p.set('c', next.c); else p.delete('c');
    setParams(p);
    window.scrollTo({ top: 0 });
  };
  const open = (s: string) => (s === RIFTN ? go({ tab: 'riftn' }) : go({ c: s }));

  // Header for an opened collection: from the table when we came from it,
  // otherwise (direct link) from the collection itself.
  const fromTable = rows.find((r) => r.slug === slug) || watch.rows.find((r) => r.slug === slug);
  const deskHead = useDesk(slug && slug !== RIFTN && !fromTable ? slug : '', 0, period, viewer, !!slug && slug !== RIFTN && !fromTable).head;
  const head = slug === RIFTN
    ? { name: t('nftMarket.dehubPostsName', { defaultValue: 'Riftn Posts' }), image: riftnRow.image, verified: true }
    : fromTable ?? deskHead ?? { name: slug, image: null, verified: false };

  const chains: Array<[ProChain, string]> = [
    ['', t('nftPro.allChains', { defaultValue: 'All chains' })],
    ['ethereum', 'Ethereum'],
    ['base', 'Base'],
  ];

  const title = slug && slug !== RIFTN ? `${head.name} | ${t('nftPro.metaShort', { defaultValue: 'NFT Market' })} | Riftn` : t('nftPro.metaTitle', { defaultValue: 'NFT Market: floors, offers and live sales | Riftn' });

  return (
    <>
      <SEOHead
        title={title}
        description={t('nftPro.metaDescription', { defaultValue: 'Trade NFTs like a pro on Riftn: every collection with floor, 1-day change, top offer and volume, a live tape of sales, and sweep the cheapest listings in one go.' })}
        url={slug ? `${PAGE_URL}?c=${encodeURIComponent(slug)}` : PAGE_URL}
        image={OG_IMAGE}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Riftn NFT Market',
          url: PAGE_URL,
          description: 'NFT collections ranked by floor, change, top offer and volume, with a live tape and sweep buying.',
          isPartOf: { '@type': 'WebSite', name: 'Riftn', url: 'https://riftn.com' },
        }}
      />
      <PageIsland
        back={!!slug && tab === 'collections'}
        onBack={slug && tab === 'collections' ? () => go({}) : undefined}
        backFallback="/nftmarket"
        icon={<ThemedIcon icon="nftmarket" alt="" className="h-[18px] w-[18px] object-contain" />}
        title={t('nftPro.title', { defaultValue: 'NFT Market' })}
        tabs={(
          <PageTabs<Tab>
            value={tab}
            onChange={(id) => go({ tab: id })}
            tabs={[
              { id: 'collections', label: t('nftPro.tabCollections', { defaultValue: 'Collections' }) },
              { id: 'riftn', label: t('nftMarket.dehubPostsName', { defaultValue: 'Riftn Posts' }) },
              { id: 'activity', label: t('nftPro.tabActivity', { defaultValue: 'Live' }) },
            ]}
          />
        )}
      >
        {listView ? (
          <div className="nft-pro flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('nftPro.search', { defaultValue: 'Search collections' })}
              className="nft-pro-input h-10 min-w-0 flex-1 basis-full text-[16px] md:basis-0 md:text-[14px]"
            />
            <div className="flex min-w-0 max-w-full gap-1.5 scrollbar-hide overflow-x-auto">
              {chains.map(([id, name]) => (
                <button key={id || 'all'} type="button" data-kit-chip data-size="sm" data-active={chain === id ? 'true' : undefined} onClick={() => setChain(id)}>
                  {name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </PageIsland>
      <PageBody className="nft-pro mx-auto w-full">
        {tab === 'activity' ? (
          <section data-page-bento className="nft-pro-pane mx-auto max-w-2xl rounded-2xl bg-zinc-900">
            <LiveTape />
          </section>
        ) : slug ? (
          <CollectionDesk
            key={slug}
            slug={slug}
            name={head.name}
            image={head.image}
            verified={head.verified}
            period={period}
            viewer={viewer}
            chainId={riftnChainId}
            chains={riftnRow.chains}
            setChainId={setRiftnChain}
          />
        ) : (
          <>
          {query ? <div className="mb-3 empty:hidden"><FractionSearchResults search={query} /></div> : null}
          <RankingsDesk
            rows={rows}
            riftn={riftnRow}
            board={board}
            setBoard={setBoard}
            period={period}
            setPeriod={setPeriod}
            loading={rankings.isLoading || (rankings.isFetching && !rankings.data)}
            error={rankings.isError}
            watching={watch.has}
            toggleWatch={watch.toggle}
            onOpen={open}
            showRiftn={!query && !chain && board !== 'saved'}
          />
          </>
        )}
      </PageBody>
    </>
  );
}
