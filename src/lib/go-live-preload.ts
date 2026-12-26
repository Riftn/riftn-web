import type { QueryClient } from '@tanstack/react-query';

/**
 * Warm everything the go-live path needs before the creator asks for it.
 *
 * Called the moment a pointer heads for a Live button (hover, press, opening
 * the create menu) and again when the composer switches to Livestream, so the
 * composer, its "scheduled livestreams" list, the broadcaster and the host
 * chat are already in memory by the time each one is drawn. Without this each
 * of them arrived after the sheet had painted and pushed things around.
 *
 * Safe to call repeatedly: module imports are cached by the browser and the
 * query is skipped while it is fresh.
 */
let modulesWarm = false;

export function preloadGoLive(queryClient?: QueryClient | null, walletAddress?: string | null) {
  if (!modulesWarm) {
    modulesWarm = true;
    void import('@/features/post/PostModal').catch(() => { modulesWarm = false; });
    void import('@/features/post/components/ScheduledLivestreams').catch(() => {});
    void import('@/components/app/modals/GoLiveModal').catch(() => {});
    void import('@/components/app/modals/GoLiveBroadcaster').catch(() => {});
    void import('@/components/app/cards/LivePostChat').catch(() => {});
  }
  if (queryClient && walletAddress) {
    void queryClient.prefetchQuery({
      queryKey: ['composer-scheduled-streams', walletAddress],
      queryFn: () => import('@/lib/api/dehub/livestream').then((m) => m.getUserScheduledStreams(walletAddress)),
      staleTime: 30_000,
    });
  }
}
