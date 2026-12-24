import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveTileStats } from './LiveReel';
import type { LiveStream } from '@/types/feed.types';

const text = (over: Partial<LiveStream>) =>
  render(<LiveTileStats stream={{ id: '1', type: 'live', viewers: '31', isLive: false, likeCount: 0, ...over } as LiveStream} />)
    .container.textContent;

describe('LiveTileStats', () => {
  it("shows a replay's post views and likes, not its room joins", () => {
    expect(text({ postViews: 1240, postLikes: 122 })).toBe('1.2K122');
  });
  it('shows who is in the room while on air', () => {
    expect(text({ isLive: true, watching: '8', postViews: 614, postLikes: 5 })).toBe('85');
  });
  it('leaves likes out when the list did not say', () => {
    expect(text({ postViews: 189 })).toBe('189');
  });
});
