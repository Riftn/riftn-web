import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { expect, it, vi } from 'vitest';
import { useFoldUtility } from './UtilityOverflow';

vi.mock('./PostUtilityButtons', () => ({ PostUtilityButtons: () => null }));

function Row({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const folded = useFoldUtility(ref, true);
  return <div ref={ref} data-folded={folded}><button>{count}</button><button>Save</button></div>;
}

it('measures changed counts during observer delivery and unfolds at the full width', () => {
  let deliver!: (entries: Partial<ResizeObserverEntry>[]) => void;
  const observe = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: typeof deliver) { deliver = callback; }
    observe = observe;
    unobserve() {}
  });
  const view = render(<Row count={9} />);
  try {
    const row = view.container.firstElementChild!;
    const measure = vi.fn(() => ({ width: 60 }));
    for (const child of Array.from(row.children)) {
      Object.defineProperty(child, 'offsetWidth', { value: 60 });
      Object.defineProperty(child, 'getBoundingClientRect', { value: measure });
    }
    const resize = (width: number) => act(() => deliver([{ target: row, contentRect: { width } as DOMRectReadOnly }]));
    resize(140);
    expect(measure).toHaveBeenCalledTimes(2);
    view.rerender(<Row count={10} />);
    expect(measure).toHaveBeenCalledTimes(2);
    expect(observe).toHaveBeenCalledTimes(2);
    resize(100);
    expect(row.getAttribute('data-folded')).toBe('true');
    resize(140);
    expect(row.getAttribute('data-folded')).toBe('false');
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
