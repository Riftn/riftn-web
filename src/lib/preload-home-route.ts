type Load = () => Promise<unknown>;

// index.html has already started both module trees on Home. Avoid evaluating
// both graphs in the same task when their shared stylesheet finishes loading.
// Without those hints, keep the imports parallel to avoid a network waterfall.
async function yieldToBrowser() {
  const { scheduler } = globalThis as typeof globalThis & { scheduler?: { yield?: () => Promise<void> } };
  if (scheduler?.yield) await scheduler.yield();
  else await new Promise<void>(resolve => setTimeout(resolve, 0));
}

export async function preloadHomeRoute(layout: Load, home: Load, hinted: boolean, sidebar?: Load) {
  if (!hinted) {
    await Promise.all([layout(), home()]);
    return;
  }

  // AppLayout still imports the sidebar statically. Give it a separate
  // evaluation turn on desktop and leave recovery to the layout loader.
  if (sidebar) {
    await sidebar().catch(() => undefined);
    performance.mark?.('home-sidebar-ready');
    await yieldToBrowser();
  }
  await layout();
  performance.mark?.('home-layout-ready');
  await yieldToBrowser();
  performance.mark?.('home-feed-start');
  await home();
  performance.mark?.('home-feed-ready');
}
