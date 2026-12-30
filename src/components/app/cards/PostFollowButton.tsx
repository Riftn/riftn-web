/**
 * Follow on an opened post, at the top right beside the three dots. Feed cards
 * never show it. Same state as StageCreatorRow, the phone post page's row.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useDeHubProfile } from '@/hooks/use-dehub-profile';
import { toggleFollowFor, useFollowOverrides } from '@/hooks/use-follow';
import { cn } from '@/lib/utils';

export function PostFollowButton({ creatorId, name }: { creatorId: string; name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { walletAddress, openLoginModal } = useAuth();
  const { data: profile } = useDeHubProfile({ userId: creatorId, address: walletAddress || undefined, enabled: !!walletAddress });
  const known = useFollowOverrides().get(creatorId.toLowerCase()) ?? profile?.isFollowing;
  const isFollowing = known === true;
  if (walletAddress?.toLowerCase() === creatorId.toLowerCase()) return null;
  return (
    <button
      type="button"
      data-post-follow={isFollowing ? 'following' : 'follow'}
      onClick={(event) => {
        event.stopPropagation();
        if (!walletAddress) { openLoginModal(); return; }
        void toggleFollowFor(queryClient, creatorId, isFollowing, { name });
      }}
      className={cn(
        // Colours and hairline: light-contrast.css. The same 20px height and the
        // same line as the icons beside it, with a full size tap target.
        'relative mr-0.5 h-5 shrink-0 -translate-y-[4.5px] rounded-md px-2 text-[12px] font-medium leading-none transition-colors',
        "after:absolute after:-inset-x-2 after:-inset-y-3 after:content-['']",
        // Signed in, the seat waits for the answer instead of flashing Follow.
        walletAddress && !profile && known === undefined && 'invisible',
      )}
    >
      {isFollowing ? t('follow.following') : t('follow.follow')}
    </button>
  );
}
