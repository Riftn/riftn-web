import { startTransition, useEffect, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { creatorPetQuery, useCreatorPet } from '@/components/app/pet/profile-pet';
import { badgePanelReady, loadBadgePanel } from '@/components/app/profile/badge-panel';
import { pinnedCommunitiesQuery, usePinnedCommunities } from '@/hooks/use-communities';
import { setOpeningReads, type ProfileData } from '@/hooks/use-dehub-profile';
import { milestonesQuery, useMilestones } from '@/hooks/use-milestones';
import { mutualFollowersQuery, useMutualFollowers } from '@/hooks/use-mutual-followers';
import { profileContentCountsQuery } from '@/hooks/use-profile-content-counts';
import { storyHighlightsQuery, useStoryHighlights } from '@/hooks/use-story-highlights';
import { getAuthToken } from '@/lib/api/dehub';
import { isKidsModeLocked } from '@/lib/kids-mode-lock';
import { userProposalRepostsQuery, userRepostsQuery } from '@/lib/user-reposts';

/**
 * What stands above a profile's tabs: a profile waits for all of it (and for
 * its tab counts), so that it shows in one step. True once all of it is known.
 */
export function useOpeningReads(address: string | undefined): boolean {
  const { isFetched: pinsFetched } = usePinnedCommunities(address);
  const { data: museum, isFetched: badgesFetched } = useMilestones(address);
  const [panelReady, setPanelReady] = useState(badgePanelReady);
  useEffect(() => { void loadBadgePanel().then(() => setPanelReady(true)).catch(() => {}); }, []);
  const { isLoading: mutualsLoading } = useMutualFollowers({ profileAddress: address });
  const { isFetched: petFetched } = useCreatorPet(address);
  const { isSettled: highlightsSettled } = useStoryHighlights(address);
  return pinsFetched && badgesFetched && (panelReady || !museum || museum.hidden) && petFetched && highlightsSettled && !mutualsLoading;
}

/**
 * The same reads with the tap itself, into the entries the page reads: the
 * page's first drawing keeps a slow phone busy for a quarter of a second, and
 * they went out after it.
 */
export function readOpening(queryClient: QueryClient, address: string, viewer: string | undefined): void {
  void loadBadgePanel().catch(() => {});
  const signedIn = viewer && getAuthToken() ? viewer : undefined;
  const mature = !!signedIn && !isKidsModeLocked()
    && queryClient.getQueryData<ProfileData>(['dehub-profile', signedIn, undefined])?.showMatureContent === true;
  void queryClient.prefetchQuery(profileContentCountsQuery(address));
  void queryClient.prefetchQuery(pinnedCommunitiesQuery(address));
  void queryClient.prefetchQuery(milestonesQuery(address));
  void queryClient.prefetchQuery(creatorPetQuery(address));
  void queryClient.prefetchQuery(storyHighlightsQuery(address, signedIn, mature));
  if (signedIn && signedIn.toLowerCase() !== address.toLowerCase()) void queryClient.prefetchQuery(mutualFollowersQuery(signedIn, address));
  // Reposts sit between the posts. On a thin line they come after the first
  // page of posts instead (use-reposts-turn.ts).
  if (((navigator as Navigator & { connection?: { downlink?: number } }).connection?.downlink ?? 10) < 1.5) return;
  void queryClient.prefetchQuery(userRepostsQuery(address));
  void queryClient.prefetchQuery(userProposalRepostsQuery(address));
}
setOpeningReads(readOpening);

/** Whether a profile was open before, so the page can stand at once. */
function isKnown(queryClient: QueryClient, person: string): boolean {
  const address = queryClient.getQueriesData<ProfileData>({ queryKey: ['dehub-profile', person] })
    .map(([, profile]) => profile?.walletAddress).find(Boolean);
  const badges = address && queryClient.getQueryState(milestonesQuery(address).queryKey);
  return !!badges && badges.status !== 'pending';
}

/**
 * True for the first frame of a profile somebody taps on: its shape answers
 * the tap, and the page, a tenth of a second of work on a slow phone, comes
 * right after it.
 */
export function useShapeFirst(): boolean {
  const { username } = useParams<{ username?: string }>();
  const [params] = useSearchParams();
  const tapped = useNavigationType() === 'PUSH';
  const queryClient = useQueryClient();
  const [shape, setShape] = useState(() => tapped && !isKnown(queryClient, username || params.get('id') || ''));
  useEffect(() => {
    if (!shape) return;
    const show = () => startTransition(() => setShape(false));
    let soon: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => { soon = setTimeout(show); });
    const anyway = setTimeout(show, 200); // No frames come while the page is out of sight.
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(soon);
      clearTimeout(anyway);
    };
  }, [shape]);
  return shape;
}
