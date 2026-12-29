import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { rememberLiveAspect, rememberVideoAspect, streamPostAspect } from '@/hooks/use-media-aspect';
import { hasRealPicture } from '@/lib/live/whep-memory';

interface Props {
  open: boolean;
  label: string;
  streamKey?: string;
  /** The stream's shape, when it is known before the video has loaded. */
  streamAspect?: number;
  /** Feed cards: sit beside the picture or not at all, never under the rail. */
  inlineOnly?: boolean;
  children: ReactNode;
}

// Keep the room and its draft in the post. Only the space reserved for the
// room changes when metadata arrives or the desktop columns resize.
export function WatchDiscussion({ open, label, streamKey, streamAspect, inlineOnly = false, children }: Props) {
  const anchor = useRef<HTMLDivElement>(null);
  // Kept while the player swaps its source, so the room holds its shape.
  const lastLive = useRef<{ key: string; ratio: number } | null>(null);

  useLayoutEffect(() => {
    const slot = anchor.current!;
    const body = slot.closest<HTMLElement>('[data-watch-body]')!;
    const card = body.closest<HTMLElement>('[data-feed-item]') ?? body;
    // A related video further down the page keeps its room to itself. Only the
    // opened post may size the page, or scrolling to that video closes the
    // space the post's own comments sit in.
    const overlay = inlineOnly ? null : card.closest<HTMLElement>('[data-post-overlay]');
    // The related list under the card reads the same width, so it lines up
    // with the joined card instead of stopping at the middle column.
    const page = inlineOnly ? null : card.closest<HTMLElement>('[data-post-page]');
    const columns = body.closest('[data-app-columns]');
    const picture = body.querySelector<HTMLElement>('[data-video-picture]');
    const frame = picture?.closest<HTMLElement>('[data-media-full]')
      ?? body.querySelector<HTMLElement>(':scope > [data-media-full]');
    const stream = body.hasAttribute('data-live-card');
    const gap = 16;
    let rail: HTMLElement | null = null;

    const place = () => {
      const next = columns?.querySelector<HTMLElement>('[data-desktop-right-rail]') ?? null;
      if (next !== rail) {
        if (rail) sizes?.unobserve(rail);
        rail = next;
        if (rail) sizes?.observe(rail);
      }
      const video = stream ? frame?.querySelector('video') : null;
      const measured = video && hasRealPicture(video) ? video.videoWidth / video.videoHeight : 0;
      const live = streamKey?.startsWith('live:');
      if (measured && streamKey) {
        if (live) {
          lastLive.current = { key: streamKey, ratio: measured };
          rememberLiveAspect(streamKey.slice(5), measured);
        } else rememberVideoAspect(streamKey, measured);
      }
      const ratio = measured || (!streamKey ? Number(frame?.dataset.watchAspect)
        : !live ? streamPostAspect(streamKey, streamAspect)
        : (lastLive.current?.key === streamKey ? lastLive.current.ratio : streamAspect) ?? 9 / 16);
      const portrait = ratio > 0 && ratio < 1;
      const origin = body.getBoundingClientRect();
      // A tall clip on the post page is never shorter than the same clip in
      // the feed (75% of the screen), and its controls sit on the picture.
      let tall = !stream && portrait && !!picture && !!frame?.hasAttribute('data-watch-aspect');
      const screen = window.innerHeight;
      let tallHeight = tall
        ? Math.floor(Math.min(origin.width / ratio, Math.max(screen * 0.75, Math.min(screen * 0.8, Math.max(288, screen - 240)))))
        : 0;
      // In the feed the chat always fits beside it: on a tall screen the
      // picture gives up a little height instead of losing the chat.
      if (tall && inlineOnly) tallHeight = Math.min(tallHeight, Math.floor((origin.width - gap - 256) / ratio));
      const pictureHeight = tall ? tallHeight : picture?.getBoundingClientRect().height ?? 0;
      const width = Math.ceil(pictureHeight * ratio);
      const inline = !!picture && portrait && pictureHeight >= 280 && origin.width - width - gap >= 256;
      if (inlineOnly && !inline) { tall = false; tallHeight = 0; }
      // The picture sits at the left of a wider frame: cut the player to it, so
      // both sides are rounded and the transport ends where the picture does.
      const hug = !stream && portrait && !!picture && width > 0 && (inline || !!frame?.hasAttribute('data-picture-left'));
      const split = stream && portrait && !frame?.hasAttribute('data-live-fullscreen');
      // Preserve the middle column. If both halves fit, the usual right
      // panels stay visible. Otherwise the same card extends under search.
      const railWidth = rail?.getBoundingClientRect().width ?? 0;
      // Keep the player width when chat closes, but return the sidebar.
      const extend = !inlineOnly && !inline && railWidth > 0 && (!split || origin.width < 560);
      const joined = open && extend;
      const extra = extend ? Math.max(0, railWidth - 4) : 0;

      card.toggleAttribute('data-watch-joined', joined);
      card.style.setProperty('--watch-extension', extra + 'px');
      overlay?.style.setProperty('--watch-extension', extra + 'px');
      page?.style.setProperty('--watch-extension', extra + 'px');
      body.toggleAttribute('data-watch-inline', inline);
      body.toggleAttribute('data-watch-split', split);
      body.toggleAttribute('data-watch-cover', split && !measured);
      slot.toggleAttribute('data-rail-discussion', joined);
      if (split) body.style.setProperty('--watch-stream-ratio', String(ratio));
      else body.style.removeProperty('--watch-stream-ratio');
      body.toggleAttribute('data-watch-tall', tall);
      if (tall) body.style.setProperty('--watch-tall-height', tallHeight + 'px');
      else body.style.removeProperty('--watch-tall-height');
      body.toggleAttribute('data-watch-hug', hug);
      if (inline || tall || hug) body.style.setProperty('--watch-picture-width', width + 'px');
      else body.style.removeProperty('--watch-picture-width');
      const frameWidth = frame?.getBoundingClientRect().width ?? origin.width;
      if (tall) body.style.setProperty('--watch-picture-left', (inline || frame?.hasAttribute('data-picture-left') ? 0 : Math.max(0, (frameWidth - width) / 2)) + 'px');
      else body.style.removeProperty('--watch-picture-left');
      if ((tall || hug) && frame) body.style.setProperty('--watch-picture-radius', getComputedStyle(frame).borderBottomLeftRadius);
      else body.style.removeProperty('--watch-picture-radius');

      const rect = frame?.getBoundingClientRect();
      if (rect && (inline || split || joined)) {
        const left = inline ? rect.left - origin.left + width + gap
          : split ? rect.right - origin.left + gap : origin.width + gap;
        slot.style.top = rect.top - origin.top + 'px';
        slot.style.left = left + 'px';
        slot.style.width = Math.max(0, origin.width + extra - left) + 'px';
        const fill = joined && stream && !split && !frame?.hasAttribute('data-live-fullscreen')
          && body.querySelector('[data-live-details]');
        slot.style.height = (fill ? origin.bottom - rect.top : inline ? pictureHeight : rect.height) + 'px';
      } else {
        slot.removeAttribute('style');
      }
    };

    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    sizes?.observe(body);
    if (picture) sizes?.observe(picture);
    if (frame) sizes?.observe(frame);
    const changes = new MutationObserver(place);
    if (columns) changes.observe(columns, { childList: true });
    if (frame) changes.observe(frame, { attributeFilter: ['data-watch-aspect', 'data-live-fullscreen', 'data-picture-left'] });
    // A broadcast can rotate or switch to a recording without a new card.
    if (stream) {
      frame?.addEventListener('loadedmetadata', place, true);
      frame?.addEventListener('resize', place, true);
    }
    place();
    return () => {
      changes.disconnect();
      sizes?.disconnect();
      frame?.removeEventListener('loadedmetadata', place, true);
      frame?.removeEventListener('resize', place, true);
      card.removeAttribute('data-watch-joined');
      card.style.removeProperty('--watch-extension');
      overlay?.style.removeProperty('--watch-extension');
      page?.style.removeProperty('--watch-extension');
      body.removeAttribute('data-watch-inline');
      body.removeAttribute('data-watch-split');
      body.removeAttribute('data-watch-cover');
      body.removeAttribute('data-watch-tall');
      body.removeAttribute('data-watch-hug');
      body.style.removeProperty('--watch-tall-height');
      body.style.removeProperty('--watch-picture-left');
      body.style.removeProperty('--watch-picture-radius');
      body.style.removeProperty('--watch-picture-width');
      body.style.removeProperty('--watch-stream-ratio');
    };
  }, [open, streamKey, streamAspect, inlineOnly]);

  return (
    <div data-watch-anchor ref={anchor} onClick={event => event.stopPropagation()}>
      <aside data-watch-discussion data-no-navigate aria-label={label} hidden={!open}>
        {children}
      </aside>
    </div>
  );
}
