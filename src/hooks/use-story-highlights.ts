import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { useMatureContent } from '@/hooks/use-mature-content';
import { getStoryArchive } from '@/lib/api/dehub/stories';
import { getHighlights } from '@/lib/api/dehub/story-highlights';

/** A profile's story highlights, and whether its owner has something to add one from. */
export function useStoryHighlights(profileAddress: string | undefined) {
  const { walletAddress, isAuthenticated } = useAuth();
  const address = profileAddress?.toLowerCase() ?? '';
  const own = isAuthenticated && !!address && walletAddress?.toLowerCase() === address;
  const { showMatureContent } = useMatureContent();
  const kidsMode = useKidsModeLock();
  const canSeeMature = showMatureContent && !kidsMode;

  const { data, isFetched } = useQuery({
    queryKey: ['story-highlights', address, isAuthenticated ? walletAddress?.toLowerCase() : 'guest', canSeeMature],
    queryFn: () => getHighlights(address, isAuthenticated),
    enabled: !!address,
    staleTime: 60_000,
    retry: false,
  });
  // Nothing to add from until there is a story in the archive.
  const needsArchive = own && data?.highlights.length === 0;
  const archive = useQuery({
    queryKey: ['story-highlights-archive', address],
    queryFn: () => getStoryArchive(undefined, 1),
    enabled: needsArchive,
    staleTime: 60_000,
    retry: false,
  });
  const highlights = data?.highlights ?? [];
  return {
    highlights,
    own,
    canSeeMature,
    canAdd: own && !!data && (highlights.length > 0 || !!archive.data?.items.length),
    /** Known whether the row stands on the page. */
    isSettled: isFetched && (!needsArchive || archive.isFetched),
  };
}
