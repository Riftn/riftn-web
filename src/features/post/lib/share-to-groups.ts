import { dehubLinkFor } from '@/lib/dehub-links';
import { ShareProgress, sendShare } from '@/lib/share-send';

interface Poster { address?: string; _id?: string; username?: string; displayName?: string; avatarImageUrl?: string }

/** Sends a new post's link into the picked group chats. False when one of them did not get it. */
export async function sharePostToGroups(tokenId: string | number, groupIds: string[], user: Poster): Promise<boolean> {
  if (!user.address) return false;
  const { outcomes } = await sendShare({
    words: dehubLinkFor.post(tokenId),
    files: [],
    targets: groupIds.map(id => ({ kind: 'group' as const, id, name: '' })),
    me: {
      wallet: user.address,
      userId: user._id || user.address,
      profile: { username: user.username, displayName: user.displayName, avatarUrl: user.avatarImageUrl },
    },
    progress: new ShareProgress(),
  });
  return [...outcomes.values()].every(outcome => outcome === 'sent') && outcomes.size === groupIds.length;
}
