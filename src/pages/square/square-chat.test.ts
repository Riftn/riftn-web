import { describe, expect, it } from 'vitest';
import { added, chatNameColor, latestLiveLine, lineIsMine, messageTime, recalled, type Line } from './wire';

const live = (id: number, extra: Partial<Line> = {}): Line => ({ id, n: 3, name: 'Ann', text: 'Hello', ...extra });

describe('Square live chat', () => {
  it('deduplicates replayed socket events without redrawing the list', () => {
    const lines = [live(10)];
    expect(added(lines, live(10))).toBe(lines);
    expect(added(lines, live(9)).map(line => line.id)).toEqual([9, 10]);
    expect(recalled(added(lines, live(11)), [{ id: 10, name: 'Ann', text: 'Hello', at: 1 }]).map(line => line.id)).toEqual([10, 11]);
  });
  it('keeps old history separate from live messages even when both have timestamps', () => {
    const now = 1760000000000;
    const heard = live(now, { sentAt: now });
    const earlier = live(now - 1, { n: 0, at: now - 1 });
    expect(messageTime(heard)).toBe(now);
    expect(messageTime(earlier)).toBe(now - 1);
    expect(latestLiveLine([earlier, heard])).toBe(now);
    expect(latestLiveLine([earlier])).toBe(0);
    expect(messageTime(live(now))).toBe(now);
    expect(messageTime(live(1, { sentAt: NaN }))).toBeUndefined();
  });
  it('does not assign old speakers to a reused visitor number after reconnection', () => {
    expect(lineIsMine(live(1, { own: false }), 3)).toBe(false);
    expect(lineIsMine(live(2, { own: true }), 7)).toBe(true);
    expect(lineIsMine(live(3, { at: 1 }), 3)).toBe(false);
    expect(lineIsMine(live(4), 3)).toBe(true);
    expect(lineIsMine(live(5, { n: 0 }), 0)).toBe(false);
  });
  it('keeps a consistent live-chat name color', () => {
    expect(chatNameColor('Ann')).toBe(chatNameColor('Ann'));
    expect(chatNameColor('Ann')).toMatch(/^#[A-F0-9]{6}$/);
  });
});
