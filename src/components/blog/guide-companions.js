import pairs from './guide-companions.json';
import hubs from './guide-hubs.json';

// A practical follow-up is useful in both directions. Keep the order
// editorial and ignore retired titles when looking up published posts.
const companions = new Map();
function connect(from, to) {
  if (!companions.has(from)) companions.set(from, new Set());
  companions.get(from).add(to);
}
for (const [slug, related] of Object.entries(pairs)) {
  for (const other of related) {
    connect(slug, other);
    connect(other, slug);
  }
}

// Each topic has one main guide. Its narrower guides link back to it, after
// their own companions, so readers and crawlers can find the full comparison.
const hubOf = new Map();
for (const [hub, slugs] of Object.entries(hubs)) {
  for (const slug of slugs) hubOf.set(slug, hub);
}

/** @template T
 * @param {string} slug
 * @param {Map<string, T>} published
 * @returns {T[]}
 */
export function guideCompanions(slug, published) {
  const selected = [];
  for (const next of new Set([...(companions.get(slug) || []), hubOf.get(slug)])) {
    const post = published.get(next);
    if (post && next !== slug) selected.push(post);
  }
  return selected;
}
