/**
 * The parts a Story is shown with, each in its own file. Whoever has them
 * loaded first (`preload`) opens a Story in one go: React holds every part it
 * has to wait for back a little longer than its download took.
 */
import { lazyWithRetry } from '@/lib/lazy-with-retry';

export const StoriesHost = lazyWithRetry(() => import('./StoriesHost'));
export const StoryViewer = lazyWithRetry(() => import('./StoryViewer').then(m => ({ default: m.StoryViewer })));
export const YearPage = lazyWithRetry(() => import('./year/YearPage').then(m => ({ default: m.YearPage })));

/** Everything someone's year opens with. A part that did not come is waited for by the viewer itself. */
export const loadYearViewer = () => Promise.allSettled([
  StoriesHost.preload(), StoryViewer.preload(), YearPage.preload(),
  import('./year/year-world').then(m => m.monoReady()),
]);
