/**
 * Mounts the story viewer and creator over the app. Lazy: nothing of either
 * loads until someone opens a moment or taps +.
 *
 * Viewer and creator are separate chunks. The shelf warms the viewer while
 * Moments are on screen; the creator (camera, filters, sound picker) is about
 * 70 files that only people tapping + need, so it waits for that tap.
 *
 * A post opened from a Moment goes over the viewer: the viewer stays mounted,
 * hidden and held (parked), and Back shows it again in the same render as the
 * page under it, on the same Moment. Closing it and opening it again on the
 * way back showed that page first.
 *
 * The router location this host sees can be held on the page under a post
 * overlay (SurfaceTransition, PersistentPageCache), so the history entry is
 * read from the browser itself, and Back (popstate) re-renders the host.
 */
import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useStoriesStore } from '@/store/storiesStore';
import { StoryViewer } from './lazy-viewer';
import { StoryOpening } from './StoryLoading';

export const loadStoryViewer = () => StoryViewer.preload();
export const loadStoryCreator = () => import('./StoryCreator');
const StoryCreator = lazy(() => loadStoryCreator().then(m => ({ default: m.StoryCreator })));

function subscribeHistory(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}
const historySnapshot = () => `${(window.history.state as { key?: string } | null)?.key ?? 'default'}\n${window.location.pathname}`;

export default function StoriesHost() {
  // Still read so a router change re-renders the host; the entry itself comes from the browser.
  useLocation();
  const [key, pathname] = useSyncExternalStore(subscribeHistory, historySnapshot).split('\n');
  const { walletAddress } = useAuth();
  const parked = useStoriesStore(s => s.parked);
  useEffect(() => {
    const { parked: saved, closeViewer } = useStoriesStore.getState();
    if (!saved) return;
    if (saved.wallet !== (walletAddress?.toLowerCase() ?? null)) return closeViewer();
    if (key === saved.origin) {
      // Back on the page it was opened from: the viewer is in front again.
      if (saved.away) useStoriesStore.setState({ parked: null });
      return;
    }
    if (pathname === saved.path) {
      if (!saved.away) useStoriesStore.setState({ parked: { ...saved, away: true } });
      return;
    }
    // Somewhere else from the post: the Moments are left behind.
    closeViewer();
  }, [key, pathname, walletAddress, parked]);
  const viewer = useStoriesStore(s => s.viewer);
  const creator = useStoriesStore(s => s.creator);
  const closeViewer = useStoriesStore(s => s.closeViewer);
  const closeCreator = useStoriesStore(s => s.closeCreator);
  // Worked out here, not in the effect, so the viewer shows in the same
  // render as the page Back returns to.
  const covered = !!parked && !(parked.away && key === parked.origin);
  return (
    <>
      {viewer && (
        <Suspense fallback={covered ? null : <StoryOpening entry={viewer.entries[viewer.author]} item={viewer.item} plain={!!viewer.entries[viewer.author]?.items[viewer.item]?.activity?.year} onClose={closeViewer} />}>
          <StoryViewer
            key={`${viewer.entries[viewer.author]?.author.address}-${viewer.item}-${viewer.entries[viewer.author]?.items[viewer.item]?.id ?? ''}-${viewer.openComments}`}
            entries={viewer.entries}
            startAuthor={viewer.author}
            startItem={viewer.item}
            openComments={viewer.openComments}
            covered={covered}
            onClose={closeViewer}
          />
        </Suspense>
      )}
      {creator && (
        <Suspense fallback={null}>
          <StoryCreator onClose={closeCreator} remixSource={creator.remixSource} postTokenId={creator.postTokenId} postImageIndex={creator.postImageIndex} photo={creator.photo} seconds={creator.seconds} />
        </Suspense>
      )}
    </>
  );
}
