import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { isDesktopPointer } from '@/lib/desktop-pointer';

/**
 * How far below a phone screen the next page is asked for once the reader
 * scrolls. One flick travels about 3,000px, further than a page takes to come
 * back, so a list that waits for its end to show stops dead under the glide.
 */
export const PHONE_PAGE_LEAD = 4200;

/** Pages read in a row while the reader stands still: a filter that hides nearly every post must not read the whole list. */
const MAX_WITHOUT_SCROLL = 6;

interface NextPageAhead {
  hasNextPage: boolean | undefined;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
  /** The list's own distance: used until the first scroll, so opening a list reads no extra page, and always on a computer. */
  near: number;
  /** Shared by two views of one list, so only one of them asks. */
  busyRef?: MutableRefObject<boolean>;
  /** How many rows are drawn, for a list that has them all and only draws more: it never reports fetching. */
  shown?: number;
}

/**
 * The box the list scrolls in, when that is a sheet or a side panel. The page
 * itself is no such box: <body> looks like one, but it is as tall as the whole
 * list, so the end of the list would always count as near.
 */
function scrollBox(end: HTMLElement): HTMLElement | null {
  for (let box = end.parentElement; box; box = box.parentElement) {
    if (!/auto|scroll/.test(getComputedStyle(box).overflowY)) continue;
    if (box.scrollHeight > box.clientHeight + 1 && box.clientHeight <= window.innerHeight) return box;
  }
  return null;
}

/** Ref for the element at the end of a list. Reads the next page well before the reader gets there. */
export function useNextPageAhead({ hasNextPage, isFetchingNextPage, fetchNextPage, near, busyRef, shown }: NextPageAhead) {
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [paused, setPaused] = useState(false);
  const [looks, setLooks] = useState(0);
  const missed = useRef(false);
  const ownBusy = useRef(false);
  const busy = busyRef ?? ownBusy;
  const inARow = useRef(0);
  const moved = useRef(false);
  const stopped = useRef(false);
  const read = useRef(fetchNextPage);
  read.current = fetchNextPage;

  const watching = !!end && !!hasNextPage;
  useEffect(() => {
    if (!watching) return;
    // The touch counts too: on a short first page the glide is quicker than a page.
    const onScroll = () => {
      if (inARow.current) inARow.current = 0;
      if (!moved.current) {
        moved.current = true;
        setScrolled(true);
      }
      if (stopped.current) {
        stopped.current = false;
        setPaused(false);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('touchmove', onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('touchmove', onScroll, { capture: true });
    };
  }, [watching]);

  // Armed again after every page: observing reports where the end is now, which
  // covers a page too short to push it out of range.
  useEffect(() => {
    if (!end || !hasNextPage || isFetchingNextPage || paused) return;
    const lead = scrolled && !isDesktopPointer() ? Math.max(near, PHONE_PAGE_LEAD) : near;
    const observer = new IntersectionObserver((entries) => {
      // Told once, and only once: an answer that comes while a page is still on
      // its way is kept, or a list whose page was dropped would never go on.
      missed.current = entries[0].isIntersecting && busy.current;
      if (!entries[0].isIntersecting || busy.current) return;
      if (inARow.current >= MAX_WITHOUT_SCROLL) {
        stopped.current = true;
        setPaused(true);
        return;
      }
      inARow.current += 1;
      busy.current = true;
      void Promise.resolve(read.current()).finally(() => {
        busy.current = false;
        if (missed.current) {
          missed.current = false;
          setLooks((n) => n + 1);
        }
      });
    }, { root: scrollBox(end), rootMargin: `0px 0px ${lead}px 0px` });
    observer.observe(end);
    return () => observer.disconnect();
  }, [end, hasNextPage, isFetchingNextPage, paused, scrolled, near, busy, shown, looks]);

  return useCallback((node: HTMLElement | null) => setEnd(node), []);
}
