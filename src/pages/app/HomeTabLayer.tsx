import type { ReactNode } from 'react';
import { useTabIndicator } from '@/hooks/use-tab-indicator';
import { useDragTabIndicator } from '@/hooks/use-drag-tab-indicator';

type DragOptions = Parameters<typeof useDragTabIndicator<string>>[0];
type HomeDrag = Omit<DragOptions, 'tabRect' | 'tabLayerRef' | 'indicatorFixedHeightPx' | 'shrinkWidthByPercent'>;
type Layer = ReturnType<typeof useTabIndicator<string>>;
type Drag = ReturnType<typeof useDragTabIndicator<string>>;

// Keep ResizeObserver and drag updates inside the tab row. The welcome panel,
// feed and scroll effects only need to render when the selection changes.
export function HomeTabLayer({ collapsed, drag, children }: {
  collapsed: boolean;
  drag: HomeDrag;
  children: (geometry: Layer, handlers: Drag) => ReactNode;
}) {
  const layer = useTabIndicator(drag.activeTab, collapsed, drag.isDraggingRef, 5);
  const handlers = useDragTabIndicator({
    ...drag,
    tabRect: layer.rect,
    tabLayerRef: layer.layerRef,
    indicatorFixedHeightPx: 35,
    shrinkWidthByPercent: 5,
  });
  return <div ref={layer.layerRef} className="relative overflow-visible">{children(layer, handlers)}</div>;
}
