/** How many pictures there are for profiles without a cover (src/assets/banners/default-banner-<n>.webp). */
export const DEFAULT_BANNER_COUNT = 9;

/** Which of them a person has: the same one on every visit, picked by their wallet. */
export function defaultBannerNumber(walletAddress?: string): number {
  let sum = 0;
  for (const char of walletAddress?.toLowerCase() ?? '') sum += char.charCodeAt(0);
  return (sum % DEFAULT_BANNER_COUNT) + 1;
}
