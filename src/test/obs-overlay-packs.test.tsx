// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OverlayWidget } from '@/lib/live-overlay/types';

interface LayerProps {
  overlay: { widgets: OverlayWidget[] };
  picture: { left: number; top: number; width: number; height: number };
  place: (w: OverlayWidget) => { left: number; top: number; width: number; height: number };
  shows: (w: OverlayWidget) => boolean;
  full: boolean;
  alone?: boolean;
  myVote?: number | null;
  sound: () => number;
}
interface Control {
  onUpdated: () => void;
  onRevoked: () => void;
  onJoined: (joined: boolean) => void;
}

const seen = vi.hoisted(() => ({ layer: null as unknown, control: null as unknown, load: vi.fn(), leave: vi.fn() }));
const layer = () => seen.layer as LayerProps;
const control = () => seen.control as Control;

vi.mock('@/components/SEOHead', () => ({ SEOHead: () => null }));
vi.mock('@/components/app/pet/ObsPet', () => ({ default: () => null }));
vi.mock('@/lib/api/dehub/live-overlay', async (original) => ({ ...(await original<object>()), getOverlayByToken: seen.load }));
vi.mock('@/lib/api/dehub/overlay-control', () => ({
  watchOverlayControl: (_token: string, _role: string, on: Control) => {
    seen.control = on;
    return { leave: seen.leave };
  },
  watchStreamRules: () => ({ leave: vi.fn() }),
  watchStreamPoll: () => ({ leave: vi.fn() }),
}));
vi.mock('@/components/app/live/overlay/fx/use-fx-layer', () => {
  const Layer = (props: LayerProps) => {
    seen.layer = props;
    return <canvas data-fx />;
  };
  // Like the real one: no layer at all without a dressed widget to draw.
  return { useFxLayer: (widgets?: OverlayWidget[]) => ({ Layer: widgets?.some((w) => w.settings?.fxPack) ? Layer : null, state: null, onState: () => undefined, takes: (w: OverlayWidget) => !!w.settings?.fxPack }) };
});

import ObsOverlayPage from '@/pages/ObsOverlayPage';

const widget = (id: string, kind: string, settings = {}): OverlayWidget =>
  ({ id, kind, enabled: true, z: 1, landscape: { x: 0.1, y: 0.2, w: 0.4, h: 0.1 }, portrait: { x: 0.05, y: 0.5, w: 0.9, h: 0.08 }, settings }) as OverlayWidget;
const goal = widget('goal', 'goal_bar', { fxPack: 'neon' });
const chat = widget('chat', 'chat_box', { fxPack: 'neon' });
const saved = { version: 1, renderIn: 'video', widgets: [goal, chat], stats: { totalTips: 0, followers: 0 }, controls: null, live: null };

function open(query = '', width = 1920, height = 1080) {
  window.innerWidth = width;
  window.innerHeight = height;
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/overlay/secret-token${query}`]}>
        <Routes>
          <Route path="/overlay/:token" element={<ObsOverlayPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const loaded = () => waitFor(() => expect(layer().overlay.widgets).toHaveLength(2));

beforeEach(() => {
  seen.layer = seen.control = null;
  seen.leave.mockClear();
  seen.load.mockReset().mockResolvedValue(saved);
});
afterEach(cleanup);

describe('packs in the OBS source', () => {
  it('fills a wide and a tall source from the matching layout', async () => {
    open('', 1920, 1080);
    await loaded();
    expect(layer().picture).toEqual({ left: 0, top: 0, width: 1920, height: 1080 });
    expect(layer().place(goal).width).toBeCloseTo(768);
    act(() => {
      window.innerWidth = 1080;
      window.innerHeight = 1920;
      window.dispatchEvent(new Event('resize'));
    });
    expect(layer().picture).toEqual({ left: 0, top: 0, width: 1080, height: 1920 });
    expect(layer().place(goal).width).toBeCloseTo(972);
  });

  it('draws one widget alone, whole and inside its source', async () => {
    open('?w=goal', 800, 300);
    await loaded();
    expect([layer().alone, layer().full]).toEqual([true, false]);
    expect([layer().shows(goal), layer().shows(chat)]).toEqual([true, false]);
    const box = layer().place(goal);
    expect(box.left).toBeGreaterThan(0);
    expect(box.left + box.width).toBeLessThan(800);
    expect(box.top + box.height).toBeLessThan(300);
    // Only the whole scene is heard, or every source would play the same sound.
    expect(layer().sound()).toBe(0);
  });

  it('leaves the background clear and offers nothing to press', async () => {
    const { container } = open();
    await loaded();
    const root = container.querySelector<HTMLElement>('[data-obs-page]')!;
    expect(root.style.background + root.style.backgroundColor).toBe('');
    expect(container.querySelectorAll('button, a, input, [role="button"]')).toHaveLength(0);
    expect(layer().myVote).toBeUndefined();
    expect(container.innerHTML).not.toContain('secret-token');
  });

  it('rides out a lost connection and picks up what was saved meanwhile', async () => {
    seen.load.mockReset().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(saved);
    open();
    await loaded();
    await waitFor(() => expect(control()).not.toBeNull());
    seen.load.mockResolvedValue({ ...saved, version: 2, widgets: [goal] });
    act(() => {
      control().onJoined(false);
      control().onJoined(true);
      control().onUpdated();
    });
    await waitFor(() => expect(layer().overlay.widgets).toHaveLength(1));
  });

  it('goes blank and stops listening once the link is replaced', async () => {
    const { container } = open();
    await loaded();
    await waitFor(() => expect(control()).not.toBeNull());
    const asked = seen.load.mock.calls.length;
    act(() => control().onRevoked());
    await waitFor(() => expect(seen.leave).toHaveBeenCalled());
    expect(container.querySelectorAll('[data-overlay-widget]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-fx]')).toHaveLength(0);
    expect(seen.load.mock.calls.length).toBe(asked);
  });
});
