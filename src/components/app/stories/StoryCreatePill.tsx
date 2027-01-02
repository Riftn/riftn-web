/**
 * The ask bar that takes the shelf's place while nobody has a Moment up.
 *
 * "What's on today?" starts a post, the camera and live buttons go straight
 * to a Moment or a livestream, and + lists every way to create: Moment,
 * Post, Build, Create NFT, Go live and Status. Phones get a sheet from the bottom; desktop
 * gets a menu under the +. Every option opens its real flow.
 */
import { lazy, Suspense, useContext, useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import Add from '@/components/ui/cut-icons/add';
import { useCreateNftShortcut } from '@/hooks/use-create-nft-shortcut';
import Camera from '@/components/ui/cut-icons/camera';
import Edit from '@/components/ui/cut-icons/edit';
import Lightbulb from '@/components/ui/cut-icons/feature-requests';
import Live from '@/components/ui/cut-icons/live';
import Mic from '@/components/ui/cut-icons/mic';
import Chat from '@/components/ui/cut-icons/chat';
import Diamond from '@/components/ui/cut-icons/diamond';
import { UNSAFE_NavigationContext, useInRouterContext } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { QueryClientContext } from '@tanstack/react-query';
import { preloadGoLive } from '@/lib/go-live-preload';
import { postingCommunity } from '@/lib/posting-community';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { isUploadPath } from '@/features/post/page/types';
import { openStageModal } from '@/contexts/StageContext';
import { useStoriesStore } from '@/store/storiesStore';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import { getPostQuota, type PostQuotaStatus } from '@/lib/api/dehub';
import { formatCount } from '@/lib/format-count';
import { TodayBar, TodayCreateButton } from './TodayBar';
import '@/styles/stories.css';

const PostModal = lazy(() => import('@/features/post/PostModal').then(m => ({ default: m.PostModal })));
const StoryStatusLauncher = lazy(() => import('./StoryStatusLauncher'));

type Kind = 'moment' | 'post' | 'build' | 'nft' | 'live' | 'stage' | 'status';
type IconType = ComponentType<{ className?: string }>;

const OPTIONS: ReadonlyArray<{ kind: Kind; icon: IconType; label: string }> = [
  { kind: 'moment', icon: Camera, label: 'Story' },
  { kind: 'post', icon: Edit, label: 'Post' },
  { kind: 'build', icon: Lightbulb, label: 'Build' },
  { kind: 'nft', icon: Diamond, label: 'Create NFT' },
  { kind: 'live', icon: Live, label: 'Go live' },
  { kind: 'status', icon: Chat, label: 'Status' },
];

const LIVE_OPTIONS: typeof OPTIONS = [
  { kind: 'stage', icon: Mic, label: 'Audio' },
  { kind: 'live', icon: Live, label: 'Video' },
];

/** Exit motion length; the menu stays mounted until it ends. */
const CLOSE_MS = 200;

/**
 * The create menu and every flow it opens, shared by the ask bar (empty row)
 * and the Create tile (row with Moments or lives up).
 */
function useCreateMenu(onPost?: () => void) {
  const { visible: showNft } = useCreateNftShortcut();
  const [choosingLive, setChoosingLive] = useState(false);
  const { t } = useTranslation();
  const { walletAddress, user, isAuthenticated, openLoginModal } = useAuth();
  const { openPostModal } = useGlobalDropZone();
  const openCreator = useStoriesStore(s => s.openCreator);
  const [menu, setMenu] = useState<'closed' | 'open' | 'closing'>('closed');
  const [liveOpen, setLiveOpen] = useState(false);
  const [liveMounted, setLiveMounted] = useState(false);
  // Bumped on each Status pick; the launcher mounts on the first and stays.
  const [statusNonce, setStatusNonce] = useState(0);
  const [anchor, setAnchor] = useState<{ top: number; right?: number; left?: number } | null>(null);

  const closeMenu = () => setMenu(m => (m === 'open' ? 'closing' : m));
  useEffect(() => {
    if (menu !== 'closing') return;
    const id = window.setTimeout(() => setMenu('closed'), CLOSE_MS);
    return () => window.clearTimeout(id);
  }, [menu]);
  useEffect(() => {
    if (menu !== 'open') return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMenu(); };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', closeMenu);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', closeMenu);
    };
  }, [menu]);

  const me = useMemo<StoryAuthor | null>(() => {
    if (!walletAddress) return null;
    const u = user as { username?: string; displayName?: string; avatarImageUrl?: string; avatarUrl?: string } | null;
    return { address: walletAddress, username: u?.username ?? null, displayName: u?.displayName ?? null, avatarImageUrl: u?.avatarImageUrl || u?.avatarUrl || null };
  }, [walletAddress, user]);
  const firstName = (me?.displayName || me?.username || '').trim().split(/\s+/)[0] || '';

  // The NFT maker is a page. A bare render (tests) has no router: plain link.
  const inRouter = useInRouterContext();
  const nav = useContext(UNSAFE_NavigationContext);
  const go = (to: string) => {
    if (inRouter && nav?.navigator) nav.navigator.push(to);
    else window.location.assign(to);
  };

  const pick = (kind: Kind) => {
    if (kind === 'build') {
      setMenu('closed');
      if (isAuthenticated) go('/build?compose=request');
      else openLoginModal();
      return;
    }
    closeMenu();
    // Immersive on a computer makes all of these on one page.
    if (document.querySelector('[data-im-guide]') && nav?.navigator) {
      const here = isUploadPath(window.location.pathname);
      const to = `/app/upload?type=${kind === 'moment' ? 'story' : kind}`;
      if (here) nav.navigator.replace(to, window.history.state?.usr);
      else nav.navigator.push(to, { from: window.location.pathname + window.location.search, community: postingCommunity() });
      return;
    }
    if (kind === 'nft') {
      if (isAuthenticated) go('/fractions?tab=nfts&view=create&make=1');
      else openLoginModal();
      return;
    }
    if (kind === 'moment') {
      if (isAuthenticated) openCreator();
      else openLoginModal();
    }
    else if (kind === 'post') (onPost ?? openPostModal)();
    else if (kind === 'live') { setLiveMounted(true); setLiveOpen(true); }
    else if (kind === 'stage') openStageModal('create');
    else if (kind === 'status') {
      // Without an account there is no Status to write: the tap did nothing.
      if (isAuthenticated && walletAddress) setStatusNonce(n => n + 1);
      else openLoginModal();
    }
  };

  // Optional: a bare render (tests, previews) has no query client, and the
  // warm-up is only a head start, so it simply skips the prefetch there.
  const queryClient = useContext(QueryClientContext);
  const warmLive = () => preloadGoLive(queryClient, walletAddress);

  // How many of today's posts still reach the home feed, shown under Post.
  // Read when the menu opens (same cache key the mint sheet uses); nothing
  // shows until it lands or when it can't be read, never a made-up zero.
  const [quota, setQuota] = useState<{ address: string; quota: PostQuotaStatus } | null>(null);
  const readQuota = () => {
    const address = walletAddress?.toLowerCase();
    if (!isAuthenticated || !address) return;
    const read = queryClient
      ? queryClient.fetchQuery({ queryKey: ['post-quota', address], queryFn: getPostQuota, staleTime: 15_000 })
      : getPostQuota();
    read.then(q => { if (q) setQuota({ address, quota: q }); }).catch(() => {});
  };
  const myQuota = quota && quota.address === walletAddress?.toLowerCase() ? quota.quota : null;
  const postHint = (() => {
    const total = myQuota?.textPostsPerDay;
    if (!isAuthenticated || typeof total !== 'number' || total <= 0) return null;
    const left = Math.max(0, Math.min(total, total - (myQuota?.textPostsUsed ?? 0)));
    return left > 0
      ? t('mintChain.homePostsLeft', { defaultValue: '{{left}} of {{total}} home feed posts left today', left: formatCount(left), total: formatCount(total) })
      : t('mintChain.homePostsNone', { defaultValue: 'No home feed posts left today. New posts go to your profile' });
  })();

  // Desktop drops the menu under the button that opened it.
  const openMenu = (from: HTMLElement | null, align: 'left' | 'right' = 'right') => {
    setChoosingLive(false);
    warmLive();
    // The Moment creator is its own chunk now (not warmed with the viewer):
    // start it while the menu is open so picking Moment opens at once.
    void import('./StoriesHost').then(m => m.loadStoryCreator()).catch(() => {});
    readQuota();
    const r = from?.getBoundingClientRect();
    if (r) setAnchor(align === 'right'
      ? { top: r.bottom + 8, right: Math.max(12, window.innerWidth - r.right) }
      : { top: r.bottom + 8, left: Math.max(12, r.left) });
    setMenu('open');
  };
  const toggle = (from: HTMLElement | null, align: 'left' | 'right' = 'right') => (menu === 'open' ? closeMenu() : openMenu(from, align));

  const label = (kind: Kind, fallback: string) =>
    t(kind === 'build' ? 'nav.featureRequests' : `stories.ask.${kind}`, { defaultValue: fallback });
  const goLive = t('createPage.do.live', { defaultValue: 'Go live' });
  const createLabel = t('stories.ask.create', { defaultValue: 'Create' });
  const menuTitle = choosingLive ? goLive : createLabel;
  const options = choosingLive ? LIVE_OPTIONS : OPTIONS.filter(o => o.kind !== 'nft' || showNft);
  const menuLabel = (kind: Kind, fallback: string) => {
    if (kind === 'stage') return t('filters.audio', { defaultValue: 'Audio' });
    if (kind === 'live') return choosingLive ? t('createPage.type.video', { defaultValue: 'Video' }) : goLive;
    if (kind === 'nft') return t('nftCreate.kindTitle', { defaultValue: fallback });
    return label(kind, fallback);
  };

  const elements = (
    <>
      {menu !== 'closed' && createPortal(
        <div data-stories data-ask-layer data-state={menu}>
          <div data-ask-scrim onClick={closeMenu} />
          <div
            data-ask-menu
            role="menu"
            aria-label={menuTitle}
            style={anchor ? ({
              '--ask-top': `${anchor.top}px`,
              ...(anchor.right != null ? { '--ask-right': `${anchor.right}px` } : { '--ask-left': `${anchor.left}px`, '--ask-right': 'auto' }),
            } as unknown as CSSProperties) : undefined}
          >
            <span data-ask-grab aria-hidden="true" />
            <div data-ask-title>{menuTitle}</div>
            {options.map(({ kind, icon: Icon, label: fallback }) => (
              <button key={kind} type="button" role="menuitem" data-ask-row={kind} onPointerEnter={kind === 'live' ? warmLive : undefined}
                onClick={() => kind === 'live' && !choosingLive ? setChoosingLive(true) : pick(kind)}>
                <span data-ask-row-icon><Icon className="h-5 w-5" /></span>
                <span data-ask-row-text>
                  <b>{menuLabel(kind, fallback)}</b>
                  {kind === 'post' && postHint ? <span data-ask-hint="home-allowance">{postHint}</span> : null}
                </span>
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
      {liveMounted && (
        <Suspense fallback={null}>
          <PostModal isOpen={liveOpen} onClose={() => setLiveOpen(false)} initialLiveMode="video" />
        </Suspense>
      )}
      {statusNonce > 0 && me && (
        <Suspense fallback={null}>
          <StoryStatusLauncher me={me} nonce={statusNonce} />
        </Suspense>
      )}
    </>
  );

  return { menuOpen: menu === 'open', toggle, pick, label, createLabel, firstName, elements, warmLive };
}


/** The ask bar that stands in for the row while nobody has a Moment up. */
export function StoryCreatePill() {
  const { t } = useTranslation();
  const { menuOpen, toggle, pick, label, createLabel, firstName, elements, warmLive } = useCreateMenu();
  const addRef = useRef<HTMLButtonElement>(null);

  return (
    <div data-stories data-create-ask>
      <TodayBar paused={menuOpen}>
        <button type="button" data-ask-prompt onClick={() => pick('post')}>
          {firstName
            ? t('stories.ask.promptNamed', { name: firstName, defaultValue: "What's on today, {{name}}?" })
            : t('stories.ask.prompt', { defaultValue: "What's on today?" })}
        </button>
        <button type="button" data-ask-icon aria-label={label('moment', 'Story')} onClick={() => pick('moment')}>
          <Camera className="h-5 w-5" />
        </button>
        <button type="button" data-ask-icon aria-label={label('live', 'Live')} onPointerEnter={event => { if (event.pointerType === 'mouse') warmLive(); }} onClick={() => pick('live')}>
          <Live className="h-5 w-5" />
        </button>
        <button
          ref={addRef}
          type="button"
          data-ask-add
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={createLabel}
          onClick={() => toggle(addRef.current)}
        >
          <span data-ask-key><Add className="h-5 w-5" /></span>
        </button>
      </TodayBar>
      {elements}
    </div>
  );
}

/** Faces only, nothing of yours up: your picture with the + on it opens the menu. */
export function StoryCreateFace({ children }: { children: ReactNode }) {
  const { menuOpen, toggle, createLabel, elements } = useCreateMenu();
  return (
    <>
      <button type="button" data-story-tile data-kind="create" data-own-face data-plus="" aria-haspopup="menu" aria-expanded={menuOpen}
        aria-label={createLabel} onClick={event => toggle(event.currentTarget, 'left')}>
        {children}
        <span data-own-plus aria-hidden="true"><Add /></span>
      </button>
      {elements}
    </>
  );
}

/** Faces only, your story up: the + on your own circle. */
export function StoryCreatePlus() {
  const { menuOpen, toggle, createLabel, elements } = useCreateMenu();
  return (
    <>
      <button type="button" data-own-plus aria-haspopup="menu" aria-expanded={menuOpen} aria-label={createLabel}
        onClick={event => toggle(event.currentTarget, 'left')}>
        <Add />
      </button>
      {elements}
    </>
  );
}

/** First tile of the row while Moments or lives are up: a centred + that opens the same menu. */
export function StoryCreateTile() {
  const { menuOpen, toggle, createLabel, elements } = useCreateMenu();
  return (
    <>
      <TodayCreateButton menuOpen={menuOpen} label={createLabel} onCreate={button => toggle(button, 'left')}>
        <Add />
      </TodayCreateButton>
      {elements}
    </>
  );
}

/**
 * The same menu for a Create button that lives outside Home. Loaded on the
 * first press; every new `press` opens or closes it under `anchor`.
 */
export function CreateMenu({ anchor, press, onPost, onOpenChange }: {
  anchor: HTMLElement | null;
  press: number;
  onPost: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { menuOpen, toggle, elements } = useCreateMenu(onPost);
  const handled = useRef(0);
  useEffect(() => {
    if (handled.current === press) return;
    handled.current = press;
    toggle(anchor);
  }, [press, anchor, toggle]);
  useEffect(() => { onOpenChange(menuOpen); }, [menuOpen, onOpenChange]);
  return elements;
}
