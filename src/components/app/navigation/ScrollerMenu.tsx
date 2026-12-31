import { lazy, Suspense, useMemo, useState, type HTMLAttributes, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import Bell from '@/components/ui/cut-icons/alerts';
import Friends from '@/components/ui/cut-icons/communities';
import Following from '@/components/ui/cut-icons/add-account';
import GetApp from '@/components/ui/cut-icons/get-the-app';
import House from '@/components/ui/cut-icons/home';
import Live from '@/components/ui/cut-icons/live';
import MessageEnvelope from '@/components/ui/cut-icons/message-envelope';
import Menu from '@/components/ui/cut-icons/menu';
import More from '@/components/ui/cut-icons/more';
import Plus from '@/components/ui/cut-icons/add';
import Search from '@/components/ui/cut-icons/search';
import Tokens from '@/components/ui/cut-icons/coins';
import User from '@/components/ui/cut-icons/profile';
import Explore from '@/components/ui/cut-icons/world';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useSidebarCollapse } from '@/contexts/SidebarCollapseContext';
import { useCustomUnreadCount } from '@/hooks/use-custom-notifications';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useUnreadNotificationCount } from '@/hooks/use-notifications';
import { usePublicChatMenuCount } from '@/hooks/use-public-chat-unread';
import { getFollowList } from '@/lib/api/dehub/social';
import { useDmUnreadCount } from '@/lib/dm-unread-store';
import { formatCount } from '@/lib/format-count';
import { isHomePath } from '@/lib/home-path';
import { buildAvatarUrl } from '@/lib/media-url';
import { menuPath } from '@/lib/menu-path';
import { isOwnProfilePath } from '@/lib/own-profile-path';
import { personHandle, personName, initialOf } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import { preloadRoute } from '@/lib/route-preload';
import { scrollerPageLayout } from '@/lib/scroller-pages';
import { openScrollerSource } from '@/lib/scroller-source';
import { openNotificationsDrawer } from '../NotificationsDrawer';

const MoreMenu = lazy(() => import('./ScrollerMoreMenu').then(m => ({ default: m.ScrollerMoreMenu })));

export interface ScrollerMenuFeed {
  live: boolean;
  following: boolean;
  forYou: boolean;
  onForYou: () => void;
  followingPress: HTMLAttributes<HTMLButtonElement>;
  activityOpen: boolean;
  /** Opens the feed's own options (what to show, playback). */
  options: ReactNode;
}

function Row({ to, icon, label, active, badge, onClick }: {
  to?: string; icon: ReactNode; label: string; active?: boolean; badge?: number; onClick?: () => void;
}) {
  const body = <>
    <i className="scroller-glyph">{icon}{!!badge && <b>{badge > 99 ? '99+' : formatCount(badge)}</b>}</i>
    <span>{label}</span>
  </>;
  if (!to) return <button type="button" onClick={onClick} aria-current={active ? 'page' : undefined} aria-label={label} title={label}>{body}</button>;
  return (
    <Link to={to} aria-label={label} title={label} aria-current={active ? 'page' : undefined} onClick={onClick}
      onPointerEnter={() => preloadRoute(to)} onFocus={() => preloadRoute(to)}>{body}</Link>
  );
}

/** The one Scroller menu on desktop: beside Home's slides and on every other page. */
export function ScrollerMenu({ feed, onCreate }: {
  feed?: ScrollerMenuFeed; onCreate?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated, user, walletAddress, openLoginModal } = useAuth();
  const { isCollapsed, toggleCollapse } = useSidebarCollapse();
  const kids = useKidsModeLock();
  const path = menuPath(pathname);
  const home = isHomePath(pathname);
  const narrow = !feed && scrollerPageLayout(path) === 'mini';
  const compact = isCollapsed || narrow;
  const { data: unread } = useUnreadNotificationCount();
  const { data: custom } = useCustomUnreadCount();
  const messages = useDmUnreadCount() + usePublicChatMenuCount();
  const [more, setMore] = useState(false);
  const [moreLoaded, setMoreLoaded] = useState(false);
  const follows = useQuery({
    queryKey: ['scroller-menu-following', walletAddress?.toLowerCase()],
    queryFn: () => getFollowList(walletAddress!, 'following', { page: 1, limit: 8, sortBy: 'createdAt', sortOrder: 'desc' }),
    enabled: isAuthenticated && !!walletAddress && !compact && !kids,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const people = useMemo(() => (follows.data?.items ?? []).filter(p => p.username).slice(0, 8), [follows.data]);
  const at = (to: string) => path === to || path.startsWith(to + '/');
  const avatar = user?.avatarImageUrl && user.address ? buildAvatarUrl(user.address, user.avatarImageUrl) : undefined;
  const signedIn = (to: string) => () => { if (isAuthenticated) navigate(to); else openLoginModal(); };

  return (
    <nav className="scroller-menu" data-shorts-scrollable data-compact={compact || undefined}
      aria-label={t('nav.home')} onPointerDown={e => e.stopPropagation()}>
      <div className="scroller-menu-top">
        <div className="scroller-brand">
          <button type="button" aria-label={t('nav.home')} onClick={() => {
            if (home) window.dispatchEvent(new CustomEvent('home-refresh'));
            else navigate('/app');
          }}>
            {compact
              ? <img src="/brand/riftn-icon-white.svg" width={26} height={26} alt="Riftn" />
              : <img data-riftn-logo="word" src="/brand/riftn-wordmark-white.svg" height={24} alt="Riftn" />}
          </button>
          {!narrow && <button className="scroller-collapse" onClick={toggleCollapse}
            aria-expanded={!compact} aria-label={t('copy.041aefc44394', 'Toggle sidebar')}><Menu size={19} /></button>}
        </div>
        <form role="search" onSubmit={e => {
          e.preventDefault();
          const q = String(new FormData(e.currentTarget).get('q') || '').trim();
          navigate('/app/explore' + (q ? '?q=' + encodeURIComponent(q) : ''));
        }}>
          <button type="submit" aria-label={t('common.search')}><Search size={20} /></button>
          <input name="q" type="search" placeholder={t('common.search')} aria-label={t('common.search')} />
        </form>
        {feed?.options}
        {feed ? <>
          <button type="button" onClick={feed.onForYou} aria-pressed={feed.forYou} title={t('filters.forYou')} aria-label={t('filters.forYou')}>
            <i className="scroller-glyph"><House /></i><span>{t('filters.forYou')}</span>
          </button>
        </> : <Row icon={<House />} label={t('filters.forYou')} active={home} onClick={() => { openScrollerSource('foryou'); navigate('/app'); }} />}
        <Row to="/app/explore" icon={<Explore />} label={t('nav.explore')} active={at('/app/explore')} />
        {feed
          ? <button type="button" {...feed.followingPress} aria-expanded={feed.following ? feed.activityOpen : undefined} aria-pressed={feed.following}
              title={t('filters.following')} aria-label={t('filters.following')}>
              <i className="scroller-glyph"><Following /></i><span>{t('filters.following')}</span>
            </button>
          : <Row icon={<Following />} label={t('filters.following')} onClick={() => {
              if (!isAuthenticated) { openLoginModal(); return; }
              openScrollerSource('following');
              navigate('/app');
            }} />}
        {!kids && <Row to="/app/friends" icon={<Friends />} label={t('chatTabs.sFriends', 'Friends')} active={at('/app/friends')} />}
        <Row icon={<Live />} label={t('scrollerMenu.live', { defaultValue: 'Live' })} active={feed?.live} onClick={() => { openScrollerSource('live'); if (!home) navigate('/app'); }} />
        <Row to="/app/messages" icon={<MessageEnvelope />} label={t('nav.messages')} active={at('/app/messages')} badge={messages} />
        <Row icon={<Bell />} label={t('nav.notifications')} active={at('/app/notifications')} badge={(unread?.total ?? 0) + (custom ?? 0)} onClick={openNotificationsDrawer} />
        <Row icon={<Plus />} label={t('nav.create')} active={at('/app/upload')} onClick={onCreate && isAuthenticated ? onCreate : signedIn('/app/upload')} />
        {isAuthenticated && <Row to="/app/profile" active={path === '/app/profile' || isOwnProfilePath(path)} label={t('nav.profile')} icon={
          <Avatar className="scroller-me"><AvatarImage src={avatar} alt="" className="object-cover" /><AvatarFallback><User /></AvatarFallback></Avatar>
        } />}
        <button type="button" aria-haspopup="dialog" aria-expanded={more} aria-label={t('scrollerMenu.more', { defaultValue: 'More' })}
          title={t('scrollerMenu.more', { defaultValue: 'More' })} onClick={() => { setMoreLoaded(true); setMore(true); }}>
          <i className="scroller-glyph"><More /></i><span>{t('scrollerMenu.more', { defaultValue: 'More' })}</span>
        </button>
        {!isAuthenticated && <button className="scroller-login" onClick={() => openLoginModal()} aria-label={t('nav.login')}>
          <User /><span>{t('nav.login')}</span>
        </button>}
        {!compact && people.length > 0 && <section className="scroller-follows">
          <h2>{t('scrollerMenu.followingAccounts', { defaultValue: 'Following accounts' })}</h2>
          {people.map(person => (
            <Link key={person.address} to={profilePath(person.username)}>
              <Avatar><AvatarImage src={buildAvatarUrl(person.address, person.avatarImageUrl || person.avatarUrl)} alt="" className="object-cover" />
                <AvatarFallback>{initialOf(personName(person))}</AvatarFallback></Avatar>
              <span><b>{personName(person)}</b><small>{personHandle(person)}</small></span>
            </Link>
          ))}
        </section>}
      </div>
      {!kids && <div className="scroller-menu-foot">
        <Link to="/app/buy" title={t('nav.buyDhb')} aria-label={t('nav.buyDhb')}><Tokens /><span>{t('scrollerMenu.getTokens', { defaultValue: 'Get tokens' })}</span></Link>
        <Link to="/download" title={t('nav.getTheApp')} aria-label={t('nav.getTheApp')}><GetApp /><span>{t('scrollerMenu.getApp', { defaultValue: 'Get app' })}</span></Link>
      </div>}
      {moreLoaded && <Suspense fallback={null}><MoreMenu open={more} onOpenChange={setMore} /></Suspense>}
    </nav>
  );
}

/** The menu as a column of the app shell. Home's slides bring their own copy. */
export function ScrollerRail({ onCreate }: { onCreate: () => void }) {
  return <div className="scroller-menu-host"><ScrollerMenu onCreate={onCreate} /></div>;
}
