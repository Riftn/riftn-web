/**
 * Mounts the story viewer and creator over the app. Lazy: nothing of either
 * loads until someone opens a moment or taps +.
 *
 * Viewer and creator are separate chunks. The shelf warms the viewer while
 * Moments are on screen; the creator (camera, filters, sound picker) is about
 * 70 files that only people tapping + need, so it waits for that tap.
 */
import { lazy, Suspense, useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useStoriesStore } from '@/store/storiesStore';
import { useBrainrotSession } from '@/lib/brainrot-feed';

export const loadStoryViewer = () => import('./StoryViewer');
const StoryViewer = lazy(() => loadStoryViewer().then(m => ({ default: m.StoryViewer })));
export const loadStoryCreator = () => import('./StoryCreator');
const StoryCreator = lazy(() => loadStoryCreator().then(m => ({ default: m.StoryCreator })));

export default function StoriesHost() {
  const { key, pathname } = useLocation();
  const action = useNavigationType();
  const shorts = useBrainrotSession();
  const { walletAddress } = useAuth();
  useEffect(() => {
    const { postReturn: saved, openViewer } = useStoriesStore.getState();
    if (!saved) return;
    const sameAccount = saved.wallet === (walletAddress?.toLowerCase() ?? null);
    // Shorts covers the current route. Restore the Moment when the player closes.
    const overlay = saved.path === null;
    if (sameAccount && (overlay ? shorts && key === saved.origin : pathname === saved.path)) return;
    useStoriesStore.setState({ postReturn: null });
    const moment = saved.entries[saved.author]?.items[saved.item];
    if (sameAccount && (overlay || action === 'POP') && key === saved.origin && moment && Date.parse(moment.expiresAt) > Date.now()) {
      openViewer(saved.entries, saved.author, { item: saved.item });
    }
  }, [key, pathname, action, walletAddress, shorts]);
  const viewer = useStoriesStore(s => s.viewer);
  const creator = useStoriesStore(s => s.creator);
  const closeViewer = useStoriesStore(s => s.closeViewer);
  const closeCreator = useStoriesStore(s => s.closeCreator);
  return (
    <>
      {viewer && (
        <Suspense fallback={null}>
          <StoryViewer
            key={`${viewer.entries[viewer.author]?.author.address}-${viewer.item}-${viewer.entries[viewer.author]?.items[viewer.item]?.id ?? ''}-${viewer.openComments}`}
            entries={viewer.entries}
            startAuthor={viewer.author}
            startItem={viewer.item}
            openComments={viewer.openComments}
            onClose={closeViewer}
          />
        </Suspense>
      )}
      {creator && (
        <Suspense fallback={null}>
          <StoryCreator onClose={closeCreator} remixSource={creator.remixSource} postTokenId={creator.postTokenId} />
        </Suspense>
      )}
    </>
  );
}
