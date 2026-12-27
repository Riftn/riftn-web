/**
 * Boot-path side of the measured page placeholders. PageBones and the shapes
 * for this screen size are lazy, fetched when the browser is first idle or by
 * the first placeholder that needs them. Until they land the placeholder is
 * blank: showing a generic shape first meant every cold open drew one layout,
 * then another, then the page.
 */
import { createContext, useContext, useEffect, useReducer, type ComponentType, type ReactNode } from 'react';
import type { PageStartWindow } from '@/boot/page-start';
import { isPhoneWelcome, isWelcomeFocused } from '@/hooks/use-welcome-focus';

type Kit = typeof import('./PageBones');
let kit: Kit | null = null;
let failed = false;
let asked: Promise<void> | null = null;

function load(): Promise<void> {
  asked ??= import('./PageBones')
    .then(async (m) => { await m.loadBones(); kit = m; failed = false; })
    .catch(() => { failed = true; asked = null; });
  return asked;
}
if (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-boot-page')) {
  // The site was opened on a page that waits in its own shape (index.html): ask now, not once React has drawn.
  void load();
} else if (typeof window !== 'undefined' && !isPhoneWelcome() && !isWelcomeFocused()) {
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(() => void load(), { timeout: 4000 }); else window.setTimeout(() => void load(), 2500);
}

/** Loaded kit, null while on its way, false when it could not be fetched. */
function useKit(): Kit | null | false {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (kit) return;
    let alive = true;
    void load().then(() => { if (alive) redraw(); });
    return () => { alive = false; };
  }, []);
  return kit ?? (failed ? false : null);
}

/**
 * Holds the page's height while its shapes are fetched. A page opened by its
 * address has them on screen already (src/boot/page-start.ts): that drawing
 * moves in here, so the screen doesn't go empty in between.
 */
function Blank({ page, path }: { page?: string; path?: string }) {
  const early = (window as PageStartWindow).__pageShape;
  if (!early || (early.page !== page && early.path !== path)) return <div data-page-bones-wait aria-hidden="true" className="invisible min-h-[100dvh] w-full" />;
  return <EarlyShape early={early} />;
}

/** The drawing from before the app was there, as it stands on the screen. */
export function EarlyShape({ early }: { early: NonNullable<PageStartWindow['__pageShape']> }) {
  const takeOver = (host: HTMLElement | null) => {
    if (!host || early.shape.parentNode === host) return;
    // Moving it would play its fade again: it is on screen already.
    early.shape.style.animation = 'none';
    host.appendChild(early.shape);
  };
  return <div data-page-bones-wait aria-hidden="true" className="min-h-[100dvh] w-full" ref={takeOver} />;
}

/** A cached page's placeholder: its measured shapes, or `fallback` for a page with none. */
export function withPageBones(page: string, Fallback: ComponentType): ComponentType {
  function BonesSkeleton() {
    const ready = useKit();
    if (ready === null) return <Blank page={page} />;
    return ready ? <ready.PageBones page={page} fallback={Fallback} /> : <Fallback />;
  }
  BonesSkeleton.displayName = `PageBones(${page})`;
  return BonesSkeleton;
}

/** The same for a page with its own route, found by its address. */
export function RouteBones({ pathname, fallback: Fallback }: { pathname: string; fallback: ComponentType }): ReactNode {
  const ready = useKit();
  if (ready === null) return <Blank path={pathname} />;
  return ready ? <ready.RoutePageBones pathname={pathname} fallback={Fallback} /> : <Fallback />;
}

/** True inside AppLayout's main column, where a page's own placeholder belongs. */
export const InAppShellContext = createContext(false);
export const useInAppShell = () => useContext(InAppShellContext);
