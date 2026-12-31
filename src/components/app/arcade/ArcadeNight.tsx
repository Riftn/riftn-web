import { useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { can3D, prefersList } from './arcade-view';
import { lightsDone, lightStreet } from './street-lights';

let worded = false;
/** Only the night is drawn before the live street is ready. */
export function StreetLights() {
  const { t } = useTranslation();
  // The next screen carries on with the same word: it fades in once.
  const [again] = useState(worded);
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
    worded = true;
    shape.addEventListener?.('change', paint);
    return () => {
      shape.removeEventListener?.('change', paint);
      // The next screen may take over in the same breath.
      setTimeout(() => { if (!document.querySelector('[data-street-lights]')) { lightsDone(); worded = false; } });
    };
  }, []);
  return (
    <div data-street-lights className="absolute inset-0 overflow-hidden bg-[#070912]">
      <div ref={box} aria-hidden="true" className="absolute inset-0" />
      <p role="status" className={`pointer-events-none absolute inset-x-0 top-[calc(44%+16px)] text-center text-base font-semibold text-white ${again ? '' : 'animate-in fade-in duration-300'}`}>{t('common.loading', 'Loading…')}</p>
    </div>
  );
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
