/**
 * A page's loading placeholder, drawn from the page's own measured layout:
 * a grey bar where each line of text lands, a block for each picture and
 * control, a faint panel for each card. The shapes come from
 * src/data/page-bones/, which scripts/page-bones.mjs writes by opening the
 * real pages, so a placeholder cannot drift into a shape its page never has.
 *
 * This file is one lazy chunk (see PageBonesLoader), and each screen size's
 * shapes are another, so a phone never downloads the desktop ones.
 */
import { useContext, useEffect, useLayoutEffect, useReducer, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { AuthContext } from '@/contexts/AuthContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { isCanvasTheme } from '@/lib/canvas-themes';
import { isFullScreenPlay, routeBonesKey } from '@/lib/page-bones-routes';
import { PhonePillSkeleton } from './PageSkeletons';
import '@/styles/skeleton.css';

type Size = 'phone' | 'tablet' | 'desktop' | 'wide';
type Look = Size | `scene-${Size}` | `immersive-${Size}`;
/** [measured width, height, has phone pill, "x,y,w,h,radius,kind;…"] — x and w in tenths of a percent. */
type Entry = [number, number, number, string];
type PageShapes = Record<string, Entry>;

const FILES: Record<Look, () => Promise<{ default: unknown }>> = {
  phone: () => import('@/data/page-bones/phone.json'),
  tablet: () => import('@/data/page-bones/tablet.json'),
  desktop: () => import('@/data/page-bones/desktop.json'),
  wide: () => import('@/data/page-bones/wide.json'),
  'scene-phone': () => import('@/data/page-bones/scene-phone.json'),
  'scene-tablet': () => import('@/data/page-bones/scene-tablet.json'),
  'scene-desktop': () => import('@/data/page-bones/scene-desktop.json'),
  'scene-wide': () => import('@/data/page-bones/scene-wide.json'),
  'immersive-phone': () => import('@/data/page-bones/immersive-phone.json'),
  'immersive-tablet': () => import('@/data/page-bones/immersive-tablet.json'),
  'immersive-desktop': () => import('@/data/page-bones/immersive-desktop.json'),
  'immersive-wide': () => import('@/data/page-bones/immersive-wide.json'),
};
const loaded = new Map<Look, PageShapes>();

const SIZE_QUERIES: [Size, string][] = [
  ['phone', '(max-width: 600px)'],
  ['tablet', '(max-width: 1023px)'],
  ['desktop', '(max-width: 1500px)'],
];
function currentSize(): Size {
  if (typeof window === 'undefined') return 'desktop';
  for (const [size, query] of SIZE_QUERIES) if (window.matchMedia(query).matches) return size;
  return 'wide';
}
function subscribeSize(cb: () => void) {
  const lists = SIZE_QUERIES.map(([, query]) => window.matchMedia(query));
  lists.forEach((l) => l.addEventListener('change', cb));
  return () => lists.forEach((l) => l.removeEventListener('change', cb));
}

/**
 * Immersive lays its pages out its own way, and a theme with a picture behind
 * the page sets each section in a glass pane. Every other theme shares one layout.
 */
const lookFor = (size: Size, theme: string | undefined): Look =>
  theme === 'immersive' ? `immersive-${size}` : isCanvasTheme(theme) ? `scene-${size}` : size;

export async function loadBones(look: Look = lookFor(currentSize(), document.documentElement.dataset.theme)): Promise<void> {
  if (loaded.has(look)) return;
  loaded.set(look, (await FILES[look]()).default as PageShapes);
}

const parsed = new Map<string, (string | number)[][]>();
function shapes(raw: string) {
  let list = parsed.get(raw);
  if (!list) {
    list = raw.split(';').map((bone) => bone.split(',').map((v, i) => (i < 5 ? Number(v) : v)));
    parsed.set(raw, list);
  }
  return list;
}

/**
 * A page's shapes are drawn by the route first and then again over the page
 * while it gets ready. The second drawing carries on from the first: fading in
 * again made the screen blink.
 */
let shown = { page: '', at: 0, until: 0 };
const HANDOVER_MS = 500;
function Shapes({ page, height, maxWidth, children }: { page: string; height: number; maxWidth?: number; children: ReactNode }) {
  const [at] = useState(() => {
    const now = performance.now();
    return shown.page === page && now < shown.until ? shown.at : now;
  });
  const [animationDelay] = useState(() => `${Math.round(at - performance.now())}ms`);
  useLayoutEffect(() => {
    shown = { page, at, until: Infinity };
    return () => { if (shown.page === page) shown = { page, at, until: performance.now() + HANDOVER_MS }; };
  }, [page, at]);
  return <div data-page-bones={page} aria-hidden="true" className="page-bones" style={{ height, maxWidth, animationDelay }}>{children}</div>;
}

/**
 * Pages that are a sign-in prompt to a visitor and, to a member, depend on
 * what they have made so far: nothing measured once stands for them.
 */
const VISITOR_ONLY = new Set<string>(['week', 'wrapup', 'live-studio', 'planned', 'command-centre']);

export function PageBones({ page, fallback: Fallback }: { page: string | null; fallback: ComponentType }) {
  const size = useSyncExternalStore(subscribeSize, currentSize, () => 'desktop' as Size);
  const look = lookFor(size, useAppTheme().theme);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const signedIn = !!useContext(AuthContext)?.isAuthenticated;
  const data = loaded.get(look);
  useEffect(() => {
    // The window was resized, or the theme changed, since the shapes were fetched.
    if (!data) void loadBones(look).then(redraw, () => undefined);
  }, [data, look]);
  if (!page) return <Fallback />;
  if (!data) return null;
  // A page only members can open has just the one shape.
  const entry = signedIn && VISITOR_ONLY.has(page) ? undefined : (signedIn && data[`${page}@in`]) || data[page] || data[`${page}@in`];
  if (!entry) return <Fallback />;
  const [width, height, pill, raw] = entry;
  // A page without the side panels centres its content on a screen wider than
  // the one it was measured on, so its shapes stay centred too.
  const maxWidth = width >= 1200 ? width : undefined;
  return (
    <Shapes page={page} height={height} maxWidth={maxWidth}>
      {pill ? <PhonePillSkeleton /> : null}
      {shapes(raw).map(([x, y, w, h, r, kind], i) => (
        <i key={i} className={kind as string}
          style={{ left: `${(x as number) / 10}%`, top: y as number, width: `${(w as number) / 10}%`, height: h as number, borderRadius: r as number }} />
      ))}
    </Shapes>
  );
}

export function RoutePageBones({ pathname, fallback }: { pathname: string; fallback: ComponentType }) {
  const page = routeBonesKey(pathname);
  if (!page && isFullScreenPlay(pathname)) return null;
  return <PageBones page={page} fallback={fallback} />;
}
