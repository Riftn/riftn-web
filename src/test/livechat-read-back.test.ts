import { expect, it } from 'vitest';
import { linesBackTo } from '@/hooks/use-livechat';
import type { LiveChatMessage } from '@/lib/api/dehub/livechat';

const at = (minute: number) => Date.UTC(2026, 0, 1, 0, minute);
/** Newest first, a minute apart, as the server sends them. */
const lines = Array.from({ length: 60 }, (_, i) => ({ id: `m${59 - i}`, createdAt: new Date(at(59 - i)).toISOString() }) as LiveChatMessage);

it('keeps the lines since the spot and a few from before it', () => {
  const kept = linesBackTo(lines, at(30));
  expect(kept[0].id).toBe('m59');
  // m30 is the last line read; ten read lines come along.
  expect(kept[kept.length - 1].id).toBe('m21');
});

it('keeps everything when the spot is further back than what was read', () => {
  expect(linesBackTo(lines, at(-5))).toHaveLength(60);
});
