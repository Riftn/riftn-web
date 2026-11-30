/**
 * Mounts the story viewer and creator over the app. Lazy: nothing of either
 * loads until someone opens a moment or taps +.
 *
 * Viewer and creator are separate chunks. The shelf warms the viewer while
 * Moments are on screen; the creator (camera, filters, sound picker) is about
 * 70 files that only people tapping + need, so it waits for that tap.
 */
import { lazy, Suspense } from 'react';
import { useStoriesStore } from '@/store/storiesStore';

export const loadStoryViewer = () => import('./StoryViewer');
const StoryViewer = lazy(() => loadStoryViewer().then(m => ({ default: m.StoryViewer })));
export const loadStoryCreator = () => import('./StoryCreator');
const StoryCreator = lazy(() => loadStoryCreator().then(m => ({ default: m.StoryCreator })));

export default function StoriesHost() {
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
