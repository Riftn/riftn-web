import { useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { can3D, prefersList } from './arcade-view';
import { lightsDone, lightStreet, type EntranceGame } from './street-lights';

/** The entrance with its lights coming on, wherever they had got to. */
export function StreetLights({ places }: { places?: readonly EntranceGame[] }) {
  const box = useRef<HTMLDivElement>(null);
  // Only rebuild the opening if the pictures or titles it shows have changed.
  const fronts = useRef(places);
  fronts.current = places;
  const faces = JSON.stringify(places?.slice(0, 4).map(({ id, title, art, end }) => [id, title, art, end]));
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) return;
    const shape = window.matchMedia('(max-aspect-ratio: 17/20)');
    const paint = () => {
      host.replaceChildren();
      lightStreet(host, 'ReactNativeWebView' in window, fronts.current);
    };
    paint();
    shape.addEventListener?.('change', paint);
    return () => {
      shape.removeEventListener?.('change', paint);
      // The next screen may take over in the same breath.
      setTimeout(() => { if (!document.querySelector('[data-street-lights]')) lightsDone(); });
    };
  }, [faces]);
  return <div ref={box} data-street-lights aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[#070912]" />;
}

/** The night the street stands in, while it is on its way. The page drew the same before the app was there (src/boot/page-start.ts). */
export function ArcadeNight() {
  const { t } = useTranslation();
  return createPortal(
    <div aria-busy="true" data-arcade-night className="fixed inset-0 z-[130]">
      <StreetLights />
      {!('ReactNativeWebView' in window) && <b className="absolute start-[62px] top-[calc(6px+env(safe-area-inset-top))] text-lg font-semibold !leading-[44px] text-white md:start-[70px] md:top-[calc(14px+env(safe-area-inset-top))]"><span className="invisible hidden text-sm font-semibold md:inline">{t('nav.home')}</span>{t('arcade.title')}</b>}
    </div>,
    document.body,
  );
}

/** The Arcade while it loads: the night, or the shape of the list for whoever gets that. */
export const withArcadeNight = (List: ComponentType) => function ArcadeSkeleton() {
  const [list] = useState(() => new URLSearchParams(window.location.search).get('view') === 'list' || prefersList() || !can3D());
  return list ? <List /> : <ArcadeNight />;
};
