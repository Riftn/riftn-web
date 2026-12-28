/**
 * Keep the Scroller's slides still while someone watches.
 *
 * The feed is fetched again in the background (a saved feed going stale, the
 * live list every minute) and comes back in a new order. Taken as it is, the
 * post on screen moved to another place in the list, so the next swipe could
 * land on one already watched. Everything up to the slide after the one on
 * screen therefore keeps its place; the rest follows in the fresh order.
 */
interface Slide { id: string | number; live?: unknown }

export function holdSlides<T extends Slide>(previous: readonly T[], next: readonly T[], currentId: T['id'] | null): T[] {
  const at = currentId === null ? -1 : previous.findIndex(slide => slide.id === currentId);
  if (at < 0) return next as T[];
  const fresh = new Map(next.map(slide => [slide.id, slide]));
  const head: T[] = [];
  previous.slice(0, at + 2).forEach((slide, index) => {
    const updated = fresh.get(slide.id);
    if (updated) head.push(updated);
    // A room that ended under the viewer stays until they swipe on.
    else if (index === at && slide.live) head.push(slide);
  });
  const placed = new Set(head.map(slide => slide.id));
  return [...head, ...next.filter(slide => !placed.has(slide.id))];
}
