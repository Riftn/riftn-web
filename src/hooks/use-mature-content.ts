import { useTranslation as _useCopy } from 'react-i18next';
/**
 * Mature Content Setting Hook
 * ===========================
 * One account-level preference, read by the cards and written by settings.
 *
 * The server already keeps mature posts out of the public feeds unless this is
 * on, so the client half is about the surfaces where a mature post is still
 * served on purpose — a profile, the Following feed, a shared link. There it
 * renders behind a content warning until the reader taps through, or not at
 * all if they have opted in.
 *
 * Signed out means off. Nothing to read, and the feeds they are served are
 * already filtered server-side.
 *
 * @module hooks/use-mature-content
 */

import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { updateProfile } from '@/lib/api/dehub';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubProfile, type ProfileData } from '@/hooks/use-dehub-profile';

/** The server knows the date of birth and still wants to see an adult (components/app/age-check). */
export const needsAgeCheck = (error: unknown) => (error as { code?: string } | null)?.code === 'MATURE_AGE_CHECK_NEEDED';

export function useMatureContent() {
  const { t: _copy } = _useCopy();
  const { walletAddress, isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useDeHubProfile({
    userId: walletAddress || undefined,
    enabled: !!walletAddress && isAuthenticated,
  });

  const showMatureContent = profile?.showMatureContent === true;

  const mutation = useMutation({
    mutationFn: ({ enabled, birthDate }: { enabled: boolean; birthDate?: string }) =>
      updateProfile({ showMatureContent: enabled, birthDate }),
    onSuccess: (_result, { enabled }) => {
      // Known from here on, also while the profile is read again.
      queryClient.setQueryData<ProfileData>(['dehub-profile', walletAddress, undefined], (old) => old && { ...old, showMatureContent: enabled });
      // The feeds are filtered server-side on this value, so they have to be
      // refetched rather than patched — turning it on adds posts that were
      // never in the cached pages to begin with.
      queryClient.invalidateQueries({ queryKey: ['dehub-profile'] });
      queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
      queryClient.invalidateQueries({ queryKey: ['dehub-feed'] });
      queryClient.invalidateQueries({ queryKey: ['story-shelf'] });
    },
    onError: (error) => !needsAgeCheck(error) && toast.error(_copy("copy.e0a91d4247fc", { defaultValue: "Could not save that. Try again." })),
  });

  /** Turning it on needs a date of birth: open MatureAgeSheet instead. */
  const turnOffMatureContent = useCallback(() => mutation.mutate({ enabled: false }), [mutation]);
  /** Resolves once saved. MatureAgeSheet calls this with the date it asked for. */
  const turnOnMatureContent = useCallback(
    (birthDate: string) => mutation.mutateAsync({ enabled: true, birthDate }),
    [mutation],
  );

  return {
    showMatureContent,
    turnOffMatureContent,
    turnOnMatureContent,
    isLoading,
    isSaving: mutation.isPending,
  };
}
