import { useLayoutEffect, useState, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { can3D, prefersList } from './arcade-view';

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

/** The night the street stands in, while it is on its way. */
export function ArcadeNight() {
  const edges = useEdges();
  return createPortal(<div aria-busy="true" data-arcade-night className="fixed inset-0 z-40" style={{ ...edges, background: '#070912' }} />, document.body);
}

/** The Arcade while it loads: the night, or the shape of the list for whoever gets that. */
export const withArcadeNight = (List: ComponentType) => function ArcadeSkeleton() {
  const [list] = useState(() => new URLSearchParams(window.location.search).get('view') === 'list' || prefersList() || !can3D());
  return list ? <List /> : <ArcadeNight />;
};
