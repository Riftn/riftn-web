import { lazyWithRetry } from '@/lib/lazy-with-retry';

/** The badge card stands above the tabs: coming after them it would push the page down, so the page loads it ahead and waits for it. */
export const BadgeMuseumPanel = lazyWithRetry(() => import('./BadgeMuseum').then((m) => ({ default: m.BadgeMuseumPanel })));

let ready = false;
export const badgePanelReady = () => ready;
export const loadBadgePanel = () => BadgeMuseumPanel.preload().then(() => { ready = true; });
