import { useLayoutEffect, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { NIGHT, STILL_STYLE, can3D, prefersList, streetStill } from './arcade-view';

/** Where the street starts: right of the side menu and under a bar across the top, over everything else. */
export function useEdges() {
  const [left, setLeft] = useState(0), [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const rail = document.querySelector('[data-desktop-left-rail]'), bar = document.querySelector('[data-immersive-header]');
    const measure = () => {
      setLeft(Math.max(0, Math.round(rail?.getBoundingClientRect().right ?? 0)));
      setTop(Math.max(0, Math.round(bar?.getBoundingClientRect().bottom ?? 0)));
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const one of [rail, bar]) if (one) watch.observe(one);
    window.addEventListener('resize', measure);
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  return { left, top };
}

export function StreetStill({ src }: { src: string | undefined }) {
  return src ? <img ref={(image) => { if (image) image.style.cssText = STILL_STYLE; }} src={src} alt="" /> : null;
}

/** The night the street stands in, while it is on its way. The page drew the same before the app was there (src/boot/page-start.ts). */
export function ArcadeNight() {
  const { t } = useTranslation();
  const edges = useEdges();
  const [still] = useState(streetStill);
  return createPortal(
    <div aria-busy="true" data-arcade-night className="fixed inset-0 z-40" style={{ ...edges, background: NIGHT }}>
      <StreetStill src={still} />
      <b className="absolute start-4 top-[calc(6px+env(safe-area-inset-top))] text-lg font-semibold !leading-[44px] text-white md:start-9 md:top-[calc(14px+env(safe-area-inset-top))]">{t('arcade.title')}</b>
    </div>,
    document.body,
  );
}

/** The Arcade while it loads: the night, or the shape of the list for whoever gets that. */
export const withArcadeNight = (List: ComponentType) => function ArcadeSkeleton() {
  const [list] = useState(() => new URLSearchParams(window.location.search).get('view') === 'list' || prefersList() || !can3D());
  return list ? <List /> : <ArcadeNight />;
};
