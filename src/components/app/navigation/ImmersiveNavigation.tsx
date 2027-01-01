import { Fragment, useEffect, useRef, useState } from 'react';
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
import { useRailHidden } from '@/hooks/use-nav-order';
import { useMenuGroupMoves } from '@/lib/menu-group-moves';
import { applyMenuGroupOrder, useMenuGroupOrder } from '@/lib/menu-group-order';
import { canManageAgents } from '@/lib/agent-access';
import { buildAvatarUrl } from '@/lib/media-url';
import { warmPostComposer } from '@/lib/preload-post-composer';
import { warmLoginSheet } from '../LoginModal';
import { NAV_LABEL_KEYS } from './SidebarNavItem';
import { DESKTOP_MENU_GROUPS, groupMenuItems } from './menu-groups';
import { navItemId } from './nav-item-id';
import { filterNavItems, exploreSearchHref, SEARCH_ONLY_ITEMS } from './nav-search';
import { isOwnProfilePath } from '@/lib/own-profile-path';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { ImmersiveHeader } from './ImmersiveHeader';
import { immersiveDestination, immersivePath } from '@/lib/immersive-destinations';
import { COMPACT_KEY, compactGuide, readCompact } from '@/lib/immersive-guide';

/** Over the groups until someone pins their own pages. */
const topPaths = ['/app', '/app/explore', '/app/messages', '/app/profile'];
/** The icon-only guide has no groups, so it keeps this list. */
const compactPaths = ['/app', '/app/explore', '/app/communities', '/app/messages', '/app/bookmarks',
  '/music', '/arcade', '/creator', '/app/profile', '/app/wallet', '/app/settings'];

const directory = [...NAV_ITEMS, ...SEARCH_ONLY_ITEMS.filter(item =>
  item.path !== '/live-studio' && !NAV_ITEMS.some(nav => nav.path === item.path))];

interface Props {
  onCreate: () => void;
  onSignOut: () => void;
  unread: number;
  messages: number;
}

function readPins(key: string): string[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(saved) && saved.every(p => typeof p === 'string')) return saved;
  } catch { /* Storage is optional. */ }
  return null;
}

/** The groups that are open: Main, until someone folds or opens one. */
const OPEN_KEY = 'immersive.desktop.groups';
function readOpen(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) || 'null');
    if (Array.isArray(saved) && saved.every(id => typeof id === 'string')) return saved;
  } catch { /* Storage is optional. */ }
  return ['main'];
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
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [savedPins, setPins] = useState(() => readPins(storage));
  const pins = savedPins ?? topPaths;
  const [open, setOpen] = useState(readOpen);
  const moves = useMenuGroupMoves();
  const groupOrder = useMenuGroupOrder();
  const { hidden } = useRailHidden();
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
  const collapsed = compactGuide(compact, narrow, path, search);
  const allowed = canManageAgents(walletAddress);
  const items = filterNavItems(directory, '', t, allowed);
  const results = query.trim() ? filterNavItems(NAV_ITEMS, query, t, allowed)
    .filter(item => item.path !== '/live-studio') : items;
  const pinned = (collapsed ? savedPins ?? compactPaths : pins).map(p => items.find(i => i.path === p)).filter((i): i is NavItem => !!i);
  // Every other page, under the same groups as the other themes' side menu. The bell is in the header.
  const groups = kids || collapsed ? [] : applyMenuGroupOrder(groupMenuItems(filterNavItems(NAV_ITEMS, '', t, allowed)
    .filter(item => item.path !== '/live-studio' && item.label !== 'Notifications'
      && !pins.includes(item.path) && !hidden.includes(navItemId(item))), moves, DESKTOP_MENU_GROUPS), groupOrder)
    .filter(group => group.items.length > 0);
  const listed = [...pinned, ...groups.flatMap(group => group.items)];
  const active = listed.find(i => i.path.includes('?') && i.path === path + search)
    ?? listed.find(i => immersivePath(i.path) === immersivePath(currentPath))
    ?? listed.find(i => parent && parent !== '/app' && immersivePath(i.path) === immersivePath(parent));
  const displayName = user?.displayName || user?.username || t('nav.profile');
  const avatar = user?.avatarImageUrl && user.address ? buildAvatarUrl(user.address, user.avatarImageUrl) : null;
  const label = (item: NavItem) => t(NAV_LABEL_KEYS[item.label] || item.label, item.label);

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
  function toggleGroup(id: string) {
    const next = open.includes(id) ? open.filter(other => other !== id) : [...open, id];
    setOpen(next);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* Keep this session. */ }
  }
  function move(index: number, step: number) {
    const next = pins.slice();
    next.splice(index + step, 0, ...next.splice(index, 1));
    save(next);
  }
  function link(item: NavItem, rail = false) {
    const count = item.label === 'Messages' ? messages : item.label === 'Notifications' ? unread : 0;
    return <Link key={item.path} to={item.path} aria-label={label(item)}
      aria-current={rail && active === item ? 'page' : undefined}
      data-im-badge={rail && count > 0 ? '' : undefined}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        dialog.current?.close();
        if (item.label === 'Profile' && !isAuthenticated) { event.preventDefault(); void Promise.resolve(connect()).catch(() => undefined); }
      }}>
      <item.icon className="size-[22px] shrink-0" />
      <span>{label(item)}</span>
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
      {(kids ? filterNavItems(NAV_ITEMS, '', t, allowed) : pinned).map(item => link(item, true))}
      {groups.map(group => {
        const shown = open.includes(group.id);
        return <Fragment key={group.id}>
          <button type="button" data-im-group={group.id} aria-expanded={shown} onClick={() => toggleGroup(group.id)}
            data-active={!shown && !!active && group.items.includes(active) ? '' : undefined}>
            <span>{t(group.labelKey, group.fallback)}</span>
            <Chevron aria-hidden />
          </button>
          {shown && group.items.map(item => link(item, true))}
        </Fragment>;
      })}
      {!kids && <button type="button" onClick={() => dialog.current?.showModal()} aria-label={t('sidebar.searchMenu')}>
        <LayoutGrid size={21} /><span>{t('sidebar.searchMenu')}</span>
      </button>}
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
        navigate(results[0]?.path ?? exploreSearchHref(query.trim()));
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
            {item.path !== '/app' && items.some(i => i.path === item.path) && <button type="button" aria-pressed={index >= 0}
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
