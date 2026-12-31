/**
 * Lazy doors to XmasDecor, so the nav and Home pay nothing until someone turns
 * Christmas decorations on (lib/christmas-decor). Icons show the normal glyph
 * while the chunk loads; overlays show nothing.
 */

import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import type { LucideProps } from 'lucide-react';
import { useChristmasDecor } from '@/lib/christmas-decor';
import { useNewYear } from '@/lib/new-year';
import type { XmasFaceSnow, XmasPillDecor } from './XmasDecor';
import type { XmasFlakes } from './XmasSnow';

const load = () => import('./XmasDecor');
const loadSnow = () => import('./XmasSnow');
const FaceSnow = lazy(() => load().then((m) => ({ default: m.XmasFaceSnow })));
const Snow = lazy(() => loadSnow().then((m) => ({ default: m.XmasSnow })));
const Flakes = lazy(() => loadSnow().then((m) => ({ default: m.XmasFlakes })));
const PillDecor = lazy(() => load().then((m) => ({ default: m.XmasPillDecor })));
const HomeIcon = lazy(() => load().then((m) => ({ default: m.XmasHomeIcon })));
const GiftIcon = lazy(() => load().then((m) => ({ default: m.XmasGiftIcon })));

type FaceProps = ComponentProps<typeof XmasFaceSnow>;
type PillProps = ComponentProps<typeof XmasPillDecor>;
type IconProps = Omit<LucideProps, 'ref'> & { fallback: ReactNode };

export function LazyXmasFaceSnow(props: FaceProps) {
  return <Suspense fallback={null}><FaceSnow {...props} /></Suspense>;
}

/** Snow on the page: posts, stories, side panels and the empty sides. New Year's fireworks take its place. */
export function XmasSnowGate() {
  const on = useChristmasDecor();
  return !useNewYear() && on ? <Suspense fallback={null}><Snow /></Suspense> : null;
}

export function LazyXmasFlakes(props: ComponentProps<typeof XmasFlakes>) {
  return <Suspense fallback={null}><Flakes {...props} /></Suspense>;
}

export function LazyXmasPillDecor(props: PillProps) {
  return <Suspense fallback={null}><PillDecor {...props} /></Suspense>;
}

export function LazyXmasHomeIcon({ fallback, ...props }: IconProps) {
  return <Suspense fallback={fallback}><HomeIcon {...props} /></Suspense>;
}

export function LazyXmasGiftIcon({ fallback, ...props }: IconProps) {
  return <Suspense fallback={fallback}><GiftIcon {...props} /></Suspense>;
}
