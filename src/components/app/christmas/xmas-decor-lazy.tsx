/**
 * Lazy doors to XmasDecor, so the nav and Home pay nothing until someone turns
 * Christmas decorations on (lib/christmas-decor). Icons show the normal glyph
 * while the chunk loads; overlays show nothing.
 */

import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import type { LucideProps } from 'lucide-react';
import type { XmasHat, XmasPillDecor } from './XmasDecor';

const load = () => import('./XmasDecor');
const Controls = lazy(() => load().then(m => ({ default: m.ChristmasControls })));
export function LazyChristmasControls() {
  return <Suspense fallback={null}><Controls /></Suspense>;
}

const Hat = lazy(() => load().then((m) => ({ default: m.XmasHat })));
const PillDecor = lazy(() => load().then((m) => ({ default: m.XmasPillDecor })));
const HomeIcon = lazy(() => load().then((m) => ({ default: m.XmasHomeIcon })));
const GiftIcon = lazy(() => load().then((m) => ({ default: m.XmasGiftIcon })));

type HatProps = ComponentProps<typeof XmasHat>;
type PillProps = ComponentProps<typeof XmasPillDecor>;
type IconProps = Omit<LucideProps, 'ref'> & { fallback: ReactNode };

export function LazyXmasHat(props: HatProps) {
  return <Suspense fallback={null}><Hat {...props} /></Suspense>;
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
