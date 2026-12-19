import { useEffect, useRef } from 'react';

// Tapping the time on a post's own video drops that moment into the reply
// box. The box may not be on screen yet (phone sheet still sliding up), so the
// last tap waits a few seconds for one that is.
const TAG_EVENT = 'riftn:video-time-tag';
const TAG_WAIT_MS = 4000;
const RETRY_MS = 120;
let pendingTag: { id: string; seconds: number; at: number } | null = null;

export function tagVideoTime(id: string, seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return;
  pendingTag = { id: String(id), seconds, at: Date.now() };
  window.dispatchEvent(new Event(TAG_EVENT));
}

/** True when the element is laid out and at least partly inside the window. */
export function onScreen(el: Element | null | undefined) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
}

export function useVideoTimeTag(
  id: string | undefined,
  insert: (seconds: number) => void,
  ready: () => boolean = () => true,
) {
  const insertRef = useRef(insert);
  const readyRef = useRef(ready);
  insertRef.current = insert;
  readyRef.current = ready;
  useEffect(() => {
    if (!id) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const take = () => {
      clearTimeout(timer);
      const tag = pendingTag;
      if (!tag || tag.id !== String(id) || Date.now() - tag.at > TAG_WAIT_MS) return;
      // Another reply box for the same post (off screen) leaves it for this one.
      if (!readyRef.current()) {
        timer = setTimeout(take, RETRY_MS);
        return;
      }
      pendingTag = null;
      insertRef.current(tag.seconds);
    };
    take();
    window.addEventListener(TAG_EVENT, take);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(TAG_EVENT, take);
    };
  }, [id]);
}
