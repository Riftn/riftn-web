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
      data-keep-dark={isFollowing ? undefined : ''}
      onClick={(event) => {
        event.stopPropagation();
        if (!walletAddress) { openLoginModal(); return; }
        void toggleFollowFor(queryClient, creatorId, isFollowing, { name });
      }}
      className={cn(
        'h-8 shrink-0 rounded-lg border px-4 text-[13px] font-semibold transition-colors',
        isFollowing
          ? 'border-white/[0.14] bg-white/[0.06] text-white/85 hover:bg-white/[0.1]'
          : 'border-white/30 bg-black/50 text-white hover:border-white/50 hover:bg-white/[0.06]',
        // Signed in, the seat waits for the answer instead of flashing Follow.
        walletAddress && !profile && known === undefined && 'invisible',
      )}
    >
      {isFollowing ? t('follow.following') : t('follow.follow')}
    </button>
  );
}
