import pairs from './guide-companions.json';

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

/** @template T
 * @param {string} slug
 * @param {Map<string, T>} published
 * @returns {T[]}
 */
export function guideCompanions(slug, published) {
  const selected = [];
  for (const next of companions.get(slug) || []) {
    const post = published.get(next);
    if (post && next !== slug) selected.push(post);
  }
  return selected;
}
