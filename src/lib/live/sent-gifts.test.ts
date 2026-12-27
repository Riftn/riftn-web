import { describe, expect, it, vi } from 'vitest';
import { addedToReplay } from '@/lib/live-overlay/layout';
import { hidesTipMessage, playsGift, showsPaidTipsOnly } from '@/lib/live-overlay/built-in';
import { noteSentGift, openLiveVideoStage, openSentGiftStage, playSentGift, sentFromHere, sentGiftStageWanted, watchSentGiftStage } from './sent-gifts';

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
    playSentGift({ amount: 1000 }, undefined, 1_000);
    playSentGift({ amount: 2000 }, undefined, 1_500);
    expect(sentGiftStageWanted()).toBe(true);
    expect(told).toHaveBeenCalledTimes(1);
    stop();
  });

  it('plays what was paid while the stage loaded, and lets a gift that waited too long go', () => {
    playSentGift({ amount: 3000 }, undefined, 20_000);
    const play = vi.fn();
    // 1,000 and 2,000 were paid 19 s ago; 3,000 half a second ago.
    const close = openSentGiftStage(play, 20_500);
    expect(play.mock.calls.map(([gift]) => gift.amount)).toEqual([3000]);
    playSentGift({ amount: 4000 });
    expect(play).toHaveBeenLastCalledWith({ amount: 4000 });
    close();
  });

  it('keeps a gift paid after its stage closed for the next one', () => {
    playSentGift({ amount: 5000 }, undefined, 30_000);
    const play = vi.fn();
    const close = openSentGiftStage(play, 30_100);
    expect(play).toHaveBeenCalledWith({ amount: 5000 });
    close();
  });
});

describe('the gift a sender sees on the live video it was sent from', () => {
  it('plays on the creator\'s video in view, not over the whole window', () => {
    const window = vi.fn();
    const closeWindow = openSentGiftStage(window);
    const video = vi.fn();
    const leave = openLiveVideoStage('0xCreator', { play: video, shown: () => 1 });
    playSentGift({ amount: 1000 }, '0xcreator');
    expect(video).toHaveBeenCalledWith({ amount: 1000 });
    expect(window).not.toHaveBeenCalled();
    // Another creator's live on screen is not the place for it.
    playSentGift({ amount: 2000 }, '0xsomeoneelse');
    expect(window).toHaveBeenCalledWith({ amount: 2000 });
    expect(video).toHaveBeenCalledTimes(1);
    leave();
    playSentGift({ amount: 3000 }, '0xcreator');
    expect(window).toHaveBeenLastCalledWith({ amount: 3000 });
    closeWindow();
  });

  it('falls back to the whole window when the video is scrolled away or covered', () => {
    const window = vi.fn();
    const closeWindow = openSentGiftStage(window);
    const video = vi.fn();
    let shown = 0.1;
    const leave = openLiveVideoStage('0xcreator', { play: video, shown: () => shown });
    playSentGift({ amount: 1000 }, '0xcreator');
    expect(window).toHaveBeenCalledTimes(1);
    shown = 0;
    playSentGift({ amount: 2000 }, '0xcreator');
    expect(window).toHaveBeenCalledTimes(2);
    expect(video).not.toHaveBeenCalled();
    leave();
    closeWindow();
  });

  it('picks the video most in view, and the one opened last among equals', () => {
    const feed = vi.fn();
    const row = vi.fn();
    const stories = vi.fn();
    const leaves = [
      openLiveVideoStage('0xcreator', { play: feed, shown: () => 1 }),
      openLiveVideoStage('0xcreator', { play: row, shown: () => 0.5 }),
    ];
    playSentGift({ amount: 1000 }, '0xcreator');
    expect(feed).toHaveBeenCalledTimes(1);
    expect(row).not.toHaveBeenCalled();
    leaves.push(openLiveVideoStage('0xcreator', { play: stories, shown: () => 1 }));
    playSentGift({ amount: 2000 }, '0xcreator');
    expect(stories).toHaveBeenCalledTimes(1);
    expect(feed).toHaveBeenCalledTimes(1);
    leaves.forEach((leave) => leave());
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

describe('what a replay adds over a recording', () => {
  const after = Date.UTC(2026, 11, 27);
  const before = Date.UTC(2026, 11, 20);
  it('adds the full gift the video no longer carries, and nothing it does', () => {
    expect(addedToReplay({ renderIn: 'video' }, { kind: 'tip_alert' }, after)).toBe(true);
    expect(addedToReplay({ renderIn: 'video' }, { kind: 'tip_alert', settings: { style: 'banner' } }, after)).toBe(false);
    expect(addedToReplay({ renderIn: 'video' }, { kind: 'goal_bar' }, after)).toBe(false);
  });
  it('leaves an older recording alone: the gift is already in its picture', () => {
    expect(addedToReplay({ renderIn: 'video' }, { kind: 'tip_alert' }, before)).toBe(false);
  });
  it('adds everything when the video carries nothing', () => {
    expect(addedToReplay({ renderIn: 'app' }, { kind: 'goal_bar' }, before)).toBe(true);
  });
});
