import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readyProfile } from '@/lib/open-profile';

const PERSON = '0x00000000000000000000000000000000000000aa';
const asked: string[] = [];

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    asked.push(url);
    const result = url.includes('/account_info/') ? { address: PERSON, username: url.split('/').pop() } : [];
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
});
