import { useLayoutEffect, useRef, type ReactNode } from 'react';

interface Props {
  open: boolean;
  label: string;
  children: ReactNode;
}

// Keep the room and its draft in the post. Only the space reserved for the
// room changes when metadata arrives or the desktop columns resize.
export function WatchDiscussion({ open, label, children }: Props) {
  const anchor = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const slot = anchor.current!;
    const body = slot.closest<HTMLElement>('[data-watch-body]')!;
    const card = body.closest<HTMLElement>('[data-feed-item]') ?? body;
    const overlay = card.closest<HTMLElement>('[data-post-overlay]');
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
      const ratio = video?.videoWidth && video.videoHeight
        ? video.videoWidth / video.videoHeight : Number(frame?.dataset.watchAspect);
      const portrait = ratio > 0 && ratio < 1;
      const origin = body.getBoundingClientRect();
      const pictureHeight = picture?.getBoundingClientRect().height ?? 0;
      const width = Math.ceil(pictureHeight * ratio);
      const inline = !!picture && portrait && pictureHeight >= 280 && origin.width - width - gap >= 256;
      const split = stream && portrait && !frame?.hasAttribute('data-live-fullscreen');
      // Preserve the middle column. If both halves fit, the usual right
      // panels stay visible. Otherwise the same card extends under search.
      const railWidth = rail?.getBoundingClientRect().width ?? 0;
      const joined = !inline && railWidth > 0 && (split ? origin.width < 560 : open);
      const extra = joined ? Math.max(0, railWidth - 4) : 0;

      card.toggleAttribute('data-watch-joined', joined);
      card.style.setProperty('--watch-extension', extra + 'px');
      overlay?.style.setProperty('--watch-extension', extra + 'px');
      body.toggleAttribute('data-watch-inline', inline);
      body.toggleAttribute('data-watch-split', split);
      slot.toggleAttribute('data-rail-discussion', joined);
      if (split) body.style.setProperty('--watch-stream-ratio', String(ratio));
      else body.style.removeProperty('--watch-stream-ratio');
      if (inline) body.style.setProperty('--watch-picture-width', width + 'px');
      else body.style.removeProperty('--watch-picture-width');

      const rect = frame?.getBoundingClientRect();
      if (rect && (inline || split || joined)) {
        const left = inline ? rect.left - origin.left + width + gap
          : split ? (origin.width + extra + gap) / 2 : origin.width + gap;
        slot.style.top = rect.top - origin.top + 'px';
        slot.style.left = left + 'px';
        slot.style.width = Math.max(0, origin.width + extra - left) + 'px';
        slot.style.height = (inline ? pictureHeight : rect.height) + 'px';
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
    if (frame) changes.observe(frame, { attributeFilter: ['data-watch-aspect', 'data-live-fullscreen'] });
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
      body.removeAttribute('data-watch-inline');
      body.removeAttribute('data-watch-split');
      body.style.removeProperty('--watch-picture-width');
      body.style.removeProperty('--watch-stream-ratio');
    };
  }, [open]);

  return (
    <div data-watch-anchor ref={anchor} onClick={event => event.stopPropagation()}>
      <aside data-watch-discussion data-no-navigate aria-label={label} hidden={!open}>
        {children}
      </aside>
    </div>
  );
}
