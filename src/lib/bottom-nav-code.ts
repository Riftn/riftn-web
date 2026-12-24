import { lazyWithRetry } from './lazy-with-retry';

// Share the resolved module with the layout so a narrow first render never
// has to wait on a second React.lazy promise.
export const MobileBottomNav = lazyWithRetry(() =>
  import('@/components/app/MobileBottomNav').then(({ MobileBottomNav }) => ({ default: MobileBottomNav })),
);

export async function loadAppLayout<T>(load: () => Promise<T>, narrow: boolean): Promise<T> {
  if (!narrow) return load();
  const [layout] = await Promise.all([load(), MobileBottomNav.preload()]);
  return layout;
}
