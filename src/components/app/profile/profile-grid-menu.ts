import type { ComponentProps } from 'react';
import type { EditPostModal } from '../modals/EditPostModal';
import type { MixedGridEntry } from './ProfileMixedGrid';
import type { ImagePost, TextPost, VideoItem } from '@/types/feed.types';
import type { PostMenuTarget } from '@/lib/post-menu';
import { imagePostMenuTarget, textPostMenuTarget, videoMenuTarget } from '@/lib/post-menu-targets';

export type GridEdit = Omit<ComponentProps<typeof EditPostModal>, 'open' | 'onOpenChange' | 'onSuccess'>;

export interface GridEditor {
  ownerAddress: string;
  open: (fields: GridEdit) => void;
}

function editFields(post: TextPost | ImagePost | VideoItem): GridEdit {
  const common = {
    tokenId: post.id,
    currentCategories: post.categories ?? [],
    currentContentRating: post.contentRating,
    currentSpoilerText: post.spoilerText,
    currentQuotePolicy: post.quotePolicy,
    currentLicense: post.license,
    currentReplyPolicy: post.replyPolicy,
    currentVisibility: 'justMe' in post && post.justMe ? 'self' as const : post.visibility,
    currentForKids: post.forKids,
    currentShopLinks: post.shopLinks,
  };
  if ('content' in post) {
    return {
      ...common,
      currentTitle: post.rawName ?? post.title ?? '',
      currentDescription: post.rawDescription ?? post.content ?? '',
      currentArticleBody: post.articleBody,
    };
  }
  return {
    ...common,
    currentTitle: post.title ?? '',
    currentDescription: 'caption' in post && /\[soundtrack:/.test(post.caption) ? post.caption : post.description ?? '',
    canReplaceVideo: !('caption' in post) && !post.isAudio,
  };
}

export function gridMenuTarget(entry: MixedGridEntry, editor?: GridEditor): PostMenuTarget | null {
  if (entry.type === 'proposal' || entry.isOptimistic) return null;
  const post = entry.data as TextPost | ImagePost | VideoItem;
  const target = entry.type === 'post' ? textPostMenuTarget(post as TextPost)
    : entry.type === 'image' ? imagePostMenuTarget(post as ImagePost)
    : videoMenuTarget(post as VideoItem);

  // Match the cards' per-post check. PostMenuHost also checks the active wallet.
  const owned = target.isOwn || (editor?.ownerAddress && target.authorId?.toLowerCase() === editor.ownerAddress.toLowerCase());
  if (editor && owned && !entry.isRepost && !post.isOptimistic && !target.isLivePost) {
    target.actions = { ...target.actions, edit: () => editor.open(editFields(post)) };
  }
  return target;
}
