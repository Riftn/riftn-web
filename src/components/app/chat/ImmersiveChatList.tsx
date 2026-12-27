import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

const minimum = 280;

export function ImmersiveChatList({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; width: number; direction: number } | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  const [maximum, setMaximum] = useState(600);
  const [measured, setMeasured] = useState(320);

  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const node = list.current!;
    const inbox = node.parentElement!;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === inbox) {
          // Keep the thread usable when the guide opens or the window shrinks.
          const room = entry.contentRect.width;
          if (room > 0) setMaximum(Math.max(minimum, Math.floor(Math.min(room * 0.6, room - 320))));
        } else if (node.offsetWidth) setMeasured(node.offsetWidth);
      }
    });
    observer.observe(inbox);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const resize = (next: number) => setWidth(Math.max(minimum, Math.min(maximum, Math.round(next))));
  const direction = () => getComputedStyle(list.current!).direction === 'rtl' ? -1 : 1;
  const style = width === null ? undefined : { '--chat-list-width': `${Math.min(width, maximum)}px` } as CSSProperties;

  return <>
    <div data-fsc-list ref={list} style={style}>{children}</div>
    <div
      data-im-chat-divider
      role="separator"
      tabIndex={0}
      aria-label={t('fullscreenChat.resizeList', 'Resize conversation list')}
      aria-orientation="vertical"
      aria-valuemin={minimum}
      aria-valuemax={Math.max(measured, maximum)}
      aria-valuenow={measured}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width: list.current!.offsetWidth, direction: direction() };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (start?.id === event.pointerId) resize(start.width + (event.clientX - start.x) * start.direction);
      }}
      onLostPointerCapture={event => {
        if (drag.current?.id === event.pointerId) drag.current = null;
      }}
      onDoubleClick={() => setWidth(null)}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          resize(list.current!.offsetWidth + direction() * (event.key === 'ArrowLeft' ? -8 : 8));
        } else if (event.key === 'Home') resize(minimum);
        else if (event.key === 'End') resize(maximum);
        else if (event.key === 'Enter') setWidth(null);
        else return;
        event.preventDefault();
        event.stopPropagation();
      }}
    />
  </>;
}
