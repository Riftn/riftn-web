import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// Observe rows once per scrolling matrix. Retain the actual row header and
// button, so keyboard traversal, search and category jump offsets stay intact.
function createObserver(root: Element) {
  const handlers = new Map<Element, (visible: boolean) => void>();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) handlers.get(entry.target)?.(entry.isIntersecting);
  }, { root, rootMargin: '480px 0px' });
  return { handlers, observer };
}

const matrices = new WeakMap<Element, ReturnType<typeof createObserver>>();

export function ComparisonCells({ defer, columns, summary, children }: {
  defer: boolean;
  columns: number;
  summary: () => string;
  children: () => ReactNode;
}) {
  const marker = useRef<HTMLTableCellElement>(null);
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const enabled = defer && typeof IntersectionObserver !== 'undefined';
  useLayoutEffect(() => {
    if (!enabled) {
      setVisible(false);
      setFocused(false);
      return;
    }
    const row = marker.current?.parentElement;
    const root = row?.closest('[data-compare-matrix]');
    if (!row || !root) return;
    const group = matrices.get(root) ?? createObserver(root);
    matrices.set(root, group);
    group.handlers.set(row, setVisible);
    group.observer.observe(row);
    const focus = () => setFocused(true);
    const blur = () => setFocused(false);
    row.addEventListener('focusin', focus);
    row.addEventListener('focusout', blur);
    return () => {
      row.removeEventListener('focusin', focus);
      row.removeEventListener('focusout', blur);
      group.observer.unobserve(row);
      group.handlers.delete(row);
      if (!group.handlers.size) {
        group.observer.disconnect();
        matrices.delete(root);
      }
    };
  }, [enabled]);
  if (!enabled || visible || focused) return <>{children()}</>;
  return <td ref={marker} colSpan={columns} className="h-9 p-0" aria-label={summary()} />;
}
