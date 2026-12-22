import { describe, expect, it } from 'vitest';
import { hidesTipMessage, playsGift, showsPaidTipsOnly } from '@/lib/live-overlay/built-in';
import { noteSentGift, sentFromHere } from './sent-gifts';

type Overlay = Parameters<typeof playsGift>[0];
const overlay = (settings: Record<string, unknown>, renderIn: 'app' | 'video' = 'app', alertsPaused = false) => ({
  renderIn,
  controls: { alertsPaused, soundsMuted: false, readAloudMuted: false },
  widgets: [{ id: '1', kind: 'tip_alert', enabled: true, settings }],
}) as unknown as Overlay;

describe('tips sent from this tab', () => {
  it('knows its own receipt before the request answers, and nobody else\'s', () => {
    noteSentGift('w-ABC-1');
    expect(sentFromHere('app:send:0xme:w-abc-1')).toBe(true);
    expect(sentFromHere('app:send:0xme:w-abc-2')).toBe(false);
    expect(sentFromHere(undefined)).toBe(false);
  });
});

describe('whether a tip plays its full gift', () => {
  it('plays with no overlay, and whatever OBS burned into the video', () => {
    expect(playsGift(undefined, 1000)).toBe(true);
    expect(playsGift(overlay({ style: 'celebration' }, 'video'), 1000)).toBe(true);
    expect(playsGift(overlay({ style: 'banner' }, 'video'), 1000)).toBe(true);
  });

  it('gives way to a banner drawn in the player, and to paused alerts', () => {
    expect(playsGift(overlay({ style: 'banner' }), 1000, true)).toBe(false);
    expect(playsGift(overlay({}, 'video', true), 1000, true)).toBe(false);
  });

  it('keeps the creator\'s smallest alert for everyone but the sender', () => {
    expect(playsGift(overlay({ minAmount: 5000 }), 1000)).toBe(false);
    expect(playsGift(overlay({ minAmount: 5000 }), 1000, true)).toBe(true);
  });

  it('reads the paid-only and no-message settings', () => {
    expect(showsPaidTipsOnly(overlay({ confirmedOnly: true }))).toBe(true);
    expect(hidesTipMessage(overlay({ showMessage: false }))).toBe(true);
    expect(hidesTipMessage(undefined)).toBe(false);
  });
});
