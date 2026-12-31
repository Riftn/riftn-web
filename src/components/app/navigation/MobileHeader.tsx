import { useTranslation as _useCopy } from 'react-i18next';
import { ElectricLogo } from './ElectricLogo';
import { FeedRefreshLogo } from './FeedRefreshLogo';
import { useKeyboardSafeSheet } from '@/hooks/use-keyboard-open';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { openNotificationsDrawer, warmNotificationsDrawer } from '../NotificationsDrawer';
import { useLocation, useNavigate } from 'react-router-dom';
import { isHomePath } from '@/lib/home-path';
import { isHomeFeedRoute } from '@/lib/home-routes';
import Search from "@/components/ui/cut-icons/search";
import compactMark from '@/assets/dehub-mark-tight.png';
import Menu from "@/components/ui/cut-icons/menu";
import { NotificationBell } from './NotificationBell';
import { useChristmasDecor } from '@/lib/christmas-decor';
import { LazyXmasFaceSnow, LazyXmasFlakes } from '@/components/app/christmas/xmas-decor-lazy';

import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarImage } from '@/components/ui/avatar';
import { Fallback as MenuFallback } from '@radix-ui/react-avatar';
import { useAuth } from '@/contexts/AuthContext';

import { useUnreadNotificationCount } from '@/hooks/use-notifications';
import { useCustomUnreadCount } from '@/hooks/use-custom-notifications';
import { buildAvatarUrl } from '@/lib/media-url';
import { useCallback, useLayoutEffect, useRef, memo } from 'react';
import { useAnyOverlayOpen } from '@/lib/overlay-open';
import { useScrollDirection } from '@/hooks/use-scroll-direction';
import { useAppTheme } from '@/contexts/ThemeContext';
import { WarLogo } from '@/components/app/war/WarLogoLazy';
import { warmLoginSheet } from '@/components/app/LoginModal';
// The centred slot is narrow, so this bar wears the bare mark rather than the
// wordmark. Same asset the collapsed desktop rail uses; it is a white PNG, and
// the light theme's `header … img[alt="dehub"]` rule inverts it to ink on paper
// — so it must NOT be swapped for the black mark here the way the rail does it,
// or light mode would invert a black mark back to white.
import dehubMark from '@/assets/dehub-logo-compact.png';
import { scrollDocumentToSmooth } from '@/lib/document-scroll';
import { FeedIslandCapsule } from './FeedIslandCapsule';
import { MobileAccountButton } from './MobileAccountButton';
import { usePostFeedLook } from '@/lib/post-feed-look';


const HeaderLogo = memo(function HeaderLogo({ onClick, onPointerDown, isAuthenticated }: {
  onClick: (e: React.MouseEvent) => void;
  onPointerDown: () => void;
  isAuthenticated: boolean;
}) {
  const { t: _copy } = _useCopy();
  const { theme, themeChoice } = useAppTheme();
  return (
    <button data-entry-logo onClick={onClick} onPointerDown={onPointerDown} className="flex h-11 min-w-11 shrink-0 items-center justify-center cursor-pointer" aria-label={isAuthenticated ? _copy("copy.8ee0cba52fcd", { defaultValue: "Riftn home" }) : _copy("copy.c189840cf7e2", { defaultValue: "Log in" })}>
      <FeedRefreshLogo>
      <ElectricLogo still={theme === 'war' ? <img src={dehubMark} alt="Riftn" className="block h-[36px] w-[42px] object-contain" decoding="async" /> : undefined}>{theme === 'war' ? (
        // Fixed width here rather than w-auto: the hologram is a canvas, which
        // has no intrinsic aspect ratio to derive a width from.
        <WarLogo src={dehubMark} alt="Riftn" className="h-[36px] w-[42px]" />
      ) : (
        <img
          src={themeChoice === 'colourful' ? compactMark : dehubMark}
          data-riftn-logo={themeChoice === 'colourful' ? 'mark-tight' : 'mark'}
          alt="Riftn"
          className={themeChoice === 'colourful' ? 'block h-7 w-6 object-contain' : 'block h-[36px] w-[42px] object-contain'}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          width={42}
          height={36}
        />
      )}</ElectricLogo>
      </FeedRefreshLogo>
    </button>
  );
});

/** How far the avatar and bell sit inside the feed pill's side edges. */
const TOP_BAR_PILL_INSET = 4;

interface MobileHeaderProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** The menu button is being pressed: its contents can start to load. */
  onPress?: () => void;
  children: React.ReactNode;
}

export function MobileHeader({ isOpen, onOpenChange, onPress, children }: MobileHeaderProps) {
  const { style: keyboardStyle } = useKeyboardSafeSheet(isOpen);
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { openPostModal } = useGlobalDropZone();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, openLoginModal } = useAuth();
  
  // Drop below every overlay scrim (dialog/sheet z-50, drawer z-100) while a
  // sheet is open — at the usual z-60 the header floats crisp above dialog
  // backdrops instead of dimming with the page (lib/overlay-open).
  const anyOverlayOpen = useAnyOverlayOpen();
  // Same hide-on-scroll-down / show-on-scroll-up behaviour as the mobile nav bars.
  const navVisible = useScrollDirection();
  const { theme, themeChoice } = useAppTheme();
  const colourful = themeChoice === 'colourful';
  // Immersive theme: no bar at all. The island capsule (FeedIslandCapsule) is the
  // home feed's only top chrome; the header stays mounted, hidden, for its menu
  // drawer.
  const islandBar = theme === 'immersive';
  const mediaMenu = islandBar || theme === 'scroller';
  const { data: unreadCount } = useUnreadNotificationCount();
  const { data: customUnread } = useCustomUnreadCount();
  const totalNotifUnread = (unreadCount?.total ?? 0) + (customUnread ?? 0);

  // Use ref for pathname so handleLogoClick is stable across renders
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const handleLogoClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openLoginModal();
      return;
    }
    if (isHomePath(pathnameRef.current)) {
      scrollDocumentToSmooth();
    } else {
      navigate('/app');
    }
  }, [isAuthenticated, openLoginModal, navigate]);

  // With or without the /app prefix — both spellings reach the same page.
  const isPostPage = /^\/(?:app\/)?(?:post|video)\//.test(location.pathname);
  // When the post overlay is opened from the feed, the home page's sticky tab bar hosts
  // the back button (settings-toggle slot). The top RIFTN bar stays exactly as it was on the feed.
  const isOverlayFromFeed = isPostPage && !!(location.state as any)?.fromFeed;
  // The bar (menu, dehub mark, bell) belongs to the home feed only. Every
  // other page already names itself in its own pill, so the bar there was a
  // second banner over it. It stays over the post overlay opened from the
  // feed, which is still the home feed underneath.
  //
  // Hidden, not unmounted: the menu drawer lives inside, and a menu item
  // navigates away while the sheet is still sliding shut.
  // A phone text, image or audio post opened from anywhere else (a
  // notification, a profile) keeps the bar too, so it looks the same.
  const postFeedLook = usePostFeedLook();
  const showBar = !(theme === 'scroller' && isPostPage) && (isHomeFeedRoute(location.pathname) || isOverlayFromFeed || (isPostPage && postFeedLook));
  // Pages read this to drop the bar's 2.75rem clearance (index.css).
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-no-top-bar', !showBar || islandBar);
  }, [showBar, islandBar]);

  // The avatar and bell sit a hair inside the feed pill's side edges. Read off
  // the pill as drawn, since every theme gives it its own inset; the CSS
  // default covers the moment before it mounts.
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header || !showBar || islandBar) return;
    let observed: HTMLElement | null = null;
    const watchPill = () => {
      const pill = document.querySelector<HTMLElement>('[data-feed-nav]');
      if (pill !== observed && observer) {
        if (observed) observer.unobserve(observed);
        if (pill) observer.observe(pill);
        observed = pill;
      }
      return pill;
    };
    const sync = () => {
      if (window.matchMedia?.('(min-width: 1024px)').matches) return;
      const pill = watchPill();
      if (!pill) return;
      const rect = pill.getBoundingClientRect();
      if (!rect.width) return;
      const edge = `${Math.max(0, rect.left) + TOP_BAR_PILL_INSET}px`;
      if (header.style.getPropertyValue('--top-bar-edge') !== edge) header.style.setProperty('--top-bar-edge', edge);
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync);
    if (observer) observer.observe(document.documentElement);
    else sync();
    // The feed may replace its skeleton after mount. Only subscribe here.
    // Reading the new pill in the timer forces pending layout on a busy frame.
    const timer = window.setTimeout(observer ? watchPill : sync, 400);
    if (!observer) window.addEventListener('resize', sync);
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', sync);
    };
  }, [showBar, islandBar, theme, location.pathname]);

  // The avatar is the only way into the account menu here. Rabby's iOS
  // webview can leave the photo blank even though the button still works.
  const rabbyBrowser = typeof window !== 'undefined' && (
    /rabby/i.test(window.navigator.userAgent) ||
    (window as Window & { ethereum?: { isRabby?: boolean } }).ethereum?.isRabby
  );
  const menuPhoto = isAuthenticated && !rabbyBrowser && user?.address && user.avatarImageUrl
    ? buildAvatarUrl(user.address, user.avatarImageUrl)
    : null;
  const menuIcon = <Menu className="h-[26px] w-[26px] text-white" aria-hidden="true" />;
  // Christmas decorations: a Santa hat on your own avatar, inside the button.
  const xmas = useChristmasDecor();
  const avatarFace = menuPhoto ? (
    <Avatar key={menuPhoto} data-own-avatar className={islandBar ? 'h-7 w-7' : 'h-[30px] w-[30px]'}>
      <AvatarImage src={menuPhoto} alt="" className="object-cover" loading="eager" />
      {/* Unlike feed initials, the control must stay visible during loading. */}
      <MenuFallback className="flex h-full w-full items-center justify-center">
        {menuIcon}
      </MenuFallback>
    </Avatar>
  ) : null;
  const menuFace = avatarFace ? (
    xmas ? <span className="relative inline-flex">{avatarFace}<LazyXmasFaceSnow /></span> : avatarFace
  ) : menuIcon;

  // The centre logo opens the login drawer for guests. Warm it on touch-start
  // so the sheet is ready before the tap completes.
  const warmSheetForLogin = useCallback(() => {
    if (!isAuthenticated) warmLoginSheet();
  }, [isAuthenticated]);

  return (
    <>
    <header ref={headerRef} data-mobile-header data-clear-top-bar={theme === 'system' ? undefined : ''} className={`${showBar && !islandBar ? '' : 'hidden '}lg:hidden fixed top-0 left-0 right-0 ${anyOverlayOpen ? 'z-[40]' : 'z-[60]'} px-[var(--top-bar-edge,16px)] h-11 flex items-center justify-between pointer-events-auto transition-transform duration-300 ease-in-out ${(isAuthenticated && !navVisible && !isOpen && !anyOverlayOpen) ? '-translate-y-full' : 'translate-y-0'} ${isOpen ? 'bg-transparent' : 'bg-black'}`}
      style={islandBar ? { display: 'none' } : isAuthenticated && theme === 'system' && !isOpen && !anyOverlayOpen ? { transform: 'translateY(var(--system-feed-header-offset, 0px))' } : undefined}
    >
      {xmas && !isOpen && <LazyXmasFlakes />}
      {/* Profile — left slot.
          Direct post-page URL access: back button replaces the menu/settings toggle.
          When opened as an overlay from the feed, the feed's tab bar already hosts a back button,
          so we keep the normal menu/avatar here to preserve the "you never left the feed" feel. */}
      <div className="flex items-center">
        {isAuthenticated || colourful ? (
          <Drawer open={isOpen} onOpenChange={onOpenChange} repositionInputs={false}>

            <DrawerTrigger asChild>
              <button
                type="button"
                onPointerDown={onPress}
                className="flex h-11 w-11 shrink-0 items-center justify-start rounded-lg hover:opacity-80 transition-opacity"
                aria-label={_copy("copy.c02651240c87", { defaultValue: "Toggle menu" })}
              >
                {/* Colourful shows the menu icon to guests only; signed in it
                    shows the user's own picture like every other theme. */}
                {colourful && !isAuthenticated ? menuIcon : menuFace}
              </button>
            </DrawerTrigger>
            {/* 85dvh, not 85vh: `vh` is the LARGE viewport, measured as if the
                browser chrome were hidden, while the sheet's `bottom-0` sits at
                the bottom of what is actually on screen. On iOS Safari that
                pushed the top of the menu — the search field — off the top of
                the screen, with no way to scroll it back into view. */}
            <DrawerContent
              glass={!mediaMenu}
              data-menu-glass=""
              data-menu-frost={mediaMenu ? undefined : ''}
              data-media-menu={mediaMenu ? theme : undefined}
              className="h-[85dvh] max-h-[85dvh]" style={keyboardStyle ?? undefined} aria-describedby={undefined}>
              <DrawerTitle className="sr-only">{t('sidebar.searchMenu')}</DrawerTitle>
              {/* Column, not a scroller: the menu pins its profile + search to
                  the top and its account actions to the bottom, and scrolls
                  only the tiles between them — same as the app. */}
              <div className="flex min-h-0 flex-1 flex-col px-4 pt-4 pb-[calc(0.625rem_+_env(safe-area-inset-bottom,0px))]">
                {children}
              </div>
            </DrawerContent>
          </Drawer>
        ) : (
          <MobileAccountButton action="signup" onClick={() => openLoginModal({ intent: 'signup' })} onPointerDown={warmSheetForLogin} />
        )}
      </div>

      {/* dehub mark — centred on the bar itself, not between the side slots, so
          it stays put whether or not the notification bell is rendered (it is
          signed-in only) and whichever left control is showing. */}
      <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 flex items-center">
        <HeaderLogo onClick={handleLogoClick} onPointerDown={warmSheetForLogin} isAuthenticated={isAuthenticated} />
      </div>

      {/* Notifications — right slot, only visible when logged in.
          When the post overlay is opened from the feed, keep the RIFTN header exactly as it was. */}
      <div className="flex items-center">
        {colourful ? (
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-end text-white active:opacity-70"
            aria-label={t('common.search')}
            onClick={() => navigate('/app/explore')}
          >
            <Search className="size-6" aria-hidden="true" />
          </button>
        ) : isAuthenticated && (
          <button
            onClick={() => openNotificationsDrawer()}
            onPointerDown={warmNotificationsDrawer}
            className="relative flex h-11 w-11 shrink-0 items-center justify-end text-white transition-colors"
            aria-label={`${_copy("copy.788011833a5a", { defaultValue: "Notifications" })}${totalNotifUnread > 0 ? ` (${totalNotifUnread})` : ''}`}
          >
            {/* The bell's body (not the clapper below it) sits on the mark's
                bottom edge: at 29.75 it runs y 2.3 to 24.9 and x 2.3 to 27.4 of its
                box, so the box moves down 2.7px (0.2px above that edge) and out 2.4px. A flex box, not a
                block, or a line box taller than the bell lifts it. */}
            <span className="flex h-[29.75px] w-[29.75px] -mr-[2.4px] translate-y-[2.7px]">
              <NotificationBell unread={totalNotifUnread} size={29.75} active={showBar && navVisible && !anyOverlayOpen && !isOpen} />
            </span>
          </button>
        )}
        {!colourful && !isAuthenticated && (
          <MobileAccountButton action="signin" onClick={() => openLoginModal()} onPointerDown={warmSheetForLogin} />
        )}
      </div>
    </header>
    {islandBar && showBar && (
      <FeedIslandCapsule
        isAuthenticated={isAuthenticated}
        onLogoPointerDown={warmSheetForLogin}
        visible={(!isAuthenticated || navVisible) && !isOpen && !anyOverlayOpen && !isPostPage}
        avatar={menuFace}
        onAvatarClick={() => (isAuthenticated ? onOpenChange(true) : openLoginModal({ intent: 'signup' }))}
        onCreatePost={() => (isAuthenticated ? openPostModal() : openLoginModal())}
        logoSrc={dehubMark}
        unread={isAuthenticated ? totalNotifUnread : 0}
        onBellClick={() => (isAuthenticated ? openNotificationsDrawer() : openLoginModal())}
      />
    )}
    </>
  );
}
