import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readyProfile } from '@/lib/open-profile';

const PERSON = '0x00000000000000000000000000000000000000aa';
const asked: string[] = [];
const arranged = { at: null as string | null };

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    asked.push(url);
    const result = url.includes('/account_info/') ? { address: PERSON, username: url.split('/').pop(), profileOrderAt: arranged.at } : [];
    return new Response(JSON.stringify({ status: true, result }), { headers: { 'content-type': 'application/json' } });
  }));
});

describe('readyProfile', () => {
  it('shows what the row knows and asks for the account and its posts together', async () => {
    const client = new QueryClient();
    readyProfile(client, { address: PERSON, username: '@alice', displayName: 'Alice' }, undefined);
    expect(client.getQueryData(['dehub-profile', 'alice', undefined])).toMatchObject({ name: 'Alice', walletAddress: PERSON });
    await vi.waitFor(() => {
      expect(asked.some(url => url.includes('alice'))).toBe(true);
      expect(asked.some(url => url.includes('/api/feed') && url.includes(`minter=${PERSON}`))).toBe(true);
    });
  });

  it('asks once for two taps', async () => {
    const client = new QueryClient();
    readyProfile(client, { address: PERSON, username: 'bob' }, undefined);
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(1));
    const before = asked.length;
    readyProfile(client, { address: PERSON, username: 'bob' }, undefined);
    await Promise.resolve();
    expect(asked.length).toBe(before);
  });

  const lists = (client: QueryClient) => client.getQueryCache().getAll().filter(({ queryKey, state }) => state.data && JSON.stringify(queryKey).includes(PERSON) && !['dehub-profile'].includes(String(queryKey[0])))
    .map(({ queryKey }) => JSON.stringify(queryKey));

  it('has the posts for both orders with one question, before it knows which one the creator picked', async () => {
    const client = new QueryClient();
    readyProfile(client, { address: PERSON, username: 'carol' }, undefined);
    await vi.waitFor(() => expect(lists(client)).toHaveLength(2));
    await new Promise(resolve => setTimeout(resolve, 20));
    const feeds = asked.filter(url => url.includes('/api/feed'));
    expect(feeds).toHaveLength(1);
    expect(feeds[0]).toContain('sortBy=custom');
  });

  it('keeps a creator\'s own order out of the newest first list', async () => {
    vi.useFakeTimers();
    try {
      arranged.at = '2026-12-01T00:00:00.000Z';
      const client = new QueryClient();
      readyProfile(client, { address: PERSON, username: 'dave' }, undefined);
      await vi.advanceTimersByTimeAsync(1000);
      expect(lists(client)).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(5000);
      expect(lists(client)).toHaveLength(1);
      expect(lists(client)[0]).toContain('custom');
    } finally {
      arranged.at = null;
      vi.useRealTimers();
    }
  });
});
