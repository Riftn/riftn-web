import { beforeEach, describe, expect, it, vi } from 'vitest';
import { feedPostBgEnabled, mayHavePostBg, setFeedPostBgEnabled, subscribeFeedPostBg } from '@/lib/feed-post-bg-setting';

describe('post backgrounds in feeds setting', () => {
  beforeEach(() => localStorage.clear());

  it('is on until the reader turns it off', () => {
    expect(feedPostBgEnabled()).toBe(true);
    setFeedPostBgEnabled(false);
    expect(feedPostBgEnabled()).toBe(false);
    setFeedPostBgEnabled(true);
    expect(feedPostBgEnabled()).toBe(true);
  });

  it('tells listeners when it changes', () => {
    const listener = vi.fn();
    const off = subscribeFeedPostBg(listener);
    setFeedPostBgEnabled(false);
    off();
    setFeedPostBgEnabled(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('only looks for a backdrop on plain text posts that carry one', () => {
    expect(mayHavePostBg({})).toBe(false);
    expect(mayHavePostBg({ postBg: 'aurora||' })).toBe(true);
    expect(mayHavePostBg({ authorPostBg: { postBg: 'ink' } })).toBe(true);
    expect(mayHavePostBg({ authorPostBg: { aiScraping: 'deny' } })).toBe(false);
    expect(mayHavePostBg({ articleBody: 'x', postBg: 'aurora||' })).toBe(false);
  });
});
