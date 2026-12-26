/**
 * Keep what is already on screen where it is.
 *
 * A list built from two feeds (Shorts: videos and photos, mixed one for one)
 * changes its order every time either feed lands another page: the new page
 * slots into the middle, and rows the person is looking at shuffle. This puts
 * the items already shown first, in the order they were shown, and everything
 * new after them in the list's own order.
 */
export function keepShownOrder<T>(shown: readonly string[], list: readonly T[], idOf: (item: T) => string): T[] {
  if (!shown.length) return list.slice();
  const byId = new Map<string, T>();
  for (const item of list) {
    const id = idOf(item);
    if (!byId.has(id)) byId.set(id, item);
  }
  const out: T[] = [];
  const placed = new Set<string>();
  for (const id of shown) {
    const item = byId.get(id);
    if (item !== undefined && !placed.has(id)) {
      out.push(item);
      placed.add(id);
    }
  }
  for (const item of list) {
    const id = idOf(item);
    if (placed.has(id)) continue;
    out.push(item);
    placed.add(id);
  }
  return out;
}

// Shuffle a snapshot once. Later pages keep their server order after this prefix.
export function shuffledShortIds(ids: readonly string[], previousFirst?: string): string[] {
  const order = [...new Set(ids)];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.length > 1 && order[0] === previousFirst) {
    [order[0], order[1]] = [order[1], order[0]];
  }
  return order;
}
