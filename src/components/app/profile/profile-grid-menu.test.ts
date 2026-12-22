import { describe, expect, it, vi } from 'vitest';
import type { MixedGridEntry } from './ProfileMixedGrid';
import { gridMenuTarget } from './profile-grid-menu';

vi.mock('@/lib/api/dehub/video-access', () => ({ videoNeedsAccess: () => false }));

const post = {
  key: '42', type: 'post',
  data: {
    id: '42', author: { id: 'Owner' }, content: 'preview', rawName: 'Title',
    rawDescription: 'Original', articleBody: 'Body', justMe: true, replyPolicy: 'followers',
  },
} as unknown as MixedGridEntry;

describe('desktop profile grid edit action', () => {
  it('opens the original article and preserves its audience for a matching wallet', () => {
    const open = vi.fn();
    const target = gridMenuTarget(post, { ownerAddress: 'owner', open });
    target?.actions?.edit?.();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({
      tokenId: '42', currentTitle: 'Title', currentDescription: 'Original',
      currentArticleBody: 'Body', currentVisibility: 'self', currentReplyPolicy: 'followers',
    }));
  });

  it('keeps other authors, reposts, drafts and grids without an editor unchanged', () => {
    const editor = { ownerAddress: 'owner', open: vi.fn() };
    expect(gridMenuTarget(post)?.actions?.edit).toBeUndefined();
    expect(gridMenuTarget(post, { ...editor, ownerAddress: 'other' })?.actions?.edit).toBeUndefined();
    expect(gridMenuTarget({ ...post, isRepost: true }, editor)?.actions?.edit).toBeUndefined();
    expect(gridMenuTarget({ ...post, isOptimistic: true }, editor)).toBeNull();
    expect(gridMenuTarget({ ...post, type: 'proposal' }, editor)).toBeNull();
  });

  it('preserves soundtrack captions and limits file replacement to videos', () => {
    const editor = { ownerAddress: 'owner', open: vi.fn() };
    const data = { id: '8', isOwner: true, caption: '[soundtrack:8]', description: 'Original' };
    gridMenuTarget({ key: '8', type: 'image', data } as MixedGridEntry, editor)?.actions?.edit?.();
    expect(editor.open).toHaveBeenCalledWith(expect.objectContaining({
      currentDescription: data.caption, canReplaceVideo: false,
    }));
    const video = { id: '9', creatorId: 'Owner', title: 'Clip' };
    gridMenuTarget({ key: '9', type: 'video', data: video } as MixedGridEntry, editor)?.actions?.edit?.();
    expect(editor.open).toHaveBeenLastCalledWith(expect.objectContaining({
      tokenId: '9', currentTitle: 'Clip', canReplaceVideo: true,
    }));
  });
});
