import { CardFrost } from '@/components/app/feeds/CardFrost';
import { PageSearch } from '@/components/app/navigation/ImmersiveSearch';
import { useImmersiveDesktop, useListColumns } from '@/lib/feed-view-mode';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation as _useCopy } from 'react-i18next';
import { useSurfaceDraft } from '@/hooks/use-surface-draft';
import { BrandIcon, ThemedIcon } from '@/components/app/war/WarHudIcon';
import { useState, useEffect, useRef, useCallback, type TouchEvent } from 'react';
import { ChevronDown, Loader2 } from "lucide-react";
import RefreshCw from "@/components/ui/cut-icons/refresh";
import Trash2 from "@/components/ui/cut-icons/delete";

import Search from "@/components/ui/cut-icons/search";

import { BookmarksEmptyContent } from '@/components/app/bookmarks/BookmarksEmptyContent';
import { BookmarkFoldersPanel } from '@/components/app/bookmarks/BookmarkFoldersPanel';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { AuthGate } from '@/components/app/AuthGate';
import { useBookmarks, useClearWatchHistory, BookmarkType } from '@/hooks/use-bookmarks';
import { Skeleton } from '@/components/ui/skeleton';
import { VideoCard } from '@/components/app/cards/VideoCard';
import { ImageCard } from '@/components/app/cards/ImageCard';
import { PostCard } from '@/components/app/cards/PostCard';
import { MasonrySegment } from '@/components/app/feeds/MasonrySegment';
import type { FeedItem } from '@/types/feed.types';
import bookmark3dIcon from '@/assets/icons/bookmark-3d-icon.webp';
import { useTranslation } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { IslandAction, PageBody, PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { SWIPE_BACK_EDGE } from '@/lib/swipe-back';

type LibraryTab = 'all' | 'folders' | 'liked' | 'history';
type SavedKind = Exclude<BookmarkType, 'folders' | 'liked' | 'history'>;
type SavedOrder = 'saved' | 'newest' | 'oldest';

// Four places, always in view. What kind of post and in which order are two
// small menus on Saved, not more tabs (Requests edd96c79).
const TABS: { value: LibraryTab; labelKey: string }[] = [
  { value: 'all', labelKey: 'bookmarks.saved' },
  { value: 'folders', labelKey: 'bookmarks.folders' },
  { value: 'liked', labelKey: 'bookmarks.liked' },
  { value: 'history', labelKey: 'bookmarks.history' },
];
const KINDS: { value: SavedKind; labelKey: string }[] = [
  { value: 'all', labelKey: 'bookmarks.everything' },
  { value: 'images', labelKey: 'bookmarks.images' },
  { value: 'videos', labelKey: 'bookmarks.videos' },
  { value: 'music', labelKey: 'bookmarks.music' },
  { value: 'text', labelKey: 'bookmarks.textPosts' },
  { value: 'ppv', labelKey: 'bookmarks.paid' },
];
const ORDERS: { value: SavedOrder; labelKey: string }[] = [
  { value: 'saved', labelKey: 'bookmarks.lastSaved' },
  { value: 'newest', labelKey: 'bookmarks.newestPosts' },
  { value: 'oldest', labelKey: 'bookmarks.oldestPosts' },
];

function LibraryMenu<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; labelKey: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-kit-button="quiet" className="inline-flex items-center gap-1.5" title={label}>
          {t(options.find((option) => option.value === value)!.labelKey)}
          <ChevronDown className="h-4 w-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[180px]">
        <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>{t(option.labelKey)}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const SWIPE_DISTANCE = 50;
const SWIPE_RATIO = 1.5;
const SWIPE_EXCLUDED = '[data-no-swipe], [data-swipe-back-ignore], input, textarea, select, [contenteditable], [role="slider"], video, canvas, iframe, [draggable="true"]';

function canStartTabSwipe(target: EventTarget, surface: HTMLElement) {
  if (!(target instanceof Element) || !surface.contains(target) || target.closest(SWIPE_EXCLUDED)) return false;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed) return false;
  for (let node: Element | null = target; node && node !== surface; node = node.parentElement) {
    const { overflowX, touchAction } = getComputedStyle(node);
    if (touchAction === 'none') return false;
    if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth + 1) return false;
  }
  return true;
}

function FeedItemRenderer({ item }: { item: FeedItem }) {
  const card = item.type === 'video' ? <VideoCard video={item} />
    : item.type === 'image' ? <ImageCard post={item} />
    : item.type === 'post' ? <PostCard post={item} />
    : null;
  if (!card) return null;
  return (
    <div data-feed-item data-cinematic={item.type} className="rounded-xl border border-white/[0.12] bg-white/[0.03] p-3">
      <CardFrost />
      {card}
    </div>
  );
}

/** Rough card heights for the wide layout, used until each card is measured. */
const CARD_ESTIMATE: Partial<Record<FeedItem['type'], number>> = { video: 360, image: 520, post: 200 };

function BookmarksSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-white/[0.12] bg-white/[0.03] p-3">
          <div className="pb-3 flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-avatar" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-1/3 bg-white/[0.06]" />
              <Skeleton className="h-3 w-1/4 bg-white/[0.06]" />
            </div>
          </div>
          <Skeleton className="aspect-video w-full rounded-lg bg-white/[0.06]" />
          <div className="pt-3 space-y-2">
            <Skeleton className="h-4 w-3/4 bg-white/[0.06]" />
            <Skeleton className="h-3 w-1/2 bg-white/[0.06]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function BookmarksPage() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const [tab, setTab] = useState<LibraryTab>('all');
  const [kind, setKind] = useState<SavedKind>('all');
  const [order, setOrder] = useState<SavedOrder>('saved');
  const activeTab: BookmarkType = tab === 'all' ? kind : tab;
  const immersive = useImmersiveDesktop();
  const columns = useListColumns();
  const location = useLocation();
  const navigate = useNavigate();
  // Immersive desktop keeps the view in the address, so Back returns to it.
  function changeView(next: BookmarkType, sort: SavedOrder = order) {
    const params = new URLSearchParams(location.search);
    params.set('tab', next);
    params.set('order', sort);
    navigate({ pathname: location.pathname, search: params.toString() });
  }
  useEffect(() => {
    if (!immersive) return;
    const params = new URLSearchParams(location.search);
    const view = params.get('tab');
    setTab(TABS.find((entry) => entry.value === view)?.value ?? 'all');
    setKind(KINDS.find((entry) => entry.value === view)?.value ?? 'all');
    setOrder(ORDERS.find((entry) => entry.value === params.get('order'))?.value ?? 'saved');
  }, [immersive, location.search]);
  const swipeStart = useRef<{ id: number; x: number; y: number; rtl: boolean; horizontal: boolean } | null>(null);
  const clearHistory = useClearWatchHistory();
  const [searchQuery, setSearchQuery] = useSurfaceDraft("pages/app/BookmarksPage.tsx:searchQuery", '');
  const { isAuthenticated } = useAuth();
  const { 
    bookmarks, 
    totalCount, 
    isLoading, 
    isError, 
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useBookmarks(activeTab, searchQuery, order === 'saved' ? undefined : order);

  // Infinite scroll observer
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const isFetchingRef = useRef(false);

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage && !isFetchingRef.current) {
      isFetchingRef.current = true;
      fetchNextPage().finally(() => {
        isFetchingRef.current = false;
      });
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Search and the type tabs narrow what is already loaded. With nothing left to
  // show there is no list to scroll, so keep loading until something matches.
  const searchingMore = bookmarks.length === 0 && !!hasNextPage && !isError;
  useEffect(() => {
    if (searchingMore) handleLoadMore();
  }, [searchingMore, handleLoadMore]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadMore();
        }
      },
      { threshold: 0.1, rootMargin: '200px' }
    );

    if (loadMoreRef.current) {
      observer.observe(loadMoreRef.current);
    }

    return () => observer.disconnect();
  }, [handleLoadMore]);

  const handleSwipeStart = (event: TouchEvent<HTMLDivElement>) => {
    swipeStart.current = null;
    if (event.touches.length !== 1 || !canStartTabSwipe(event.target, event.currentTarget)) return;
    const touch = event.touches[0];
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const fromLeadingEdge = rtl ? window.innerWidth - touch.clientX : touch.clientX;
    if (fromLeadingEdge <= SWIPE_BACK_EDGE) return;
    swipeStart.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY, rtl, horizontal: false };
  };

  const handleSwipeMove = (event: TouchEvent<HTMLDivElement>) => {
    const origin = swipeStart.current;
    if (!origin) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== origin.id) {
      swipeStart.current = null;
      return;
    }
    if (origin.horizontal) return;
    const dx = Math.abs(touch.clientX - origin.x);
    const dy = Math.abs(touch.clientY - origin.y);
    if (Math.max(dx, dy) < 14) return;
    if (dx >= dy * SWIPE_RATIO) origin.horizontal = true;
    else swipeStart.current = null;
  };

  const handleSwipeEnd = (event: TouchEvent<HTMLDivElement>) => {
    const origin = swipeStart.current;
    swipeStart.current = null;
    if (!origin?.horizontal || event.touches.length !== 0) return;
    const touch = event.changedTouches[0];
    if (!touch || touch.identifier !== origin.id) return;
    const dx = touch.clientX - origin.x;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(touch.clientY - origin.y) * SWIPE_RATIO) return;
    const step = (origin.rtl ? dx > 0 : dx < 0) ? 1 : -1;
    setTab((current) => TABS[TABS.findIndex((entry) => entry.value === current) + step]?.value ?? current);
  };

  // Block access for unauthenticated users
  if (!isAuthenticated) {
    return (
      <AuthGate description={t('bookmarks.loginDescription')} />
    );
  }

  return (
    <div className="min-h-screen">
      <SEOHead title={_copy("copy.cbcd913ec117", { defaultValue: "Bookmarks: Your Saved Content" })} description={_copy("copy.db7e42a2da74", { defaultValue: "Access your saved posts, liked content, watch history and pay-per-view purchases all in one place on Riftn. Never lose track of content you love." })} url="https://riftn.com/app/bookmarks" />
      <h1 className="sr-only">{_copy("copy.bfa085c123ed", { defaultValue: "Riftn Bookmarks — Decentralised Social Media, Censorship Resistant & Freedom of Speech" })}</h1>
      <PageIsland
        icon={<BrandIcon src={bookmark3dIcon} alt={t('nav.bookmarks')} className="h-8 w-8 object-contain" />}
        title={t('bookmarks.title')}
        subtitle={activeTab !== 'all' ? undefined : totalCount === 1 ? t('bookmarks.savedCount', { count: totalCount }) : t('bookmarks.savedCountPlural', { count: totalCount })}
        actions={
          <>
            {activeTab === 'history' && (
              <IslandAction
                label={_copy("copy.496121494e4a", { defaultValue: "Clear history" })}
                onClick={() => {
                  if (confirm(_copy("copy.7312b2b203d9", { defaultValue: "Clear all watch history?" }))) clearHistory.mutate();
                }}
                disabled={clearHistory.isPending}
              >
                <Trash2 className={`h-[18px] w-[18px] ${clearHistory.isPending ? 'opacity-50' : ''}`} />
              </IslandAction>
            )}
            {/* Phones: the four tabs need the room. Tapping the open tab refreshes. */}
            <span className="hidden sm:contents">
              <IslandAction label={t('bookmarks.refresh')} onClick={() => refetch()}>
                <RefreshCw className={`h-[18px] w-[18px] ${isLoading ? 'animate-spin' : ''}`} />
              </IslandAction>
            </span>
          </>
        }
        tabs={
          immersive ? (
            <div data-im-library-controls>
              <PageTabs value={tab} onChange={(id) => changeView(id)}
                tabs={TABS.map((entry) => ({ id: entry.value, label: t(entry.labelKey) }))} />
              {tab === 'all' && (
                <select aria-label={t('bookmarks.typeMenu')} value={kind} onChange={(event) => changeView(event.target.value as SavedKind)}>
                  {KINDS.map((entry) => <option key={entry.value} value={entry.value}>{t(entry.labelKey)}</option>)}
                </select>
              )}
              {tab === 'all' && kind !== 'ppv' && (
                <select aria-label={t('bookmarks.orderMenu')} value={order} onChange={(event) => changeView(kind, event.target.value as SavedOrder)}>
                  {ORDERS.map((entry) => <option key={entry.value} value={entry.value}>{t(entry.labelKey)}</option>)}
                </select>
              )}
            </div>
          ) : (
            <PageTabs
              value={tab}
              onChange={(next) => (next === tab ? void refetch() : setTab(next))}
              followSelection
              tabs={TABS.map((entry) => ({ id: entry.value, label: t(entry.labelKey) }))}
            />
          )
        }
      >
        {/* Search */}
          <PageSearch path="/bookmarks">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <Input
              type="search"
              placeholder={t('bookmarks.searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500 rounded-xl"
            />
          </div>
          </PageSearch>
      </PageIsland>

      {/* Content Area */}
      <PageBody
        data-tab-swipe
        onTouchStart={handleSwipeStart}
        onTouchMove={handleSwipeMove}
        onTouchEnd={handleSwipeEnd}
        onTouchCancel={() => { swipeStart.current = null; }}
      >
      {tab === 'all' && !immersive && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <LibraryMenu<SavedKind> label={t('bookmarks.typeMenu')} options={KINDS} value={kind} onChange={setKind} />
          {/* Paid posts come from purchases, which have one order. */}
          {kind !== 'ppv' && (
            <LibraryMenu<SavedOrder> label={t('bookmarks.orderMenu')} options={ORDERS} value={order} onChange={setOrder} />
          )}
        </div>
      )}
      {tab === 'history' && (
        <p className="mb-3 px-3 text-sm text-zinc-400">{t('bookmarks.historyNote')}</p>
      )}
      {activeTab === 'folders' ? (
        <div data-page-bento data-kit-section className="bg-zinc-900 p-3 sm:p-4">
          <BookmarkFoldersPanel />
        </div>
      ) : isLoading || searchingMore ? (
        <BookmarksSkeleton />
      ) : isError ? (
        <div data-page-bento data-kit-section className="bg-zinc-900 p-8 sm:p-12 flex flex-col items-center justify-center min-h-[400px]">
          <div className="text-center">
            <ThemedIcon icon="bookmarks" alt="" className="w-16 h-16 object-contain mx-auto mb-6 opacity-80" />
            <h2 className="text-xl font-bold text-white mb-3">{t('bookmarks.failedToLoad')}</h2>
            <p className="text-zinc-500 max-w-sm mb-4">
              {t('bookmarks.errorMessage')}
            </p>
            <button
              onClick={() => refetch()}
              className="px-4 py-2 bg-gradient-to-br from-white/20 via-white/10 to-white/5 backdrop-blur-xl border border-white/30 text-white shadow-[0_8px_32px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(255,255,255,0.1)] hover:from-white/30 hover:via-white/15 hover:to-white/10 rounded-lg font-medium transition-colors"
            >
              {t('bookmarks.tryAgain')}
            </button>
          </div>
        </div>
      ) : bookmarks.length === 0 ? (
        <div data-page-bento data-kit-section className="bg-zinc-900 p-8 sm:p-12 flex flex-col items-center justify-center min-h-[400px]">
          <BookmarksEmptyContent activeTab={activeTab} searchQuery={searchQuery} />
        </div>
      ) : (
        <div data-kit-flat-skip data-bookmark-library className="space-y-4">
          {immersive ? (
            <MasonrySegment
              colCount={columns}
              gap={18}
              items={bookmarks.map((item) => <FeedItemRenderer key={item.id} item={item} />)}
              estimates={bookmarks.map((item) => CARD_ESTIMATE[item.type] ?? 320)}
            />
          ) : bookmarks.map((item, index) => (
            // Below-fold cards skip layout/paint until scrolled near
            <div
              key={item.id}
              data-bookmark-entry
              style={index < 3 ? undefined : { contentVisibility: 'auto', containIntrinsicSize: 'auto 320px' }}
            >
              <FeedItemRenderer item={item} />
            </div>
          ))}
          
          {/* Infinite scroll trigger */}
          <div ref={loadMoreRef} className="h-10 flex items-center justify-center">
            {isFetchingNextPage && (
              <Loader2 className="w-6 h-6 text-zinc-500 animate-spin" />
            )}
          </div>
          
          {/* End of list indicator */}
          {!hasNextPage && bookmarks.length > 0 && (
            <div className="py-8 text-center text-zinc-500 text-sm">
              {t('bookmarks.reachedEnd')}
            </div>
          )}
        </div>
      )}
      </PageBody>
    </div>
  );
}
