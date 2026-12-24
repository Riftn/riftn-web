import { describe, expect, it } from 'vitest';
import { broadcastHash, broadcastText, uniqueRecipients } from './list-broadcast';

const a = (n: number) => '0x' + n.toString(16).padStart(40, '0');

describe('list broadcasts', () => {
  it('puts the note above the shared link', () => {
    expect(broadcastText('share', ' Look ', 'https://riftn.com/app/post/1')).toBe('Look\nhttps://riftn.com/app/post/1');
    expect(broadcastText('share', '', 'https://riftn.com/app/post/1')).toBe('https://riftn.com/app/post/1');
    expect(broadcastText('message', '  hi  ')).toBe('hi');
  });
  it('counts people once and leaves the sender out', () => {
    expect(uniqueRecipients([a(1), a(1).toUpperCase().replace('0X', '0x'), a(2), 'junk', a(3)], a(3))).toEqual([a(1), a(2)]);
  });
  it('treats spacing and case as the same message', async () => {
    expect(await broadcastHash('message', 'Hello  World')).toBe(await broadcastHash('message', 'hello world'));
    expect(await broadcastHash('message', 'hi')).not.toBe(await broadcastHash('share', 'hi'));
  });
});
