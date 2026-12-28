import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getLiveStream, deletePost } = vi.hoisted(() => ({ getLiveStream: vi.fn(), deletePost: vi.fn(async () => ({})) }));
vi.mock('@/lib/api/dehub/livestream', () => ({ getLiveStream }));
vi.mock('@/lib/api/dehub/content', () => ({ deletePost }));
import { removeIfNeverAired } from './live-never-aired';

describe('removing the post of a live that never aired', () => {
  beforeEach(() => { getLiveStream.mockReset(); deletePost.mockClear(); });

  it('keeps a live the server saw on air', async () => {
    getLiveStream.mockResolvedValue({ result: { address: '0x1', startedAt: '2026-12-26T15:08:00Z' } });
    expect(await removeIfNeverAired(11545, 's')).toBe(false);
    expect(deletePost).not.toHaveBeenCalled();
  });

  it('keeps it when the server cannot be asked', async () => {
    getLiveStream.mockRejectedValue(new Error('502'));
    expect(await removeIfNeverAired(11545, 's')).toBe(false);
    expect(deletePost).not.toHaveBeenCalled();
  });

  it('removes one that never started', async () => {
    getLiveStream.mockResolvedValue({ result: { address: '0x1' } });
    expect(await removeIfNeverAired(11545, 's')).toBe(true);
    expect(deletePost).toHaveBeenCalledWith('11545');
  });
});
