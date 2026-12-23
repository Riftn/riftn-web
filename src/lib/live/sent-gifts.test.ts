import { describe, expect, it, vi } from 'vitest';
import { hidesTipMessage, playsGift, showsPaidTipsOnly } from '@/lib/live-overlay/built-in';
import { noteSentGift, openSentGiftStage, playSentGift, sentFromHere, sentGiftStageWanted, watchSentGiftStage } from './sent-gifts';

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

  it('knows a gift it paid on chain by its transaction', () => {
    const hash = `0x${'AB'.repeat(32)}`;
    noteSentGift(hash);
    expect(sentFromHere(hash.toLowerCase())).toBe(true);
    expect(sentFromHere(`0x${'cd'.repeat(32)}`)).toBe(false);
  });
});

describe('the gift a sender sees over the whole window', () => {
  it('asks for its stage once, when the first live tip sheet opens or the first gift is paid', () => {
    const told = vi.fn();
    const stop = watchSentGiftStage(told);
    expect(sentGiftStageWanted()).toBe(false);
    playSentGift({ amount: 1000 }, 1_000);
    playSentGift({ amount: 2000 }, 1_500);
    expect(sentGiftStageWanted()).toBe(true);
    expect(told).toHaveBeenCalledTimes(1);
    stop();
  });

  it('plays what was paid while the stage loaded, and lets a gift that waited too long go', () => {
    playSentGift({ amount: 3000 }, 20_000);
    const play = vi.fn();
    // 1,000 and 2,000 were paid 19 s ago; 3,000 half a second ago.
    const close = openSentGiftStage(play, 20_500);
    expect(play.mock.calls.map(([gift]) => gift.amount)).toEqual([3000]);
    playSentGift({ amount: 4000 });
    expect(play).toHaveBeenLastCalledWith({ amount: 4000 });
    close();
  });

  it('keeps a gift paid after its stage closed for the next one', () => {
    playSentGift({ amount: 5000 }, 30_000);
    const play = vi.fn();
    const close = openSentGiftStage(play, 30_100);
    expect(play).toHaveBeenCalledWith({ amount: 5000 });
    close();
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
