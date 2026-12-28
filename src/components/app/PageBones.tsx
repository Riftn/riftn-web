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
import { listShapes } from '@/data/list-bones';
import { SIZE_QUERIES, currentSize, entryFor, lookFor, wordStyle, type BonesLook, type BonesPicture, type BonesSize, type BonesWords, type PageShapes } from '@/lib/page-bones-look';
import { isFullScreenPlay, routeBonesKey } from '@/lib/page-bones-routes';
import type { PageStartWindow } from '@/boot/page-start';
import { EarlyShape } from './PageBonesLoader';
import { PhonePillSkeleton } from './PageSkeletons';
import '@/styles/skeleton.css';

const FILES: Record<BonesLook, () => Promise<{ default: unknown }>> = {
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
const loaded = new Map<BonesLook, PageShapes>();

function subscribeSize(cb: () => void) {
  const lists = SIZE_QUERIES.map(([, query]) => window.matchMedia(query));
  lists.forEach((l) => l.addEventListener('change', cb));
  return () => lists.forEach((l) => l.removeEventListener('change', cb));
}

export async function loadBones(look: BonesLook = lookFor(currentSize(), document.documentElement.dataset.theme)): Promise<void> {
  if (loaded.has(look)) return;
  loaded.set(look, { ...((await FILES[look]()).default as PageShapes), ...listShapes(look) });
}

/** From this many square pixels on, a picture waits as softly as a card on scenery: as strongly as a line of text it is a slab. */
const BIG_PICTURE = 8000;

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
const HANDOVER_MS = 500;
/** A page opened by its address has its shape on screen before the app is there. */
const drawnEarly = typeof window === 'undefined' ? undefined : (window as PageStartWindow).__pageShape;
let shown = drawnEarly ? { page: drawnEarly.page, at: drawnEarly.at, until: drawnEarly.at + 10_000 } : { page: '', at: 0, until: 0 };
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
  return <div data-page-bones={page} data-inbox-skeleton={page === 'messages' ? '' : undefined} aria-hidden="true" className="page-bones" style={{ height, maxWidth, animationDelay }}>{children}</div>;
}

function Heading({ word }: { word: NonNullable<BonesWords[number]> }) {
  return <b ref={(line) => { if (line) line.style.cssText = wordStyle(word); }}>{word[0]}</b>;
}

function EarlyPicture({ picture: [src, , style] }: { picture: BonesPicture }) {
  return <img ref={(image) => { if (image) image.style.cssText = style; }} src={src} alt="" />;
}

export function PageBones({ page, fallback: Fallback }: { page: string | null; fallback: ComponentType }) {
  const size = useSyncExternalStore(subscribeSize, currentSize, () => 'desktop' as BonesSize);
  const look = lookFor(size, useAppTheme().theme);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const signedIn = !!useContext(AuthContext)?.isAuthenticated;
  const data = loaded.get(look);
  useEffect(() => {
    // The window was resized, or the theme changed, since the shapes were fetched.
    if (!data) void loadBones(look).then(redraw, () => undefined);
  }, [data, look]);
  if (!page) return <Fallback />;
  // It says what the page is about already.
  if (drawnEarly?.filled && drawnEarly.page === page && drawnEarly.look === look && drawnEarly.path === window.location.pathname) return <EarlyShape early={drawnEarly} />;
  if (!data) return null;
  const entry = entryFor(data, page, signedIn);
  if (!entry) return <Fallback />;
  const [width, height, pill, raw] = entry;
  // A page without the side panels centres its content on a screen wider than
  // the one it was measured on, so its shapes stay centred too.
  const maxWidth = width >= 1200 ? width : undefined;
  // What the early page has as words or as a picture stays that.
  const { words, picture } = drawnEarly?.page === page && drawnEarly.look === look ? drawnEarly : { words: {} as BonesWords, picture: undefined };
  return (
    <Shapes page={page} height={height} maxWidth={maxWidth}>
      {pill ? <PhonePillSkeleton /> : null}
      {shapes(raw).map(([x, y, w, h, r, kind], i) => words[i] ? <Heading key={i} word={words[i]!} /> : words[i] === null ? null : picture?.[1] === i ? <EarlyPicture key={i} picture={picture} /> : (
        <i key={i} className={kind === 'b' && BIG_PICTURE < ((w as number) / 1000) * width * (h as number) ? 'b m' : (kind as string)}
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
