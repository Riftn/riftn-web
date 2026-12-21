import { lazy, Suspense, useEffect, useState } from 'react';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import type { ActivityPlay } from './activity-play';
import { colors } from './activity';

const LiveFeedPreview = lazy(() => import('@/components/app/cards/LiveFeedPreview').then(m => ({ default: m.LiveFeedPreview })));

/**
 * One page of activity inside the Moments viewer: an on-air stream plays right
 * here; everything else shows its picture (or the person's face on the
 * activity colour when there is none) with what it is in plain words.
 */
export function ActivityPage({ play, cover, author, face, muted, onReady }: {
  play: ActivityPlay;
  cover: string | null;
  author: StoryAuthor;
  face?: string | null;
  muted: boolean;
  onReady: () => void;
}) {
  // Nothing to wait for without a picture: the clock may start at once.
  const [broken, setBroken] = useState(false);
  const picture = broken ? null : cover;
  useEffect(() => {
    if (!picture || play.live) return onReady();
    // A slow picture never holds the page: the clock starts after 4 s anyway.
    const id = window.setTimeout(onReady, 4000);
    return () => window.clearTimeout(id);
  }, [picture, play.live, onReady]);
  const tint = colors[play.kind];
  return (
    <div data-sv-activity data-activity-kind={play.kind} style={{ '--activity-dark': tint[0] } as React.CSSProperties}>
      {play.live ? (
        <Suspense fallback={cover ? <img data-sv-media src={cover} alt="" draggable={false} /> : null}>
          <LiveFeedPreview eager urls={play.live.urls} streamId={play.live.streamId} creatorId={author.address}
            thumbnail={cover ?? undefined} muted={muted} className="absolute inset-0 w-full h-full" />
        </Suspense>
      ) : (
        <>
          {picture && <img data-sv-activity-blur src={picture} alt="" aria-hidden draggable={false} />}
          <div data-sv-activity-body>
            {picture ? (
              <img data-sv-activity-cover src={picture} alt={play.title ?? ''} onLoad={onReady} onError={() => setBroken(true)} draggable={false} />
            ) : (
              <div data-sv-activity-face>{face ? <img src={face} alt="" draggable={false} /> : <span />}</div>
            )}
            {(play.title || play.detail) && (
              <div data-sv-activity-text>
                {play.title && <b>{play.title}</b>}
                {play.detail && <span>{play.detail}</span>}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
