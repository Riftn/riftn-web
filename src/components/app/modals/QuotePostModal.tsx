/**
 * Quote Post Modal
 * =================
 * Quoting is posting: this opens the standard composer with the quoted post
 * attached, so a quote gets the same media, poll, rating and mint choices as
 * any other post — and, like any other post, publishes off-chain without a
 * wallet unless "Mint post" is on.
 *
 * Loaded once by the app-level quote host, outside the initiating card.
 */

import { PostModal } from '@/features/post/PostModal';
import type { Draft } from '@/features/post/components/DraftsSheet';
import type { DeHubNFT } from '@/lib/api/dehub/types';

interface QuotePostModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The post being quoted */
  quotedPost: DeHubNFT;
  initialQuoteDraft?: Draft;
}

export function QuotePostModal({ open, onOpenChange, quotedPost, initialQuoteDraft }: QuotePostModalProps) {
  return (
    <PostModal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      quotedPost={quotedPost}
      initialQuoteDraft={initialQuoteDraft}
    />
  );
}
