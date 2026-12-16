import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  open: boolean;
  label: string;
  children: ReactNode;
}

// One portal for the lifetime of the post. Moving its host keeps the draft,
// selected tab and message list alive even when the clip changes shape.
export function WatchDiscussion({ open, label, children }: Props) {
  const anchor = useRef<HTMLDivElement>(null);
  const [host] = useState(() => document.createElement('aside'));

  useLayoutEffect(() => {
    host.hidden = !open;
    host.setAttribute('aria-label', label);
  }, [host, open, label]);

  useLayoutEffect(() => {
    const slot = anchor.current!;
    const body = slot.closest<HTMLElement>('[data-watch-body]')!;
    const columns = body.closest('[data-app-columns]');
    const picture = body.querySelector<HTMLElement>('[data-video-picture]');
    const frame = picture?.closest<HTMLElement>('[data-media-full]')
      ?? body.querySelector<HTMLElement>(':scope > [data-media-full]');
    const card = body.closest<HTMLElement>('[data-feed-item]') ?? body;
    host.dataset.watchDiscussion = '';
    host.dataset.noNavigate = '';

    const place = () => {
      // The transport runs the full width below the picture. Only the unused
      // part of the picture row is available for replies.
      const rect = frame?.getBoundingClientRect();
      const height = picture?.getBoundingClientRect().height ?? 0;
      const ratio = Number(frame?.dataset.watchAspect);
      const width = Math.ceil(height * ratio);
      const gap = 16;
      const inline = !!rect && ratio > 0 && ratio < 1 && height >= 280 && rect.width - width - gap >= 256;
      body.toggleAttribute('data-watch-inline', inline);
      if (inline) {
        const origin = body.getBoundingClientRect();
        body.style.setProperty('--watch-picture-width', width + 'px');
        slot.style.top = rect.top - origin.top + 'px';
        slot.style.left = rect.left - origin.left + width + gap + 'px';
        slot.style.width = rect.width - width - gap + 'px';
        slot.style.height = height + 'px';
      } else {
        body.style.removeProperty('--watch-picture-width');
        slot.removeAttribute('style');
      }
      const target = inline ? slot : columns?.querySelector('[data-rail-discussion]') ?? slot;
      if (host.parentNode !== target) target.appendChild(host);

      // The card and rail start below the same navigation row. Measure the
      // creator inset within the card so scrolling never moves the sticky chat.
      if (target !== slot && rect && rect.height > 0) {
        const offset = Math.max(0, rect.top - card.getBoundingClientRect().top);
        host.style.setProperty('--watch-rail-offset', offset + 'px');
        host.style.setProperty('--watch-player-height', rect.height + 'px');
      } else {
        host.style.removeProperty('--watch-rail-offset');
        host.style.removeProperty('--watch-player-height');
      }
    };

    place();
    // The lazy right sidebar can arrive after the post. Only observe direct
    // column changes and the clip dimensions, never messages or playback.
    const changes = new MutationObserver(place);
    if (columns) changes.observe(columns, { childList: true });
    if (frame) changes.observe(frame, { attributeFilter: ['data-watch-aspect'] });
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (frame) {
      sizes?.observe(card);
      sizes?.observe(frame);
      if (picture) sizes?.observe(picture);
    }
    return () => {
      changes.disconnect();
      sizes?.disconnect();
      host.remove();
      body.removeAttribute('data-watch-inline');
      body.style.removeProperty('--watch-picture-width');
    };
  }, [host]);

  return (
    <div data-watch-anchor ref={anchor} onClick={event => event.stopPropagation()}>
      {createPortal(children, host)}
    </div>
  );
}
