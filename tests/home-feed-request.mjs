// Vite groups HomeFeed.tsx and the cards in PostFeed. Only its script
// proves the feed was requested, even when Home already uses PostParts.
export function isHomeFeedRequest(request) {
  return /^https:\/\/riftn\.com\/assets\/PostFeed-[\w-]{8}\.js$/.test(request.url());
}
