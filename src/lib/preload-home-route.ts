type Load = () => Promise<unknown>;

// index.html has already started both module trees on Home. Avoid evaluating
// both graphs in the same task when their shared stylesheet finishes loading.
// Without those hints, keep the imports parallel to avoid a network waterfall.
export async function preloadHomeRoute(layout: Load, home: Load, hinted: boolean) {
  if (!hinted) {
    await Promise.all([layout(), home()]);
    return;
  }

  await layout();
  performance.mark?.('home-layout-ready');
  const { scheduler } = globalThis as typeof globalThis & { scheduler?: { yield?: () => Promise<void> } };
  if (scheduler?.yield) await scheduler.yield();
  else await new Promise<void>(resolve => setTimeout(resolve, 0));
  performance.mark?.('home-feed-start');
  await home();
  performance.mark?.('home-feed-ready');
}
