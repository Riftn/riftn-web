import { describe, expect, it } from 'vitest';
import type { StreamActivity } from '@/lib/api/dehub/livestream';
import { appendMoment, capMoments } from './use-stream-chat-joins';

const at = (s: number) => new Date(Date.UTC(2026, 11, 17, 7, 0, s)).toISOString();
let n = 0;
const join = (address: string, s: number): StreamActivity =>
  ({ id: `join:${++n}`, type: 'join', address, timestamp: at(s) });
const like = (address: string, s: number): StreamActivity =>
  ({ id: `reaction:${++n}`, type: 'reaction', address, reactionEmoji: '❤️', taps: 1, timestamp: at(s) });

describe('live chat moments', () => {
  it('grows a like burst in place so the join lines around it stay put', () => {
    const rows = [join('bob', 0), like('bob', 1), join('amy', 2), like('bob', 3)].reduce(appendMoment, []);
    expect(rows.map((r) => r.type)).toEqual(['join', 'reaction', 'join']);
    expect(rows[1].taps).toBe(2);
    expect(rows[1].timestamp).toBe(at(1));
  });

  it('starts a new like line after a pause', () => {
    const rows = [like('bob', 0), like('bob', 2), like('bob', 9)].reduce(appendMoment, []);
    expect(rows.map((r) => r.taps)).toEqual([2, 1]);
  });

  it('trims likes before arrivals', () => {
    const rows = capMoments([join('amy', 0), ...[1, 2, 3, 4, 5].map((s) => like(`u${s}`, s))], 3);
    expect(rows).toHaveLength(3);
    expect(rows[0].type).toBe('join');
  });

  it('moves a whale to the moment they opened the live, not when it played in their feed', () => {
    const rows = [join('0xWhale', 0), join('amy', 1), { ...join('0xwhale', 90), arrival: true }, join('0xwhale', 95)].reduce(appendMoment, []);
    expect(rows.map((r) => [r.address, !!r.arrival])).toEqual([['amy', false], ['0xwhale', true]]);
  });
});
