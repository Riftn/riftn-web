import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ComparisonCells } from '@/components/app/ComparisonCells';
import { PageIsland, PageTabs } from '@/components/app/page-kit/PageKit';
import { isReel, useImmersiveViewer, useImmersiveViewerOpen } from '@/lib/immersive-viewer';
import { FEATURES, PLATFORMS } from '@/data/platform-comparison';

vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'immersive' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/use-viewport-query', () => ({ useIsTabletOrMobile: () => true }));
vi.mock('@/hooks/use-tab-indicator', () => ({}));
vi.mock('@/hooks/use-feed-swallow-clip', () => ({}));
vi.mock('@/components/app/war/WarHudIcon', () => ({}));
vi.mock('@/components/app/page-kit/TabBeam', () => ({}));
vi.mock('@/components/app/page-kit/GlowTabs', () => ({}));
vi.mock('@/components/app/feeds/GlassIndicator', () => ({}));
vi.mock('@/components/app/feeds/FeedSwallowMotion', () => ({}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function CachedToolbar() {
  const open = useImmersiveViewerOpen();
  return open ? null : <nav>Home</nav>;
}
function Viewer({ aspect }: { aspect?: number }) {
  useImmersiveViewer(true);
  return isReel('immersive', true, aspect) ? <aside>Rail</aside> : null;
}

it('keeps the rail through missing metadata, wide slides and overlapping exits', () => {
  const view = render(<><CachedToolbar /><Viewer key="first" /></>);
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(screen.getByText('Rail')).toBeTruthy();
  view.rerender(<><CachedToolbar /><Viewer key="first" aspect={1.8} /><Viewer key="next" /></>);
  expect(screen.getAllByText('Rail')).toHaveLength(2);
  view.rerender(<><CachedToolbar /><Viewer key="next" aspect={0.56} /></>);
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(screen.getByText('Rail')).toBeTruthy();
  view.rerender(<CachedToolbar />);
  expect(screen.getByRole('navigation')).toBeTruthy();
  expect(isReel('immersive', false, 1.8)).toBe(false);
  expect(isReel('immersive', false)).toBe(true);
  expect(isReel('scroller', true)).toBe(false);
});

it('renders a flat phone toolbar with focusable chips and reveals an external selection', async () => {
  const select = vi.fn();
  const tabs = Array.from({ length: 15 }, (_, i) => ({ id: String(i), label: 'Filter ' + i }));
  const page = (value: string) => <MemoryRouter><PageIsland title="Build" back={false}
    tabs={<PageTabs value={value} onChange={select} tabs={tabs} />} /></MemoryRouter>;
  const view = render(page('0'));
  const row = view.container.querySelector<HTMLElement>('[data-im-heading] [data-im-tabs]')!;
  expect(row.querySelectorAll('button')).toHaveLength(15);
  expect(view.container.querySelector('[data-page-bento],[data-kit-pill-outer]')).toBeNull();
  Object.defineProperty(row, 'clientWidth', { value: 366 });
  row.scrollBy = vi.fn();
  row.getBoundingClientRect = () => ({ left: 12, right: 378, width: 366 } as DOMRect);
  const last = screen.getByText('Filter 14');
  last.getBoundingClientRect = () => ({ left: 421, right: 501, width: 80 } as DOMRect);
  fireEvent.keyDown(screen.getByText('Filter 0'), { key: 'End' });
  expect(document.activeElement).toBe(last);
  fireEvent.click(last);
  expect(select).toHaveBeenCalledWith('14');
  view.rerender(page('14'));
  await act(async () => {});
  expect(row.scrollBy).toHaveBeenCalledWith({ left: 127, behavior: 'instant' });
});

it('mounts comparison cells near the viewport and on keyboard focus, using one observer', () => {
  let notify: (entries: { target: Element; isIntersecting: boolean }[]) => void;
  const disconnect = vi.fn();
  const create = vi.fn();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof notify) { notify = callback; create(); }
    observe() {}
    unobserve() {}
    disconnect = disconnect;
  });
  const count = PLATFORMS.length + 1;
  const view = render(<div data-compare-matrix><table><tbody>{FEATURES.map(feature =>
    <tr key={feature.id}><th><button>{feature.name}</button></th>
      <ComparisonCells defer columns={count} summary={() => feature.name}>
        {() => Array.from({ length: count }, (_, i) => <td key={i}>Cell</td>)}
      </ComparisonCells>
    </tr>)}</tbody></table></div>);
  const rows = view.container.querySelectorAll('tr');
  expect(rows.length).toBe(FEATURES.length);
  expect(create).toHaveBeenCalledTimes(1);
  expect(view.container.querySelectorAll('td')).toHaveLength(FEATURES.length);
  act(() => notify([{ target: rows[0], isIntersecting: true }]));
  expect(rows[0].querySelectorAll('td')).toHaveLength(count);
  act(() => notify([{ target: rows[0], isIntersecting: false }]));
  expect(rows[0].querySelectorAll('td')).toHaveLength(1);
  fireEvent.focus(rows[1].querySelector('button')!);
  expect(rows[1].querySelectorAll('td')).toHaveLength(count);
  view.unmount();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
