import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/contexts/ThemeContext', () => ({ useAppTheme: () => ({ theme: 'system' }) }));

import { ChartDesk } from '@/components/app/music/ChartDesk';

const rows = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, title: `Talk ${i}` }));
const chart = (full?: boolean) => (
  <ChartDesk compact full={full} header={<h3>Talks</h3>} sorts={[{ value: 'all', label: 'All' }]} sort="all" onSort={() => {}}
    sortLabel="Talks" rows={rows} isLoading={false} empty={{ icon: 'audio', title: 'None' }} renderSelected={id => <p>Playing {id}</p>} />
);

describe('a chart with the page to itself', () => {
  beforeAll(() => { Element.prototype.scrollTo ??= () => {}; });
  afterEach(() => vi.restoreAllMocks());

  it('is marked, so its list runs on with the page', () => {
    const { container, rerender } = render(chart());
    expect(container.querySelector('[data-chart-full]')).toBeNull();
    rerender(chart(true));
    expect(container.querySelector('[data-listening-desk][data-chart-full]')).not.toBeNull();
  });

  it('leaves its name to the tab and still searches', () => {
    const { container, rerender } = render(chart());
    expect(screen.getByText('Talks')).toBeTruthy();
    rerender(chart(true));
    expect(screen.queryByText('Talks')).toBeNull();
    fireEvent.click(container.querySelector('button[aria-expanded="false"]')!);
    fireEvent.change(container.querySelector('[data-chart-search] input')!, { target: { value: 'Talk 39' } });
    expect(screen.getByText('Talk 39')).toBeTruthy();
    expect(screen.queryByText('Talk 2')).toBeNull();
  });

  it('comes back up to the player when a row far down is tapped on a phone', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { container } = render(chart(true));
    const desk = container.querySelector<HTMLElement>('[data-listening-desk]')!;
    desk.scrollIntoView = vi.fn();
    vi.spyOn(desk, 'getBoundingClientRect').mockReturnValue({ top: -900 } as DOMRect);
    fireEvent.click(screen.getByText('Talk 30'));
    expect(desk.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Playing r30')).toBeTruthy();
  });

  it('stays put when the player is in sight', () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { container } = render(chart(true));
    const desk = container.querySelector<HTMLElement>('[data-listening-desk]')!;
    desk.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByText('Talk 2'));
    expect(desk.scrollIntoView).not.toHaveBeenCalled();
  });
});
