/**
 * A gift in a creator's overlay plays over the whole picture.
 *
 * The bug this guards: the overlay played every gift inside the alert's box,
 * so a creator who kept that box in a corner turned a paid 25,000 gift into a
 * thumbnail in the bottom right of their video.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { tierFromAmount } from '@/lib/live/gift-tiers';

vi.mock('@/lib/live/gift-engine', () => ({ useGiftEngine: () => true, loadGiftEngine: () => Promise.resolve(null), giftEngine: () => null }));
const shows: Array<Record<string, unknown>> = [];
vi.mock('@/components/app/live/GiftShow', () => ({
  GiftShow: (props: Record<string, unknown>) => { shows.push(props); return <i data-show={props.boxed ? 'box' : 'whole'} />; },
}));

import { createOverlayEventBus, OverlayEventContext } from '@/components/app/live/overlay/overlay-events';
import { OverlayWidgetView } from '@/components/app/live/overlay/overlay-widgets';

afterEach(() => { cleanup(); shows.length = 0; });

const stats = { totalTips: 0, followers: 0 };
const corner = { x: 0.75, y: 0.5, w: 0.25, h: 0.5 };
const tip = (amount: number) => ({ type: 'tip' as const, amount, selectedTier: tierFromAmount(amount).name, user: { address: '0xaa', displayName: 'Ann' } });

function mount(rect?: typeof corner, settings: Record<string, unknown> = {}, inVideo = false) {
  const bus = createOverlayEventBus();
  const view = render(
    <OverlayEventContext.Provider value={bus}>
      <OverlayWidgetView kind="tip_alert" settings={settings} streamId="s" stats={stats} initialViewers={0} rect={rect} inVideo={inVideo} />
    </OverlayEventContext.Provider>,
  );
  return { bus, ...view };
}

describe('gift alert in a creator overlay', () => {
  it('stretches a stage over the whole picture from a box in the corner', () => {
    const { container } = mount(corner);
    const stage = container.querySelector<HTMLElement>('[data-ow-gift-stage]');
    expect(stage).not.toBeNull();
    expect(stage!.style.left).toBe('-300%');
    expect(stage!.style.top).toBe('-100%');
    expect(stage!.style.width).toBe('400%');
    expect(stage!.style.height).toBe('200%');
  });

  it('plays a gift on that stage and keeps the small flying ones in the box', () => {
    const { bus } = mount(corner);
    act(() => { bus.publish(tip(25000)); bus.publish(tip(100)); });
    const last = (where: 'box' | 'whole') => [...shows].reverse().find((p) => !!p.boxed === (where === 'box'))!;
    expect((last('whole').items as Array<{ amount: number }>).map((i) => i.amount)).toEqual([25000]);
    expect(last('whole').named).toBe(true);
    expect((last('box').items as Array<{ amount: number }>).map((i) => i.amount)).toEqual([100]);
  });

  it('keeps to its box where the picture around it is not known', () => {
    const { container, bus } = mount(undefined);
    act(() => { bus.publish(tip(25000)); });
    expect(container.querySelector('[data-ow-gift-stage]')).toBeNull();
    expect(container.querySelectorAll('[data-show="whole"]').length).toBe(0);
    expect(container.querySelectorAll('[data-show="box"]').length).toBe(1);
  });

  // The bug: viewers' players play the gift, then the video caught up and played it again.
  it('plays no real gift in the video, and still shows a test alert there', () => {
    const { bus } = mount(corner, {}, true);
    const amounts = () => shows.flatMap((p) => (p.items as Array<{ amount: number }>).map((i) => i.amount));
    act(() => { bus.publish(tip(25000)); bus.publish(tip(100)); });
    expect(amounts()).toEqual([]);
    act(() => { bus.publish({ ...tip(25000), test: true }); });
    expect(amounts()).toContain(25000);
  });

  it('still puts a banner in the video for a creator who picked it', () => {
    const { bus, container } = mount(corner, { style: 'banner' }, true);
    act(() => { bus.publish(tip(25000)); });
    expect(container.querySelector('[data-ow-card]')?.textContent).toContain('Ann');
  });
});
