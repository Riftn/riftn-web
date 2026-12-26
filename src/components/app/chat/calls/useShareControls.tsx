import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// Only a mounted remote screen owns this toggle. Pinning a camera in TownHall
// removes the target even though the remote share is still being received.
export function useShareControls(scope: string | null) {
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);
  const restore = useCallback(() => setHiddenFor(null), []);
  const hidden = !!scope && hiddenFor === scope;
  const target = scope ? (
    <ShareTarget key={scope} hidden={hidden} restore={restore}
      toggle={() => setHiddenFor(value => value === scope ? null : scope)} />
  ) : null;
  return { hidden, target };
}

function ShareTarget({ hidden, restore, toggle }: {
  hidden: boolean;
  restore: () => void;
  toggle: () => void;
}) {
  const { t } = useTranslation();
  useLayoutEffect(() => restore, [restore]);
  const label = hidden ? t('liveAudience.showControls', 'Show controls') : t('liveAudience.hideCallControls', 'Hide call controls');
  const start = useRef<{ x: number; y: number; time: number } | null>(null);
  return (
    <button type="button" aria-label={label}
      className="absolute inset-0 h-full w-full border-0 bg-transparent focus-visible:outline focus-visible:-outline-offset-4 focus-visible:outline-white"
      onPointerDown={e => {
        start.current = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, time: e.timeStamp } : null;
      }}
      onPointerMove={e => {
        const p = start.current;
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) start.current = null;
      }}
      onPointerCancel={() => { start.current = null; }}
      onClick={e => {
        const p = start.current;
        start.current = null;
        // Keyboard and assistive clicks have no pointer sequence.
        if (e.detail === 0 || (p && e.timeStamp - p.time < 500 && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 10)) toggle();
      }}
    />
  );
}
