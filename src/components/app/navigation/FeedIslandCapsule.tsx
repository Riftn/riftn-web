import { answerFirst } from '@/lib/answer-first';
import { useAppTheme } from '@/contexts/ThemeContext';
import { followSelection } from '@/lib/immersive-rail';
import { isHomeFeedRoute } from '@/lib/home-routes';
import { isHomePath } from '@/lib/home-path';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { scrollDocumentToSmooth } from '@/lib/document-scroll';
import Search from '@/components/ui/cut-icons/search';
import MessageEnvelope from '@/components/ui/cut-icons/message-envelope';
import wordmark from '@/assets/riftn-wordmark-desktop-white.png';
import { useChatInboxToggle } from '@/hooks/use-chat-inbox-dock';
import { useTranslation as _useCopy } from 'react-i18next';
import { useFeedRefresh } from '@/lib/feed-refresh';
import { ElectricLogo } from './ElectricLogo';
import { FeedRefreshLogo } from './FeedRefreshLogo';
import { FeedPillPullEffect } from './FeedPillPullEffect';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { NotificationBell } from './NotificationBell';
import Menu from "@/components/ui/cut-icons/menu";

import { useIsMobile } from '@/hooks/use-mobile';
import { useShortsEnabled } from '@/contexts/ShortsEnabledContext';
import { feedTabsFor } from '@/constants/app.constants';

import { setFeedIslandPortal } from '@/lib/feed-island-portal';
import { MobileAccountButton } from './MobileAccountButton';

const HOME_STATE_STORAGE_KEY = 'home-feed-state';

function readActiveTab(): string {
  try {
    const saved = sessionStorage.getItem(HOME_STATE_STORAGE_KEY);
    if (saved) {
      const { tab } = JSON.parse(saved);
      if (tab) return tab;
    }
  } catch { /* ignore */ }
  return 'home';
}

interface FeedIslandCapsuleProps {
  isAuthenticated: boolean;
  onLogoPointerDown: () => void;
  visible: boolean;
  avatar: React.ReactNode;
  onAvatarClick: () => void;
  logoSrc: string;
  unread: number;
  onBellClick: () => void;
  /** Kept for callers; the mark no longer opens a menu with a Create button. */
  onCreatePost?: () => void;
}

/** Fixed phone navigation capsule with separate sheets behind it. */
export function FeedIslandCapsule({
  isAuthenticated,
  onLogoPointerDown,
  visible,
  avatar,
  onAvatarClick,
  logoSrc,
  unread,
  onBellClick,
}: FeedIslandCapsuleProps) {
  const { t: _copy } = _useCopy();
  const { pathname } = useLocation();
  const home = isHomeFeedRoute(pathname);
  const inbox = useChatInboxToggle();
  const refresh = useFeedRefresh();
  const show = visible || refresh.refreshing || refresh.progress > 0;
  const { theme } = useAppTheme();
  const flatHeader = theme === 'immersive';
  const filters = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = filters.current;
    if (row && theme === 'immersive') {
      return followSelection(row, row, 8);
    }
  }, [home, theme]);
  const [tabValue, setTabValue] = useState(readActiveTab);
  useEffect(() => {
    const sync = () => setTabValue(readActiveTab());
    sync();
    window.addEventListener('home-tab-changed', sync);
    return () => window.removeEventListener('home-tab-changed', sync);
  }, [pathname]);
  const navigate = useNavigate();
  // The mark goes Home. Already on Home: another feed goes back to the Home
  // feed at its top; the Home feed itself scrolls up and refreshes.
  const goHome = () => {
    if (!isHomePath(pathname)) {
      // Land on the Home feed, not whichever feed Home last showed.
      try {
        const saved = JSON.parse(sessionStorage.getItem(HOME_STATE_STORAGE_KEY) || '{}');
        sessionStorage.setItem(HOME_STATE_STORAGE_KEY, JSON.stringify({ ...saved, tab: 'home' }));
      } catch { /* ignore */ }
      navigate('/app');
      // Home stays mounted behind feed pages like /images: switch its feed too,
      // once it is the page again (AppRouter draws it right after this tap).
      answerFirst(() => setTimeout(() => window.dispatchEvent(new CustomEvent('home-feed-select', { detail: 'home' })), 0));
      return;
    }
    if (tabValue !== 'home') {
      window.dispatchEvent(new CustomEvent('home-feed-select', { detail: 'home' }));
      scrollDocumentToSmooth();
      return;
    }
    window.dispatchEvent(new CustomEvent('home-refresh'));
  };
  const { shortsEnabled } = useShortsEnabled();
  const phone = useIsMobile();
  const tabs = feedTabsFor(phone, shortsEnabled, flatHeader);
  const selectedTab = flatHeader && pathname === '/videos'
    ? (tabs.some(tab => tab.value === 'videos') ? 'videos' : 'shorts') : tabValue;

  return (
    <div
      data-feed-island
      data-phone-home={home ? '' : undefined}
      data-im-toolbar={flatHeader && !home ? '' : undefined}
      aria-hidden={!show}
      className={flatHeader
        ? `lg:hidden fixed inset-x-0 z-[120] transition-transform duration-200 ${show ? '' : 'pointer-events-none -translate-y-full invisible'}`
        : `lg:hidden fixed left-1/2 z-[120] w-max h-11 isolate overflow-visible rounded-2xl transition-[opacity,transform] duration-300 ease-out ${show ? 'opacity-100 -translate-x-1/2 translate-y-0 scale-100' : 'pointer-events-none opacity-0 -translate-x-1/2 -translate-y-3 scale-90'}`}
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.375rem)' }}
    >
      {(home || flatHeader) && <div data-phone-home-bar className="relative z-10 bg-black text-white lg:hidden">
        <div className="flex h-[50px] items-center px-2">
          <button type="button" onClick={goHome} aria-label={_copy('nav.home')} className="mr-auto flex h-11 items-center pl-1">
            <FeedRefreshLogo><ElectricLogo active={show}><img data-riftn-logo="word" src={wordmark} alt="Riftn" className="w-24 object-contain" /></ElectricLogo></FeedRefreshLogo>
          </button>
          <button onClick={onAvatarClick} aria-label={_copy('copy.99af6606ff9d', { defaultValue: 'Menu' })} className="grid size-11 place-items-center">
            {avatar ?? <Menu className="size-5" />}
          </button>
          <button data-chat-inbox-toggle onClick={isAuthenticated ? inbox.toggle : onAvatarClick} aria-label={_copy('nav.messages')} className="grid size-11 place-items-center">
            <MessageEnvelope className="size-[22px]" />
          </button>
          <button onClick={onBellClick} aria-label={_copy('nav.notifications')} className="grid size-11 place-items-center">
            <NotificationBell unread={unread} active={visible} />
          </button>
          <Link to="/app/explore" aria-label={_copy('common.search')} className="grid size-11 place-items-center"><Search className="size-[22px]" /></Link>
        </div>
        {home && <div ref={filters} className="flex h-[46px] items-center overflow-x-auto px-3 gap-2 scroll-px-3 [scrollbar-width:none]">
          {tabs.map(({ value, label }) => (
            <button key={value} aria-pressed={selectedTab === value} className="h-11 shrink-0 text-sm font-semibold"
              onClick={event => {
                if (theme === 'immersive' && value === 'shorts') {
                  navigate('/shorts');
                  return;
                }
                // Home is the first tab: tapping it brings the whole strip back
                // to its start, so the tabs after it read from the beginning
                // again. Home itself stays a normal tab in the row (not pinned).
                if (value === 'home') event.currentTarget.parentElement?.scrollTo({ left: 0, behavior: 'smooth' });
                else if (theme !== 'immersive') event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                window.dispatchEvent(new CustomEvent('home-feed-select', { detail: value }));
              }}>
              <span className={`inline-flex h-8 items-center rounded-lg px-3 ${selectedTab === value ? 'bg-white text-black' : 'bg-zinc-800'}`}>{label}</span>
            </button>
          ))}
        </div>}
      </div>}
      {/* Centre crest: avatar left, bell right, mark dead centre. Guests
          and members alike go Home from the mark.
          The pill hugs its contents and the two side columns share one
          width, so the mark sits in the true middle. */}
      {!flatHeader && <div data-feed-island-surface className="relative z-10 grid h-11 w-max grid-cols-[1fr_auto_1fr] items-center rounded-2xl border border-white/10 px-[10px] text-white">
        <div className="flex min-w-[28px] items-center justify-start">
          {isAuthenticated ? <button onClick={onAvatarClick} tabIndex={visible ? 0 : -1} aria-label={_copy("copy.c02651240c87", { defaultValue: "Toggle menu" })} className="flex shrink-0 items-center justify-center">
            {avatar ?? <Menu className="w-6 h-6" />}
          </button> : (
            <MobileAccountButton action="signup" onClick={onAvatarClick} onPointerDown={onLogoPointerDown} tabIndex={visible ? 0 : -1} />
          )}
        </div>
        <button
          data-entry-logo={show ? '' : undefined}
          onClick={goHome}
          tabIndex={visible ? 0 : -1}
          aria-label={_copy('nav.home')}
          className="flex h-11 w-[71.5px] shrink-0 items-center justify-center"
        >
          <span className="inline-flex">
            <FeedRefreshLogo>
              <ElectricLogo active={show}><img data-riftn-logo="mark" src={logoSrc} alt="Riftn" className="block h-[36px] w-[42px] max-w-none object-contain" width={42} height={36} /></ElectricLogo>
            </FeedRefreshLogo>
          </span>
        </button>
        <div className="flex min-w-[28px] items-center justify-end">
          {isAuthenticated ? (
            <button onClick={onBellClick} tabIndex={visible ? 0 : -1} aria-label={`${_copy("copy.788011833a5a", { defaultValue: "Notifications" })}${unread > 0 ? ` (${unread})` : ''}`} className="relative flex h-7 w-7 shrink-0 items-center justify-center">
              <NotificationBell unread={unread} active={visible} />
            </button>
          ) : (
            <MobileAccountButton action="signin" onClick={onBellClick} onPointerDown={onLogoPointerDown} tabIndex={visible ? 0 : -1} />
          )}
        </div>
      </div>}
      <FeedPillPullEffect distance={refresh.distance ?? 0} pulling={refresh.pulling ?? false} refreshing={refresh.refreshing} />
      <div className="absolute inset-x-0 top-0 z-0 overflow-visible pointer-events-none">
      <div ref={setFeedIslandPortal} className="w-full pointer-events-auto" />
      </div>
    </div>
  );
}
