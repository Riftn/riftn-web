import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import CheckCheck from 'lucide-react/dist/esm/icons/check-check';
import { SettingDrawerSelect } from '@/components/app/settings/SettingDrawerSelect';
import { SettingsRow } from '@/components/app/settings/SettingsRow';

/** Where the extra "mark all read" button sits. Kept on this device: it is about the hand that holds it. */
type Place = 'off' | 'left' | 'right' | 'move';
const PLACE_KEY = 'riftn.readButton';
const SPOT_KEY = 'riftn.readButtonSpot';
const PLACES: Place[] = ['off', 'left', 'right', 'move'];
const SIZE = 52;
const EDGE = 16;

const listeners = new Set<() => void>();
const readPlace = (): Place => {
  try {
    const saved = localStorage.getItem(PLACE_KEY) as Place | null;
    return saved && PLACES.includes(saved) ? saved : 'off';
  } catch { return 'off'; }
};
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const usePlace = () => useSyncExternalStore(subscribe, readPlace, () => 'off' as Place);

/** The spot as a share of the free room, so it survives a turned phone or a resized window. */
type Spot = { x: number; y: number };
const readSpot = (): Spot => {
  try {
    const saved = JSON.parse(localStorage.getItem(SPOT_KEY) || 'null');
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return { x: saved.x, y: saved.y };
  } catch { /* Start from the usual place. */ }
  return { x: 1, y: 0.7 };
};
const share = (value: number) => Math.min(1, Math.max(0, value));

export function ThumbReadSetting({ anchor }: { anchor?: string }) {
  const { t } = useTranslation();
  const place = usePlace();
  const labels: Record<Place, string> = {
    off: t('autoTranslate.off'), left: t('notifications.readButtonLeft'), right: t('notifications.readButtonRight'), move: t('notifications.readButtonMove'),
  };
  return (
    <SettingsRow
      icon={<CheckCheck />}
      anchor={anchor}
      title={t('notifications.readButton')}
      action={(
        <SettingDrawerSelect
          value={place}
          title={t('notifications.readButton')}
          options={PLACES.map((value) => ({ value, label: labels[value] }))}
          onValueChange={(value) => {
            try { localStorage.setItem(PLACE_KEY, value); } catch { /* Private window: nothing to keep it in. */ }
            listeners.forEach((listener) => listener());
          }}
        />
      )}
    />
  );
}

export function ThumbReadButton({ show, onPress }: { show: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const place = usePlace();
  const [spot, setSpot] = useState(readSpot);
  const drag = useRef<{ id: number; dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const movable = place === 'move';

  useEffect(() => { if (movable) setSpot(readSpot()); }, [movable]);

  if (!show || place === 'off') return null;

  // The box the button is fixed in: the window, or the drawer it opened in.
  const room = () => {
    const box = button.current!.parentElement!.getBoundingClientRect();
    return { left: box.left, top: box.top, width: Math.max(1, box.width - SIZE), height: Math.max(1, box.height - SIZE) };
  };
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    skipClick.current = false;
    if (!movable) return;
    const at = event.currentTarget.getBoundingClientRect();
    drag.current = { id: event.pointerId, dx: event.clientX - at.left, dy: event.clientY - at.top, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    if (!held.moved && Math.hypot(event.clientX - held.x, event.clientY - held.y) < 6) return;
    held.moved = true;
    const box = room();
    setSpot({ x: share((event.clientX - held.dx - box.left) / box.width), y: share((event.clientY - held.dy - box.top) / box.height) });
  };
  const up = () => {
    if (drag.current?.moved) {
      skipClick.current = true;
      try { localStorage.setItem(SPOT_KEY, JSON.stringify(spot)); } catch { /* Stays for this visit. */ }
    }
    drag.current = null;
  };
  const seat = movable
    ? { left: `calc((100% - ${SIZE}px) * ${spot.x})`, top: `calc((100% - ${SIZE}px) * ${spot.y})` }
    : { [place]: 0, bottom: '22%' };

  return (
    <div data-no-swipe className="pointer-events-none fixed z-40"
      style={{ left: EDGE, right: EDGE, top: 'calc(env(safe-area-inset-top, 0px) + 64px)', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}>
      <button
        ref={button}
        type="button"
        data-thumb-read={place}
        aria-label={t('notifications.markAllRead')}
        title={t('notifications.markAllRead')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => { if (!skipClick.current) onPress(); }}
        style={{ ...seat, width: SIZE, height: SIZE, touchAction: movable ? 'none' : undefined }}
        className="pointer-events-auto absolute flex items-center justify-center rounded-full"
      >
        <CheckCheck aria-hidden className="h-6 w-6" />
      </button>
    </div>
  );
}
