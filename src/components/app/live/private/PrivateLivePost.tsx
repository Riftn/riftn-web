/** The page of a private live this viewer is not in: the door, in the player's place. */
import { useCallback } from 'react';
import { CardHeader } from '@/components/app/cards/CardHeader';
import { useDarkSurface } from '@/contexts/ThemeContext';
import type { LiveStream } from '@/types/feed.types';
import { PrivateLiveDoor } from './PrivateLiveDoor';
import { noteLetIn } from './let-in';

export function PrivateLivePost({ stream, immersive, onOpened }: { stream: LiveStream; immersive?: boolean; onOpened: () => void }) {
  // Dark in every theme, like the live it opens into.
  useDarkSurface();
  const { streamId } = stream;
  const opened = useCallback(() => { noteLetIn(streamId); onOpened(); }, [streamId, onOpened]);
  const door = (
    <PrivateLiveDoor
      streamId={streamId}
      view={stream.privateLive ?? { status: 'none' }}
      hostName={stream.streamer}
      hostAvatar={stream.avatar}
      title={stream.title?.trim() || undefined}
      cover={stream.thumbnail || undefined}
      ended={!stream.isLive}
      fullScreen={immersive}
      onOpened={opened}
    />
  );
  if (immersive) return door;
  return (
    <div data-private-live-post className="isolate">
      <CardHeader
        postPage
        username={stream.streamer}
        handle={stream.creatorUsername}
        avatarSeed={stream.avatar}
        contentType="live"
        isLive={stream.isLive}
        creatorId={stream.creatorId}
        creatorUsername={stream.creatorUsername}
        badgeBalance={stream.creatorBadgeBalance}
      />
      <div className="relative aspect-video overflow-hidden rounded-lg bg-black">{door}</div>
      {stream.title?.trim() && <h3 className="mt-3 text-sm text-white">{stream.title}</h3>}
    </div>
  );
}
