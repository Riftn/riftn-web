import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendShare = vi.fn();
vi.mock('@/lib/share-send', () => ({ sendShare: (...a: unknown[]) => sendShare(...a), ShareProgress: class {} }));
import { sharePostToGroups } from './share-to-groups';

describe('sharePostToGroups', () => {
  beforeEach(() => sendShare.mockReset());

  it('sends the post link to each picked group', async () => {
    sendShare.mockResolvedValue({ outcomes: new Map([['group:a', 'sent'], ['group:b', 'sent']]), chatIds: [] });
    expect(await sharePostToGroups(12, ['a', 'b'], { address: '0xme' })).toBe(true);
    const sent = sendShare.mock.calls[0][0];
    expect(sent.words).toMatch(/\/app\/post\/12$/);
    expect(sent.targets.map((to: { id: string }) => to.id)).toEqual(['a', 'b']);
  });

  it('says so when a group did not get it', async () => {
    sendShare.mockResolvedValue({ outcomes: new Map([['group:a', 'sent'], ['group:b', 'failed']]), chatIds: [] });
    expect(await sharePostToGroups(12, ['a', 'b'], { address: '0xme' })).toBe(false);
  });
});
