import { beforeEach, expect, it, vi } from 'vitest';
import { formatVoiceClock, voiceReplyMaxBytes, voiceReplySeconds } from './voice-reply-limit';

const { apiCall } = vi.hoisted(() => ({ apiCall: vi.fn() }));
vi.mock('@/lib/api/dehub/core', async (original) => ({ ...(await original<object>()), apiCall }));

beforeEach(() => apiCall.mockReset());

it('takes the badge limit from the API and falls back to the short one', () => {
  expect(voiceReplySeconds({ voiceReplySeconds: 300 })).toBe(300);
  expect(voiceReplySeconds({})).toBe(29);
  expect(voiceReplySeconds(null)).toBe(29);
});

it('allows 2 MB per 30 seconds', () => {
  expect(voiceReplyMaxBytes(29)).toBe(2 * 1024 * 1024);
  expect(voiceReplyMaxBytes(300)).toBe(20 * 1024 * 1024);
});

it('shows minutes past the first', () => {
  expect(formatVoiceClock(7)).toBe('0:07');
  expect(formatVoiceClock(75.9)).toBe('1:15');
  expect(formatVoiceClock(300)).toBe('5:00');
});

it('reads the allowance out of the API envelope', async () => {
  const { getPostQuota } = await import('@/lib/api/dehub/content');
  apiCall.mockResolvedValue({ status: true, result: { textPostsPerDay: 9, voiceReplySeconds: 300 } });
  expect((await getPostQuota())?.voiceReplySeconds).toBe(300);
  apiCall.mockResolvedValue({ result: false });
  expect(await getPostQuota()).toBeNull();
});
