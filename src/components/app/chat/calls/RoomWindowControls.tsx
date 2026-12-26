import React from 'react';
import { useTranslation } from 'react-i18next';
import Fullscreen from '@/components/ui/cut-icons/fullscreen';
import ExitFullscreen from '@/components/ui/cut-icons/exit-fullscreen';
import { dragRoomSize, readRoomSize, saveRoomSize, type RoomSize } from '@/lib/room-window';

const CORNERS = [['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const;
const KEY_STEP = 20;

/**
 * Video rooms on computers: a full screen button, and corners you can drag to
 * make the window any size. Phones and upright tablets already fill the
 * screen, so the stylesheet hides both there.
 */
export function RoomWindowControls() {
  const { t } = useTranslation();
  const ref = React.useRef<HTMLButtonElement | null>(null);
  const [full, setFull] = React.useState(false);
  const stage = () => ref.current?.closest<HTMLElement>('.call-stage') ?? null;

  const apply = React.useCallback((size: RoomSize | null) => {
    const node = stage();
    if (!node) return;
    if (size) {
      node.style.setProperty('--room-own-w', `${size.width}px`);
      node.style.setProperty('--room-own-h', `${size.height}px`);
      node.dataset.roomSized = 'true';
    } else {
      node.style.removeProperty('--room-own-w');
      node.style.removeProperty('--room-own-h');
      delete node.dataset.roomSized;
    }
  }, []);

  React.useLayoutEffect(() => {
    const node = stage();
    apply(readRoomSize());
    return () => {
      node?.style.removeProperty('--room-own-w');
      node?.style.removeProperty('--room-own-h');
      if (node) { delete node.dataset.roomSized; delete node.dataset.roomFull; }
    };
  }, [apply]);

  React.useLayoutEffect(() => {
    const node = stage();
    if (!node) return;
    if (full) node.dataset.roomFull = 'true';
    else delete node.dataset.roomFull;
  }, [full]);

  // Esc and the browser's own exit close it too, and leaving the room gives the screen back.
  const entered = React.useRef(false);
  React.useEffect(() => {
    const onChange = () => {
      if (document.fullscreenElement) return;
      entered.current = false;
      setFull(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      if (entered.current && document.fullscreenElement) void document.exitFullscreen().catch(() => { /* already out */ });
    };
  }, []);

  const toggleFull = () => {
    if (full) {
      setFull(false);
      if (entered.current && document.fullscreenElement) void document.exitFullscreen().catch(() => { /* already out */ });
      return;
    }
    setFull(true);
    // The whole page goes full screen, not just the call, so its menus still open on top. Without browser support the room still fills the tab.
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().then(() => { entered.current = true; }).catch(() => { /* fills the tab */ });
    }
  };

  const measure = (): { size: RoomSize; max: RoomSize } | null => {
    const node = stage();
    const win = node?.querySelector<HTMLElement>('.call-stage__win');
    if (!node || !win) return null;
    const beside = node.dataset.aside === 'true' ? 392 : 0;
    return {
      size: { width: win.offsetWidth, height: win.offsetHeight },
      max: { width: window.innerWidth * 0.98 - beside, height: window.innerHeight * 0.98 },
    };
  };

  const startDrag = (x: 1 | -1, y: 1 | -1) => (event: React.PointerEvent<HTMLButtonElement>) => {
    const from = measure();
    const node = stage();
    if (!from || !node || event.button !== 0) return;
    const grip = event.currentTarget;
    const { clientX, clientY, pointerId } = event;
    let next: RoomSize | null = null;
    grip.setPointerCapture(pointerId);
    node.dataset.roomDragging = 'true';
    const move = (e: PointerEvent) => {
      next = dragRoomSize(from.size, e.clientX - clientX, e.clientY - clientY, x, y, from.max);
      apply(next);
    };
    const stop = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', stop);
      grip.removeEventListener('pointercancel', stop);
      delete node.dataset.roomDragging;
      if (next) saveRoomSize(next);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', stop);
    grip.addEventListener('pointercancel', stop);
  };

  const onKey = (event: React.KeyboardEvent) => {
    const dx = event.key === 'ArrowRight' ? KEY_STEP : event.key === 'ArrowLeft' ? -KEY_STEP : 0;
    const dy = event.key === 'ArrowDown' ? KEY_STEP : event.key === 'ArrowUp' ? -KEY_STEP : 0;
    const from = dx || dy ? measure() : null;
    if (!from) return;
    event.preventDefault();
    const next = dragRoomSize(from.size, dx / 2, dy / 2, 1, 1, from.max);
    apply(next);
    saveRoomSize(next);
  };

  const reset = () => { apply(null); saveRoomSize(null); };
  const fullLabel = full ? t('calls.roomExitFullScreen', 'Exit full screen') : t('calls.roomFullScreen', 'Full screen');
  const resizeLabel = t('calls.roomResize', 'Drag to resize. Double-click for the usual size');

  return (
    <>
      <button ref={ref} type="button" className="call-stage__layout call-stage__full" onClick={toggleFull} aria-pressed={full} aria-label={fullLabel} title={fullLabel}>
        {full ? <ExitFullscreen className="h-[18px] w-[18px]" /> : <Fullscreen className="h-[18px] w-[18px]" />}
      </button>
      {CORNERS.map(([corner, x, y]) => (
        <button
          key={corner}
          type="button"
          className="call-stage__grip"
          data-corner={corner}
          onPointerDown={startDrag(x, y)}
          onDoubleClick={reset}
          onKeyDown={corner === 'se' ? onKey : undefined}
          tabIndex={corner === 'se' ? 0 : -1}
          aria-hidden={corner === 'se' ? undefined : true}
          aria-label={corner === 'se' ? resizeLabel : undefined}
          title={resizeLabel}
        />
      ))}
    </>
  );
}
