import { useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { can3D, prefersList } from './arcade-view';
import { lightsDone, lightStreet } from './street-lights';

/** Only the dark entrance is drawn before the live street is ready. */
export function StreetLights() {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) return;
    const shape = window.matchMedia('(max-aspect-ratio: 17/20)');
    const paint = () => {
      host.replaceChildren();
      lightStreet(host, 'ReactNativeWebView' in window);
    };
    paint();
    shape.addEventListener?.('change', paint);
    return () => {
      shape.removeEventListener?.('change', paint);
      // The next screen may take over in the same breath.
      setTimeout(() => { if (!document.querySelector('[data-street-lights]')) lightsDone(); });
    };
  }, []);
  return <div ref={box} data-street-lights aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[#070912]" />;
}

/** The night the street stands in, while it is on its way. The page drew the same before the app was there (src/boot/page-start.ts). */
export function ArcadeNight() {
  return createPortal(
    <div aria-busy="true" data-arcade-night className="fixed inset-0 z-[130]">
      <StreetLights />
    </div>,
    document.body,
  );
}

/** The Arcade while it loads: the night, or the shape of the list for whoever gets that. */
export const withArcadeNight = (List: ComponentType) => function ArcadeSkeleton() {
  const [list] = useState(() => new URLSearchParams(window.location.search).get('view') === 'list' || prefersList() || !can3D());
  return list ? <List /> : <ArcadeNight />;
};
