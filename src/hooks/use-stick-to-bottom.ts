import { useEffect, useRef, type RefObject } from 'react';

/** How far down each list stood while it followed its newest line. */
const followedTo = new WeakMap<HTMLElement, number>();

/**
 * Whether a list that has just scrolled still follows its newest line. Only a
 * reader who goes up ends that. A picture or a link card that lands in the list
 * makes it longer without moving it, and the scroll that is reported a moment
 * later is then short of the end: taken for a reader who left, the chat opened
 * a line or two above its newest one and jumped with all that landed after.
 */
export function followsNewest(el: HTMLElement, following: boolean, near = 4): boolean {
  const top = el.scrollTop;
  const atEnd = el.scrollHeight - el.clientHeight - top <= near;
  const was = followedTo.get(el) ?? 0;
  followedTo.set(el, atEnd || !following ? top : Math.max(was, top));
  return atEnd || (following && top >= was - 1);
}

/** The boxes a child of the list draws: one that is only a wrapper (`display: contents`) has no size to watch. */
const boxesOf = (child: Element): Element[] =>
  getComputedStyle(child).display === 'contents' ? Array.from(child.children).flatMap(boxesOf) : [child];

/**
 * Keeps a chat list pinned to its newest line while the reader is following it.
 *
 * Rows keep growing after they first render: images and GIFs load, reply quotes
 * and reaction pills appear, translations swap text in, and the composer above
 * the keyboard grows when a reply is started. A one-off `scrollTop =
 * scrollHeight` on new messages misses all of that, so the last rows end up
 * cut off below the fold. This watches the list's size and content and re-pins
 * to the bottom on every change, for as long as `isFollowing()` says so.
 */
export function useStickToBottom(
  containerRef: RefObject<HTMLElement>,
  isFollowing: () => boolean,
  enabled = true,
) {
  const followRef = useRef(isFollowing);
  followRef.current = isFollowing;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !enabled) return;

    // ResizeObserver runs after layout, so it costs nothing while the shell
    // changes size. For what changes in the list itself that is too late: the
    // browser has counted a jump by then, also one that is undone before it is
    // painted. Those pin at the start of the frame as well.
    const pin = () => {
      if (containerRef.current !== el || !followRef.current()) return;
      const height = el.clientHeight;
      if (!height) return;
      const target = el.scrollHeight - height;
      if (Math.abs(el.scrollTop - target) > 1) el.scrollTop = target;
      followedTo.set(el, el.scrollTop);
    };

    const sizes = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(pin) : null;
    const watched = new WeakMap<Node, Element[]>();
    const watch = (child: Element) => {
      const boxes = boxesOf(child);
      watched.set(child, boxes);
      for (const box of boxes) sizes?.observe(box);
    };
    const forget = (child: Node) => { watched.get(child)?.forEach(box => sizes?.unobserve(box)); };
    for (const child of Array.from(el.children)) watch(child);

    let frame = 0;
    const schedule = () => {
      if (sizes) {
        // Request a fresh delivery even if only scrollHeight changed.
        sizes.unobserve(el);
        sizes.observe(el);
      }
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          pin();
        });
      }
    };

    const rows = new MutationObserver((records) => {
      for (const record of records) {
        if (!sizes || record.type !== 'childList') continue;
        if (record.target === el) {
          record.removedNodes.forEach(forget);
          record.addedNodes.forEach(node => { if (node instanceof Element) watch(node); });
        } else if (watched.has(record.target)) {
          // A wrapper that now holds another box.
          forget(record.target);
          watch(record.target as Element);
        }
      }
      schedule();
    });
    rows.observe(el, { childList: true, subtree: true, characterData: true });

    // Media that finishes loading changes height without a DOM mutation.
    const onMedia = schedule;
    el.addEventListener('load', onMedia, true);
    el.addEventListener('loadedmetadata', onMedia, true);

    schedule();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      sizes?.disconnect();
      rows.disconnect();
      el.removeEventListener('load', onMedia, true);
      el.removeEventListener('loadedmetadata', onMedia, true);
    };
  }, [containerRef, enabled]);
}
