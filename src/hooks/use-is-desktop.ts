/**
 * Reactive `(min-width: 1024px)` viewport flag (Tailwind's `lg`).
 *
 * Use to skip MOUNTING desktop-only UI on mobile instead of hiding it with
 * `hidden lg:block` — CSS-hidden components still run their queries, intervals
 * and animations for chrome that can never be seen.
 */
import { createViewportQuery } from './use-viewport-query';

export const useIsDesktopViewport = createViewportQuery('(min-width: 1024px)');
