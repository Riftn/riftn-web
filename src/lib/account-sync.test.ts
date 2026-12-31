import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { messagesKeys } from '@/lib/message-keys';
import { applyAccountSync, publicChatReadKey } from './account-sync';

describe('a chat read on another device', () => {
  it('clears only that chat', () => {
    const client = new QueryClient();
    const key = [...messagesKeys.conversations(), '', '0xme'];
    client.setQueryData(key, [{ id: 'a', unreadCount: 3 }, { _id: 'b', unreadCount: 2 }]);
    applyAccountSync(client, '0xME', { what: 'chatRead', chatId: 'b' });
    expect(client.getQueryData(key)).toEqual([{ id: 'a', unreadCount: 3 }, { _id: 'b', unreadCount: 0 }]);
  });

  it('re-reads the Public Chat spot, and ignores anything else', () => {
    const client = new QueryClient();
    const again = vi.spyOn(client, 'invalidateQueries');
    applyAccountSync(client, '0xME', undefined);
    applyAccountSync(client, '0xME', { what: 'other', chatId: 'live:global' });
    expect(again).not.toHaveBeenCalled();
    applyAccountSync(client, '0xME', { what: 'chatRead', chatId: 'live:global' });
    expect(again).toHaveBeenCalledWith({ queryKey: publicChatReadKey('0xme') });
  });
});
