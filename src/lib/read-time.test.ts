import { describe, expect, it } from 'vitest';
import { readReport, seenPercent } from './read-time';

describe('read time', () => {
  it('measures how much of the post is above the bottom of the screen', () => {
    expect(seenPercent({ top: 100, height: 400 }, 800)).toBe(100);
    expect(seenPercent({ top: 600, height: 400 }, 800)).toBe(50);
    expect(seenPercent({ top: 900, height: 400 }, 800)).toBe(0);
    expect(seenPercent({ top: -2000, height: 400 }, 800)).toBe(100);
  });

  it('only reports opens of 2 seconds or more, and only when something changed', () => {
    const s = { tokenId: 5, sessionId: 'abc', seconds: 1, maxPct: 40, sentSeconds: 0, sentPct: 0 };
    expect(readReport(s)).toBeNull();
    s.seconds = 3;
    expect(readReport(s)).toEqual({ tokenId: 5, sessionId: 'abc', seconds: 3, position: 40, duration: 100, kind: 'read' });
    s.sentSeconds = 3;
    s.sentPct = 40;
    expect(readReport(s)).toBeNull();
  });
});
