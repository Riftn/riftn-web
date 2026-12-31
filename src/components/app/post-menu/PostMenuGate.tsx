import { lazy, Suspense, useEffect, useState } from 'react';
import { usePostMenuState, useWhySeeingState } from '@/lib/post-menu';
import { useHidePersonState } from '@/lib/hide-person';
import { usePostShotRequest } from '@/lib/post-shot';
import { useItemMenuState, watchItemMenus } from '@/lib/item-menu';
import { BUBBLE_PICKER_EVENT } from '@/lib/chat-bubble-color';

const PostMenuHost = lazy(() => import('./PostMenuHost'));
const ChatBubbleColorHost = lazy(() => import('@/components/app/chat/ChatBubbleColorHost'));
const ItemMenuHost = lazy(() => import('./ItemMenuHost'));
const HidePersonSheet = lazy(() => import('@/components/app/hide/HidePersonSheet'));
const WhySeeingHost = lazy(() => import('./WhySeeingSheet'));
const PostShotSheet = lazy(() => import('@/components/app/post-shot/PostShotSheet'));

/**
 * Loads the post right-click menu on the first right-click and keeps it
 * mounted after, so the sheets it opens outlive the menu.
 */
export function PostMenuGate() {
  const open = usePostMenuState();
  const why = useWhySeeingState();
  const item = useItemMenuState();
  const [itemLoaded, setItemLoaded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [whyLoaded, setWhyLoaded] = useState(false);
  const hide = useHidePersonState();
  const [hideLoaded, setHideLoaded] = useState(false);
  const shot = usePostShotRequest();
  const [shotLoaded, setShotLoaded] = useState(false);
  // The colour picker a message menu opens; the host takes over from its first call on.
  const [bubbleFor, setBubbleFor] = useState<string | null>(null);
  useEffect(() => {
    const show = (e: Event) => setBubbleFor((prev) => prev ?? (e as CustomEvent<string>).detail);
    window.addEventListener(BUBBLE_PICKER_EVENT, show);
    return () => window.removeEventListener(BUBBLE_PICKER_EVENT, show);
  }, []);
  useEffect(watchItemMenus, []);
  useEffect(() => { if (item) setItemLoaded(true); }, [item]);
  useEffect(() => { if (open) setLoaded(true); }, [open]);
  useEffect(() => { if (why) setWhyLoaded(true); }, [why]);
  useEffect(() => { if (hide) setHideLoaded(true); }, [hide]);
  useEffect(() => { if (shot) setShotLoaded(true); }, [shot]);
  return (
    <>
      {(loaded || open) && (
        <Suspense fallback={null}>
          <PostMenuHost />
        </Suspense>
      )}
      {(itemLoaded || item) && (
        <Suspense fallback={null}>
          <ItemMenuHost />
        </Suspense>
      )}
      {bubbleFor && (
        <Suspense fallback={null}>
          <ChatBubbleColorHost first={bubbleFor} />
        </Suspense>
      )}
      {(whyLoaded || why) && (
        <Suspense fallback={null}>
          <WhySeeingHost />
        </Suspense>
      )}
      {(hideLoaded || hide) && (
        <Suspense fallback={null}>
          <HidePersonSheet />
        </Suspense>
      )}
      {(shotLoaded || shot) && (
        <Suspense fallback={null}>
          <PostShotSheet />
        </Suspense>
      )}
    </>
  );
}
