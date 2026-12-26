import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiCall } from '@/lib/api/dehub/core';
import { getLiveStream, getStreamActivities } from '@/lib/api/dehub/livestream';

vi.mock('@/lib/api/dehub/core', () => ({ apiCall: vi.fn(), authedUpload: vi.fn() }));

describe('live read requests', () => {
  beforeEach(() => vi.clearAllMocks());
  it('rejects placeholders before requesting details or activities', async () => {
    await expect(getLiveStream('gallery-live-stream')).rejects.toThrow('Invalid stream id');
    await expect(getStreamActivities('gallery-live-stream')).rejects.toThrow('Invalid stream id');
    expect(apiCall).not.toHaveBeenCalled();
  });
  it('preserves real stream requests and activity pagination', async () => {
    const id = '507f1f77bcf86cd799439011';
    vi.mocked(apiCall).mockResolvedValueOnce({ result: { title: 'Live' } }).mockResolvedValueOnce([]);
    await expect(getLiveStream(id)).resolves.toEqual({ result: { title: 'Live' } });
    await expect(getStreamActivities(id, { page: 2, unit: 50 })).resolves.toEqual({ result: [] });
    // Without everything that happened in the room so far: hundreds of KB on a busy live.
    expect(apiCall).toHaveBeenCalledWith(`/api/live/${id}`, { params: { activities: 0 } });
    expect(apiCall).toHaveBeenCalledWith(`/api/live/${id}/activities`, { params: { limit: 50, skip: 50, order: 'desc' } });
  });
  it('reads the bare room the route answers with', async () => {
    vi.mocked(apiCall).mockResolvedValueOnce({ _id: 'x', totalTips: 1200 });
    await expect(getLiveStream('507f1f77bcf86cd799439011')).resolves.toEqual({ result: { _id: 'x', totalTips: 1200 } });
  });
  it('uses the recorded tip display name and hides anonymous profile details', async () => {
    const tip = { status: 'TIP', address: 'a', account: { username: 'fan', avatarUrl: 'face' },
      meta: { displayName: 'Fan Name', amount: 5 } };
    vi.mocked(apiCall).mockResolvedValueOnce([{ ...tip, _id: 'a' }, { ...tip, _id: 'b', isAnonymous: true }]);
    const { result } = await getStreamActivities('507f1f77bcf86cd799439011');
    expect(result).toContainEqual(expect.objectContaining({ id: 'a', username: 'Fan Name' }));
    expect(result).toContainEqual(expect.objectContaining({ id: 'b', address: '', username: undefined, avatarUrl: undefined }));
  });
  it('reads a recorded like burst back with its emoji and taps', async () => {
    const id = '507f1f77bcf86cd799439011';
    vi.mocked(apiCall).mockResolvedValueOnce([{ _id: 'x', status: 'REACTION', address: '0xAB', meta: { reactionType: 'HEART', taps: 6 }, createdAt: '2026-01-01T00:00:00Z' }]);
    const { result } = await getStreamActivities(id, { type: 'REACTION', unit: 200 });
    expect(apiCall).toHaveBeenCalledWith(`/api/live/${id}/activities`, { params: { limit: 200, skip: 0, order: 'desc', type: 'REACTION' } });
    expect(result[0]).toMatchObject({ type: 'reaction', address: '0xab', reactionEmoji: '❤️', taps: 6 });
  });
});
