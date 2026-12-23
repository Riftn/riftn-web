import { expect, it, vi } from 'vitest';
import { apiCall } from '@/lib/api/dehub/core';
import { listDestinations } from '@/lib/api/dehub/live-destinations';
import { twitchMirror } from '@/lib/api/dehub/twitch-mirror';

vi.mock('@/lib/api/dehub/core', () => ({ apiCall: vi.fn() }));

it('rejects a string connection flag instead of treating it as true', async () => {
  vi.mocked(apiCall).mockResolvedValueOnce({ result: { available: true, connected: 'false' } });
  await expect(twitchMirror.status()).rejects.toThrow('Invalid Twitch mirror status');
});

it('rejects a missing authorization URL before navigation', async () => {
  vi.mocked(apiCall).mockResolvedValueOnce({ result: {} });
  await expect(twitchMirror.connect()).rejects.toThrow('Missing Twitch authorization URL');
});

it('distinguishes a failed destinations response from an empty list', async () => {
  vi.mocked(apiCall).mockResolvedValueOnce({ error: true }).mockResolvedValueOnce({ result: [] });
  await expect(listDestinations()).rejects.toThrow('Invalid stream destinations');
  await expect(listDestinations()).resolves.toEqual([]);
});
