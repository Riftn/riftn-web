import { useCallback, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { homePostVisible } from '@/lib/home-post-visibility';

/** The member whose own profile the server has answered with on this page. */
let answeredFor: string | null = null;

export function useHomeMatureAllowed() {
  const { isAuthenticated, isLoading, walletAddress } = useAuth();
  const kids = useKidsModeLock();
  const ready = !kids && !isLoading && isAuthenticated && !!walletAddress;
  const profile = useDeHubProfile({ userId: walletAddress || undefined, enabled: ready });
  const has = ready && profile.isSuccess && !profile.isPlaceholderData && profile.dataUpdatedAt > 0;
  // What was saved on this device may predate an opt-out, so the first answer is
  // waited for. After that a profile that is read again keeps its last answer:
  // dropping it meanwhile took these posts out of the feed and put them back.
  const answered = has && (!profile.isRefetching || answeredFor === walletAddress);
  useEffect(() => {
    if (answered) answeredFor = walletAddress;
    else if (!ready) answeredFor = null;
  }, [answered, ready, walletAddress]);
  return answered && profile.data?.showMatureContent === true;
}

export function useHomePostFilter() {
  const allow = useHomeMatureAllowed();
  return useCallback((post: unknown) => homePostVisible(post, allow), [allow]);
}
