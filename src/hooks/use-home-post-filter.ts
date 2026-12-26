import { useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { homePostVisible } from '@/lib/home-post-visibility';

export function useHomeMatureAllowed() {
  const { isAuthenticated, isLoading, walletAddress } = useAuth();
  const kids = useKidsModeLock();
  const ready = !kids && !isLoading && isAuthenticated && !!walletAddress;
  const profile = useDeHubProfile({ userId: walletAddress || undefined, enabled: ready });
  // A localStorage placeholder may predate an opt-out.
  return ready && profile.isSuccess && !profile.isPlaceholderData && profile.dataUpdatedAt > 0
    && !profile.isRefetching && profile.data?.showMatureContent === true;
}

export function useHomePostFilter() {
  const allow = useHomeMatureAllowed();
  return useCallback((post: unknown) => homePostVisible(post, allow), [allow]);
}
