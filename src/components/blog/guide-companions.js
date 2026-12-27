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

// Company news from before this date describes DeHub as it was. Its readers
// are sent to the guide on what Riftn is today.
const NEWS_BEFORE = '2026-01-01';
const NEWS_HUB = 'first-user-built-social-network';

/** @template {{ publishedAt?: string }} T
 * @param {string} slug
 * @param {Map<string, T>} published
 * @returns {T[]}
 */
export function guideCompanions(slug, published) {
  const selected = [];
  const date = published.get(slug)?.publishedAt;
  const hub = hubOf.get(slug) || (date && date < NEWS_BEFORE ? NEWS_HUB : undefined);
  for (const next of new Set([...(companions.get(slug) || []), hub])) {
    const post = published.get(next);
    if (post && next !== slug) selected.push(post);
  }
  return selected;
}

/** The narrower guides a main guide covers, so it links down to each of them.
 * @template T
 * @param {string} slug
 * @param {Map<string, T>} published
 * @returns {T[]}
 */
export function guidesInTopic(slug, published) {
  return (Object.hasOwn(hubs, slug) ? hubs[slug] : [])
    .map(member => published.get(member))
    .filter(post => post !== undefined);
}
