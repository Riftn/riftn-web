import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { canQuotePost, onQuoteRequest, type QuoteRequest } from '@/features/post/lib/quote-composer';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { QuotePostModalLazy } from './QuotePostModalLazy';

type Selection = { post: DeHubNFT; draft?: QuoteRequest['draft']; open: boolean };

export function QuoteComposerHost() {
  const { isAuthenticated, walletAddress, openLoginModal } = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState<Selection | null>(null);

  useEffect(() => { setSelection(null); }, [walletAddress, isAuthenticated]);

  useEffect(() => {
    let latest = 0;
    const unsubscribe = onQuoteRequest(async ({ source, draft }) => {
      const request = ++latest;
      if (!isAuthenticated) { openLoginModal(); return; }
      const tokenId = typeof source === 'number' ? source : source.tokenId;
      const unavailable = () => toast.error(t('copy.12124ce8fbf2', 'Quote not available for this post'));
      if (!canQuotePost(tokenId)) { unavailable(); return; }
      try {
        // Feed cards already have the source. An id-only action (a live
        // stream, Short, menu or saved draft) resolves the actual post first.
        const post = typeof source === 'number'
          ? await queryClient.fetchQuery({
              queryKey: ['quote-source', walletAddress, tokenId],
              queryFn: async () => (await import('@/lib/api/dehub/feed')).getNFTInfo(String(tokenId)),
              retry: false,
            })
          : source;
        if (request !== latest) return;
        const own = post?.isOwner || (!!walletAddress && post?.minter?.toLowerCase() === walletAddress.toLowerCase());
        if (!post || Number(post.tokenId) !== tokenId || !canQuotePost(tokenId, post.visibility, post.quotePolicy, own)) {
          unavailable();
          return;
        }
        setSelection({ post, draft, open: true });
      } catch {
        if (request === latest) unavailable();
      }
    });
    return () => { latest++; unsubscribe(); };
  }, [isAuthenticated, walletAddress, openLoginModal, queryClient, t]);

  if (!selection) return null;
  return (
    <QuotePostModalLazy
      open={selection.open}
      onOpenChange={open => setSelection(current => current && { ...current, open })}
      quotedPost={selection.post}
      initialQuoteDraft={selection.draft}
    />
  );
}
