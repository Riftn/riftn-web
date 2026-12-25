import { beforeEach, describe, expect, it, vi } from 'vitest';

const getFollowList = vi.fn();
vi.mock('@/lib/api/dehub', () => ({
  getFollowList: (...args: unknown[]) => getFollowList(...args),
  followUser: vi.fn(),
  getBlockListPaginated: vi.fn(async () => ({ items: [], pages: 1 })),
  getSavedPosts: vi.fn(async () => ({ items: [] })),
  getBookmarkFolders: vi.fn(async () => []),
}));
vi.mock('@/lib/data-archive', () => ({ collectArchive: vi.fn(async () => undefined) }));

describe('data export', () => {
  beforeEach(() => getFollowList.mockReset());

  it('carries the accounts that follow you as well as the ones you follow', async () => {
    getFollowList.mockImplementation(async (_address: string, type: string) => ({
      items: type === 'followers'
        ? [{ address: '0xAAA', username: 'fan' }]
        : [{ address: '0xBBB', username: 'creator' }],
      pagination: { hasMore: false },
    }));
    const { buildExport } = await import('@/lib/data-portability');
    const data = await buildExport({ address: '0xME' });
    expect(data.followers).toEqual([{ address: '0xaaa', username: 'fan', displayName: undefined }]);
    expect(data.following).toEqual([{ address: '0xbbb', username: 'creator', displayName: undefined }]);
    expect(getFollowList).toHaveBeenCalledWith('0xme', 'followers', expect.objectContaining({ page: 1 }));
  });
});
