import { useTranslation as _useCopy } from 'react-i18next';
import { Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useLocation } from 'react-router-dom';

import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerDescription } from '@/components/ui/drawer';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useImmersiveShellDesktop } from '@/hooks/use-is-desktop';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { preloadRoute } from '@/lib/route-preload';
import { AuthContext } from '@/contexts/AuthContext';
import { useQueryClient } from '@tanstack/react-query';
import { prefetchNotificationsList } from '@/hooks/use-notifications';
import { useDrawerPullClose } from '@/hooks/use-drawer-pull-close';
import { PageRowsLoading } from '@/components/app/page-kit/PageRowsLoading';

// Same loader as the /app/notifications route. A plain lazy() remembers a
// failed chunk, and with no boundary of its own the throw replaced the whole
// app with the dark full-page fallback that a reload could not clear.
const NotificationsPage = lazyWithRetry(() => import('@/pages/app/NotificationsPage'));
export const openNotificationsDrawer = () => window.dispatchEvent(new Event('open-notifications-drawer'));
/** Start the notifications chunk on a press, before the click opens the drawer. */
export const warmNotificationsDrawer = () => preloadRoute('/app/notifications');

/**
 * Signed in, the page's chunk is fetched once the app has settled, so the
 * first bell tap (drawer on phones, page on desktop) does not wait on a
 * download, and the first page of rows is warmed so it opens current. Same
 * import as the route, so it is one cached file either way.
 */
function useWarmNotificationsChunk() {
  const { isAuthenticated, walletAddress } = useContext(AuthContext) ?? {};
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!isAuthenticated) return;
    const warm = () => {
      warmNotificationsDrawer();
      void prefetchNotificationsList(queryClient, walletAddress).catch(() => {});
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idle: number | undefined;
    const timer = window.setTimeout(() => {
      if (w.requestIdleCallback) idle = w.requestIdleCallback(warm, { timeout: 4000 });
      else warm();
    }, 6000);
    return () => {
      window.clearTimeout(timer);
      if (idle !== undefined) w.cancelIdleCallback?.(idle);
    };
  }, [isAuthenticated, queryClient, walletAddress]);
}

const DRAWER_PULL = { snap: false, grab: '[data-drawer-grab], [data-bell-handle]' };
// On phones the sheet stops a little under the status bar (--top-swipe-gap,
// index.css): full height, its handle sat where iPhone's swipe down for
// Notification Centre starts, and one swipe pulled both.

export function NotificationsDrawer() {
  const { t: _copy } = _useCopy();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useWarmNotificationsChunk();
  const auth = useContext(AuthContext);
  const authRef = useRef(auth);
  authRef.current = auth;
  useEffect(() => {
    // Signed out, the bell asks them to sign in over the page they are on, and
    // the sheet comes up once they have.
    const show = () => {
      const a = authRef.current;
      if (a && !a.isAuthenticated && !a.isLoading) {
        a.openLoginModal({ then: openNotificationsDrawer });
        return;
      }
      setOpen(true);
    };
    window.addEventListener('open-notifications-drawer', show);
    return () => window.removeEventListener('open-notifications-drawer', show);
  }, []);
  useEffect(() => { setOpen(false); }, [location.key]);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  // The header remains draggable even when the list is scrolled.
  useDrawerPullClose(sheetRef, scrollRef, open, close, DRAWER_PULL);
  // Scroller on a computer opens the bell beside its menu, over the page.
  const beside = useImmersiveShellDesktop(useAppTheme().theme === 'scroller');
  const list = (
    <ErrorBoundary compact resetKey={String(open)} label={_copy("copy.788011833a5a", { defaultValue: "Notifications" })}>
      <Suspense fallback={<PageRowsLoading rows={8} round noTail className="p-4" />}>
        {/* The content keeps the list mounted through its exit. */}
        <NotificationsPage drawerOpen={open} />
      </Suspense>
    </ErrorBoundary>
  );
  if (beside) return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="left" data-scroller-side data-notifications-page data-notification-surface aria-describedby={undefined}>
        <SheetTitle className="sr-only">{_copy("copy.788011833a5a", { defaultValue: "Notifications" })}</SheetTitle>
        {list}
      </SheetContent>
    </Sheet>
  );
  return (
    <Drawer open={open} onOpenChange={setOpen} handleOnly animatedExit>
      <DrawerContent ref={sheetRef} glass hideClose overlayClassName="backdrop-blur-[24px] backdrop-saturate-[1.6]" data-notifications-drawer data-notifications-page data-notification-surface data-expanded="" className="!mt-0 h-[100dvh] max-h-[100dvh] max-lg:h-[var(--top-swipe-sheet-h)] max-lg:max-h-[var(--top-swipe-sheet-h)] !border-x-0 !border-b-0 flex flex-col" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <DrawerTitle className="sr-only">{_copy("copy.788011833a5a", { defaultValue: "Notifications" })}</DrawerTitle>
        <DrawerDescription className="sr-only">{_copy("copy.efe4bbcc61b3", { defaultValue: "Your notifications" })}</DrawerDescription>
        <div data-drawer-grab className="relative flex h-7 shrink-0 items-center px-4 lg:h-12">
          <span data-bell-handle aria-hidden className="pointer-events-none absolute left-1/2 top-3 h-1 w-9 -translate-x-1/2 rounded-full bg-current opacity-25" />
          <DrawerClose aria-label={_copy('notifications.drawerClose', { defaultValue: 'Close notifications' })}
            className="notification-drawer-action absolute right-3 top-1 inline-flex w-11 items-center justify-center rounded-xl max-lg:sr-only max-lg:focus-visible:not-sr-only">
            <X className="size-5" aria-hidden />
          </DrawerClose>
        </div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
          {list}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
