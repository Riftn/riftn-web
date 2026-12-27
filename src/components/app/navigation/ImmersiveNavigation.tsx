import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Pencil, Radio as RadioIcon } from 'lucide-react';
import Live from '@/components/ui/cut-icons/live';
import { useShortsEnabled } from '@/contexts/ShortsEnabledContext';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Chevron from '@/components/ui/cut-icons/next';
import Add from '@/components/ui/cut-icons/add';
import Check from '@/components/ui/cut-icons/check';
import LayoutGrid from '@/components/ui/cut-icons/apps';
import X from '@/components/ui/cut-icons/close';
import { NAV_ITEMS } from '@/constants/app.constants';
import type { NavItem } from '@/types/app.types';
import { useAuth, useIsConnecting } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { canManageAgents } from '@/lib/agent-access';
import { buildAvatarUrl } from '@/lib/media-url';
import { warmPostComposer } from '@/lib/preload-post-composer';
import { warmLoginSheet } from '../LoginModal';
import { NAV_LABEL_KEYS } from './SidebarNavItem';
import { filterNavItems, exploreSearchHref, SEARCH_ONLY_ITEMS } from './nav-search';
import { isOwnProfilePath } from '@/lib/own-profile-path';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { ImmersiveHeader } from './ImmersiveHeader';
import { immersiveDestination, immersivePath } from '@/lib/immersive-destinations';

const Subscriptions = lazy(() => import('./ImmersiveSubscriptions'));
const initialPaths = ['/app', '/app/friends', '/app/messages', '/app/bookmarks', '/app/communities'];
const livePath = '/app?feed=live';
const radioPath = '/app/music?tab=radio';
const primary = ['/app', '/shorts', livePath, '/arcade', radioPath];
const shortcuts: NavItem[] = [
  { icon: Live, label: 'Live', path: livePath },
  { icon: RadioIcon, label: 'Radio', path: radioPath },
];

function liveSelected() {
  try { return JSON.parse(sessionStorage.getItem('home-feed-state') || '{}')?.tab === 'live'; }
  catch { return false; }
}

const directory = [...NAV_ITEMS, ...SEARCH_ONLY_ITEMS.filter(item =>
  item.path !== '/live-studio' && !NAV_ITEMS.some(nav => nav.path === item.path))];

interface Props {
  onCreate: () => void;
  onSignOut: () => void;
  unread: number;
  messages: number;
}

function readPins(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(saved) && saved.every(p => typeof p === 'string')) {
      return ['/app', ...saved.filter(p => !primary.includes(p))];
    }
  } catch { /* Storage is optional. */ }
  return initialPaths;
}

/** Whether the menu was left folded or open; null until someone picks. */
const COMPACT_KEY = 'immersive.desktop.compact';
function readCompact(): boolean | null {
  try {
    const saved = localStorage.getItem(COMPACT_KEY);
    return saved === null ? null : saved === 'true';
  } catch { return null; }
}

export function ImmersiveNavigation(props: Props) {
  const { walletAddress } = useAuth();
  const storage = 'immersive.desktop.pins.' + (walletAddress || 'guest');
  return <Guide key={storage} storage={storage} {...props} />;
}

function Guide({ storage, onCreate, onSignOut, unread, messages }: Props & { storage: string }) {
  const { t } = useTranslation();
  const { user, walletAddress, isAuthenticated, connect, needsSignature } = useAuth();
  const isConnecting = useIsConnecting();
  const kids = useKidsModeLock();
  const { shortsEnabled } = useShortsEnabled();
  const [onLive, setOnLive] = useState(liveSelected);
  useEffect(() => {
    const sync = () => setOnLive(liveSelected());
    window.addEventListener('home-tab-changed', sync);
    return () => window.removeEventListener('home-tab-changed', sync);
  }, []);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [pins, setPins] = useState(() => readPins(storage));
  const [query, setQuery] = useState('');
  const [compact, setCompact] = useState<boolean | null>(readCompact);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1312);
  const dialog = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLElement>(null);
  const path = immersivePath(pathname);
  const home = isHomeFeedRoute(pathname);
  const ownChannel = isAuthenticated && isOwnProfilePath(pathname);
  const currentPath = home ? '/app' : ownChannel ? '/profile' : path;
  const parent = ownChannel ? '/app' : immersiveDestination(pathname)?.parent;
  const collapsed = compact ?? (narrow || (path === '/messages' && new URLSearchParams(search).has('chat')));
  const allowed = canManageAgents(walletAddress);
  const items = filterNavItems(directory, '', t, allowed);
  const available = [...items, ...shortcuts].filter(item => shortsEnabled || item.path !== '/shorts');
  const term = query.trim().replace(/riftn\s+games/i, 'Arcade');
  const results = term ? filterNavItems(available, term, t, allowed)
    .filter(item => item.path !== '/live-studio' && (shortsEnabled || item.path !== '/shorts')) : available;
  const resolve = (paths: string[]) => paths.map(p => available.find(i => i.path === p)).filter((i): i is NavItem => !!i);
  const top = kids ? filterNavItems(NAV_ITEMS, '', t, allowed) : resolve(primary);
  const pinned = kids ? [] : resolve(pins.slice(1));
  const links = [...top, ...pinned];
  const selected = pathname === '/shorts' ? '/shorts'
    : (pathname === '/app' || pathname === '/') && onLive ? livePath
    : path === '/music' && new URLSearchParams(search).get('tab') === 'radio' ? radioPath : currentPath;
  const active = links.find(i => i.path === selected)
    ?? links.find(i => i.path.includes('?') && i.path === path + search)
    ?? links.find(i => immersivePath(i.path) === immersivePath(currentPath))
    ?? links.find(i => parent && parent !== '/app' && immersivePath(i.path) === immersivePath(parent));
  const displayName = user?.displayName || user?.username || t('nav.profile');
  const avatar = user?.avatarImageUrl && user.address ? buildAvatarUrl(user.address, user.avatarImageUrl) : null;
  const label = (item: NavItem) => item.path === '/arcade' ? 'Riftn Games'
    : t(NAV_LABEL_KEYS[item.label] || item.label, item.label);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1312px)');
    const change = () => setNarrow(!mq.matches);
    mq.addEventListener('change', change);
    return () => mq.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    dialog.current?.close();
    setQuery('');
    const nav = menu.current;
    const row = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && row && (row.offsetTop < nav.scrollTop || row.offsetTop + row.offsetHeight > nav.scrollTop + nav.clientHeight)) {
      nav.scrollTop = row.offsetTop - nav.clientHeight / 2;
    }
  }, [pathname, search]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || kids ||
        document.querySelector('dialog[open], [role="dialog"]') ||
        (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]'))) return;
      if (event.key !== '/') return;
      const field = document.querySelector<HTMLInputElement>('[data-immersive-header] form input');
      const local = document.querySelector<HTMLInputElement>('[data-im-search] input');
      if (local || field) { event.preventDefault(); (local ?? field)?.focus(); }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [kids]);

  function toggleCompact() {
    const next = !collapsed;
    setCompact(next);
    try { localStorage.setItem(COMPACT_KEY, String(next)); } catch { /* Keep this session. */ }
  }
  function save(next: string[]) {
    setPins(next);
    try { localStorage.setItem(storage, JSON.stringify(next)); } catch { /* Keep this session. */ }
  }
  function move(index: number, step: number) {
    const next = pins.slice();
    next.splice(index + step, 0, ...next.splice(index, 1));
    save(next);
  }
  function link(item: NavItem, rail = false) {
    const count = item.label === 'Messages' ? messages : item.label === 'Notifications' ? unread : 0;
    return <Link key={item.path} to={item.path} aria-label={label(item)}
      state={!kids && item.path === '/app' ? { guideHome: true } : undefined}
      aria-current={rail && active === item ? 'page' : undefined}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        dialog.current?.close();
        if (item.label === 'Profile' && !isAuthenticated) { event.preventDefault(); void Promise.resolve(connect()).catch(() => undefined); }
      }}>
      <item.icon className="size-[22px] shrink-0" />
      {(!collapsed || !rail) && <span translate={item.path === '/arcade' ? 'no' : undefined}>{label(item)}</span>}
      {count > 0 && <b>{count > 99 ? '99+' : count}</b>}
    </Link>;
  }

  return <>
    <ImmersiveHeader post={!kids && !home} guide={{ collapsed, toggle: toggleCompact, parent: parent ?? '/app', kids }}
      onHome={() => {
        if (path === '/') window.dispatchEvent(new CustomEvent('home-refresh'));
        else navigate('/app');
      }} onCreate={() => {
        if (isAuthenticated) onCreate();
        else void Promise.resolve(connect()).catch(() => undefined);
      }} onWarm={() => isAuthenticated ? warmPostComposer() : warmLoginSheet()}
      actionLabel={isAuthenticated ? t('nav.create') : isConnecting ? t('nav.connecting') : needsSignature ? t('nav.signMessage') : t('nav.login')}
      connecting={isConnecting} signedIn={isAuthenticated}
      account={isAuthenticated && !kids ? { name: displayName, avatar, unread, messages } : undefined} />
    <nav ref={menu} data-im-guide data-compact={collapsed || undefined} aria-label={t('sidebar.searchMenu')}>
      {top.map(item => link(item, true))}
      {!kids && <>
        {!collapsed && <div data-im-guide-heading>
          {t('sidebar.pinned', 'Pinned')}
          <button type="button" onClick={() => dialog.current?.showModal()} aria-label={t('sidebar.editPins', 'Edit pins')}>
            <Pencil size={15} />
          </button>
        </div>}
        {pinned.map(item => link(item, true))}
        {isAuthenticated && walletAddress && !collapsed && <Suspense fallback={null}>
          <Subscriptions key={walletAddress} wallet={walletAddress.toLowerCase()} />
        </Suspense>}
        <button type="button" data-im-all onClick={() => dialog.current?.showModal()} aria-label={t('sidebar.destinations', 'All destinations')}>
          <LayoutGrid size={21} />{!collapsed && <span>{t('sidebar.destinations', 'All destinations')}</span>}
        </button>
      </>}
    </nav>
    {!kids && <dialog data-im-directory ref={dialog} aria-label={t('sidebar.searchMenu')} onClose={() => setQuery('')}
      onKeyDownCapture={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.close();
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          event.currentTarget.close();
        }
      }}>
      <form onSubmit={event => {
        event.preventDefault();
        if (!query.trim()) return;
        dialog.current?.close();
        const target = results[0]?.path ?? exploreSearchHref(query.trim());
        navigate(target, { state: target === '/app' ? { guideHome: true } : undefined });
      }}>
        <input autoFocus type="text" inputMode="search" autoComplete="off" name="destination" aria-label={t('sidebar.searchMenu')} placeholder={t('sidebar.searchMenu')}
          value={query} onChange={event => setQuery(event.target.value)} />
        <button type="button" aria-label={t('common.close')} onClick={() => dialog.current?.close()}><X size={20} /></button>
      </form>
      <div data-im-directory-list>
        {results.map(item => {
          const index = pins.indexOf(item.path);
          return <div key={item.path}>
            {link(item)}
            {index > 0 && <button type="button" aria-label={label(item) + ' ↑'} disabled={index === 1} onClick={() => move(index, -1)}><Chevron className="-rotate-90" size={16} /></button>}
            {index > 0 && <button type="button" aria-label={label(item) + ' ↓'} disabled={index === pins.length - 1} onClick={() => move(index, 1)}><Chevron className="rotate-90" size={16} /></button>}
            {!primary.includes(item.path) && items.some(i => i.path === item.path) && <button type="button" aria-pressed={index >= 0}
              aria-label={label(item) + ' · ' + t('sidebar.searchMenu')}
              onClick={() => save(index >= 0 ? pins.filter(p => p !== item.path) : [...pins, item.path])}>
              {index >= 0 ? <Check size={17} /> : <Add size={17} />}
            </button>}
          </div>;
        })}
        {query.trim() && <Link to={exploreSearchHref(query.trim())} onClick={() => dialog.current?.close()}>{t('common.search')} “{query}”</Link>}
        {isAuthenticated && <button type="button" onClick={() => { dialog.current?.close(); onSignOut(); }}>{t('settings.logOut')}</button>}
      </div>
    </dialog>}
  </>;
}
