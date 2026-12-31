import { deletePost } from '@/lib/api/dehub/content';
import { getLiveStream } from '@/lib/api/dehub/livestream';

/**
 * Takes down the post of a live that never went on air, and only that. This
 * device can be wrong about it: after a server restart one was live with people
 * watching while its own screen still said "connecting", and leaving it deleted
 * the post and the replay. `startedAt` is set by the server when a live really
 * airs, so it decides, and a server that can't be asked keeps the post.
 * App twin: riftn-mobile libs/live-never-aired.ts.
 */
export async function removeIfNeverAired(tokenId: string | number, streamId?: string): Promise<boolean> {
  if (streamId) {
    const stream = await getLiveStream(streamId).then((r) => r.result, () => null);
    if (!stream?.address || stream.startedAt) return false;
  }
  await deletePost(String(tokenId));
  return true;
}
