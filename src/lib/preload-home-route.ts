type Load = () => Promise<unknown>;

// index.html has already started both module trees on Home. Avoid evaluating
// both graphs in the same task when their shared stylesheet finishes loading.
// Without those hints, keep the imports parallel to avoid a network waterfall.
export async function yieldToBrowser() {
  const { scheduler } = globalThis as typeof globalThis & { scheduler?: { yield?: () => Promise<void> } };
  if (scheduler?.yield) await scheduler.yield();
  else await new Promise<void>(resolve => setTimeout(resolve, 0));
}

export async function preloadHomeRoute(layout: Load, home: Load, hinted: boolean, sidebar?: Load, phoneBar?: Load) {
  if (!hinted) {
    await Promise.all([layout(), home()]);
    return;
  }

  // The phone bar and layout are already downloading in parallel. Let the
  // provider graph finish its current turn before evaluating the navigation.
  if (phoneBar) {
    await yieldToBrowser();
    await phoneBar().catch(() => undefined);
    performance.mark?.('home-phone-bar-ready');
    await yieldToBrowser();
  }
  // Give the desktop rail its own evaluation turn before the layout.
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
