import { renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useOverlayChat } from './use-overlay-chat';

let deliver: (raw: unknown) => void = () => undefined;
let answer: (lines: unknown[]) => void = () => undefined;
const line = (id: string, second: number) => ({ id, content: id, createdAt: `2026-12-22T00:00:0${second}.000Z`, sender: {} });

vi.mock('@/lib/api/dehub/socket', () => ({
  joinRoom: vi.fn(),
  leaveRoom: vi.fn(),
  onLiveChatMessage: (_room: string, fn: (raw: unknown) => void) => { deliver = fn; return () => undefined; },
  onMessageDeleted: () => () => undefined,
}));
const history = vi.fn(() => new Promise<unknown[]>((done) => { answer = done; }));
vi.mock('@/lib/api/dehub/livechat', () => ({ getLiveChatMessages: () => history() }));

it('fills a box opened mid-conversation, oldest first, then the new lines', async () => {
  const seen: string[] = [];
  renderHook(() => useOverlayChat(1, true, (event) => { if (event.type === 'chat') seen.push(event.id); }, true));
  await waitFor(() => expect(history).toHaveBeenCalled());
  deliver(line('new', 3));
  expect(seen).toEqual([]);
  answer([line('second', 2), line('first', 1)]);
  await waitFor(() => expect(seen).toEqual(['first', 'second', 'new']));
  deliver(line('later', 4));
  expect(seen.at(-1)).toBe('later');
});
