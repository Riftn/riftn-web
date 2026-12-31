import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { DehubLinkKind, DehubLinkMatch } from '@/lib/dehub-links';
import { LinkCardRoom } from './LinkCardRoom';

const link = (kind: DehubLinkKind, extra: Partial<DehubLinkMatch> = {}) => ({ kind, path: `/${kind}`, ...extra }) as DehubLinkMatch;
const room = (match: DehubLinkMatch, compact = false) =>
  render(<LinkCardRoom link={match} compact={compact} />).container.querySelector<HTMLElement>('[data-link-card-room]');

describe('the room a link card keeps', () => {
  it('is there for every card that comes in steps', () => {
    for (const kind of ['profile', 'community', 'store', 'listing', 'event', 'stage', 'bounty', 'app', 'proposal', 'skill', 'featureRequest', 'page'] as const) {
      expect(room(link(kind))?.className, kind).toMatch(/\bh-/);
    }
  });

  it('is a post card wide in a chat, and as wide as the text elsewhere', () => {
    expect(room(link('post', { tokenId: '12' }), true)?.className).toContain('w-[280px]');
    expect(room(link('post', { tokenId: '12' }))?.className).toContain('w-full');
  });

  it('is not there for a film, whose card may not come at all', () => {
    expect(room(link('film' as DehubLinkKind))).toBeNull();
  });
});
