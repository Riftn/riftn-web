/**
 * "Show my follower numbers" off stores customs.followVisibility = 'hidden'
 * (see use-privacy-settings). Some API rows also carry followerCountVisible.
 * Visitors must not see the numbers in either case; the owner always does.
 */
export function followCountsHidden(source: {
  customs?: Record<string, unknown> | null;
  followerCountVisible?: boolean;
} | null | undefined): boolean {
  if (!source) return false;
  if (source.followerCountVisible === false) return true;
  return source.customs?.followVisibility === 'hidden';
}
