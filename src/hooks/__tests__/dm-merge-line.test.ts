import { describe, expect, it } from 'vitest';
import { mergeDmLine } from '../use-messages';
import type { DmMessage } from '@/lib/api/dehub/dm';

const mine = {
  _id: 'temp-1', author: 'me', msgType: 'media', content: '', mediaUrls: [],
  sender: { _id: 'u1', username: 'mal', address: '0xabc', displayName: 'Mal', avatarImageUrl: 'https://a/p.jpg' },
} as unknown as DmMessage;

describe('mergeDmLine', () => {
  it('keeps your name, picture and side when the upload answer names the sender by id only', () => {
    const answer = { ...mine, _id: 'srv1', author: 'other', sender: { _id: 'u1', username: '', address: '', displayName: '', avatarImageUrl: '' } } as DmMessage;
    const merged = mergeDmLine(mine, answer);
    expect(merged.author).toBe('me');
    expect(merged.sender.displayName).toBe('Mal');
    expect(merged.sender.avatarImageUrl).toBe('https://a/p.jpg');
    expect(merged._id).toBe('srv1');
  });

  it('takes a full sender from the server', () => {
    const answer = { ...mine, sender: { ...mine.sender, displayName: 'Mal E' } } as DmMessage;
    expect(mergeDmLine(mine, answer).sender.displayName).toBe('Mal E');
  });
});
