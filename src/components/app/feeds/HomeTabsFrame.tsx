import { useRef, type ReactNode } from 'react';
import { useSystemFeedHeaderMotion } from '@/hooks/use-system-feed-header-motion';
import { useAnyOverlayOpen } from '@/lib/overlay-open';
import { cn } from '@/lib/utils';

interface HomeTabsFrameProps {
  /** Takes the row out of the page altogether (Immersive without a panel). */
  hidden: boolean;
  /** Slid out of sight by the page itself: scrolled down, or an island. */
  away: boolean;
  phone: boolean;
  /** System on a phone: the logo bar and this row move as one. */
  linked: boolean;
  active: boolean;
  collapsed: boolean;
  /** Immersive on a phone: drops in under the capsule, over the posts. */
  floating: boolean;
  children: ReactNode;
}

/**
 * The bar that holds Home's feed tabs. It steps aside while a sheet or menu is
 * open, and it alone listens for that: heard by the page, every menu that
 * opened or closed drew all of Home again.
 */
export function HomeTabsFrame({ hidden, away, phone, linked, active, collapsed, floating, children }: HomeTabsFrameProps) {
  const anyOverlayOpen = useAnyOverlayOpen();
  const ref = useRef<HTMLDivElement>(null);
  const hide = phone && (anyOverlayOpen || away);
  useSystemFeedHeaderMotion(ref, linked && active, hide);
  return (
    <div
      ref={ref}
      data-feed-nav-outer
      data-home-tabs
      hidden={hidden}
      className={cn("sticky top-11 lg:top-0 bg-black px-2 sm:px-3 pt-1 pb-3 sm:pt-1 sm:pb-3 lg:px-3 lg:pt-2 lg:mt-0 transition-transform duration-300 ease-in-out", anyOverlayOpen ? "z-[40]" : "z-[110]", collapsed && "lg:pl-2 lg:pr-0", collapsed && "lg:hidden")}
      style={{
        transform: linked ? 'translateY(var(--system-feed-header-offset, 0px))' : hide ? 'translateY(calc(-100% - 3rem))' : 'translateY(0)',
        willChange: 'transform',
        // Island mode: the pill drops in under the capsule rather than at the very top.
        // Fixed, not sticky, so it takes no room in the page: posts run to
        // the very top of the screen with no band above the first one.
        ...(floating ? { position: 'fixed', left: 0, right: 0, top: 'calc(env(safe-area-inset-top, 0px) + 96px)' } : null),
      }}
    >
      {children}
    </div>
  );
}
