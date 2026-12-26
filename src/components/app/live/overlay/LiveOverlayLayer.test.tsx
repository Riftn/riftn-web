import { render } from '@testing-library/react';
import { createRef } from 'react';
import { expect, it, vi } from 'vitest';
import { newWidget } from '@/lib/live-overlay/registry';
import type { PublicOverlay } from '@/lib/live-overlay/types';
import LiveOverlayLayer from './LiveOverlayLayer';

// The full gift plays in the player; only a banner tip alert is drawn by this layer.
const banner = <T extends { settings?: Record<string, unknown> }>(w: T): T => ({ ...w, settings: { ...w.settings, style: 'banner' } });

vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ walletAddress: null }) }));
vi.mock('@/hooks/use-live-room-events', () => ({ useLiveRoomEvents: vi.fn() }));
vi.mock('@/hooks/use-overlay-chat', () => ({ useOverlayChat: vi.fn() }));
vi.mock('@/hooks/use-stream-overlay', () => ({ streamOverlayKey: () => [] }));
vi.mock('@/hooks/use-video-picture-rect', () => ({ useVideoPictureRect: () => ({ left: 0, top: 0, width: 640, height: 360, portrait: false }) }));
vi.mock('./overlay-widgets', () => ({ OverlayWidgetView: () => null }));
vi.mock('./rule-bus', async () => ({ createRuleBus: () => ({ publish: vi.fn() }), RuleAudio: () => null, RuleBusContext: (await import('react')).createContext(null) }));
vi.mock('./poll', async () => ({ PollContext: (await import('react')).createContext(null), PollWidget: () => null, useStreamPoll: () => ({ poll: null }) }));
vi.mock('./subathon', async () => {
  const { createContext } = await import('react');
  return { OverlayCreatorContext: createContext(''), SubathonContext: createContext(null), useStreamSubathon: () => null };
});
vi.mock('./hype-train', async () => ({ HypeContext: (await import('react')).createContext(null), useStreamHype: () => null }));
vi.mock('@/lib/api/dehub/overlay-control', () => ({ watchStreamRules: () => ({ leave: vi.fn() }) }));

const drawn = (renderIn: PublicOverlay['renderIn'], showChatOverlay: boolean) => {
  const overlay: PublicOverlay = { renderIn, version: 1, stats: { totalTips: 0, followers: 0 }, widgets: [banner(newWidget('tip_alert', [])), newWidget('chat_box', [])] };
  const { container, unmount } = render(
    <LiveOverlayLayer streamId="s" overlay={overlay} videoRef={createRef()} initialViewers={0} showChatOverlay={showChatOverlay} />,
  );
  const kinds = [...container.querySelectorAll('[data-overlay-widget]')].map((el) => el.getAttribute('data-overlay-widget')).sort();
  unmount();
  return kinds;
};

it('draws alerts in every view and the chat only where it is wanted', () => {
  expect(drawn('app', true)).toEqual(['chat_box', 'tip_alert']);
  expect(drawn('app', false)).toEqual(['tip_alert']);
});

it('draws only the chat over a video that already has the other widgets', () => {
  expect(drawn('video', true)).toEqual(['chat_box']);
  expect(drawn('video', false)).toEqual([]);
});
