/**
 * "Not interested" on a post: it leaves your feeds where it sits, then a small
 * pop-up asks what you meant: just this post, fewer from @name, or fewer about
 * #topic (riftn-backend common/util/disliked-posts). Two plain taps on one
 * creator still mean fewer of theirs. Private: nobody is told. Undo in the toast.
 */
import { useCallback } from 'react';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { apiCall } from '@/lib/api/dehub/core';

type Row = { tokenId?: number | string; id?: number | string; nft?: { tokenId?: number | string } };
const idOf = (row: Row) => String(row?.tokenId ?? row?.nft?.tokenId ?? row?.id ?? '');

export type NotInterestedChoice =
  | { scope: 'post' }
  | { scope: 'creator'; name: string }
  | { scope: 'topic'; topic: string };

export async function setNotInterested(
  tokenId: number,
  undo = false,
  choice?: { scope: 'post' | 'creator' | 'topic'; topic?: string },
): Promise<{ topics?: string[] }> {
  const body: Record<string, unknown> = { tokenId, undo };
  if (choice) {
    body.scope = choice.scope;
    if (choice.topic) body.topic = choice.topic;
  }
  const res = await apiCall<any>('/api/not_interested', { method: 'POST', body, requiresAuth: true });
  if (res?.result === false) throw new Error(res?.error || 'Could not save that');
  return res || {};
}

/** The post's topics to offer as "Fewer about #topic", max two, as the server sent them. */
export function choiceTopics(res: { topics?: unknown } | null | undefined): string[] {
  const list = Array.isArray(res?.topics) ? res!.topics : [];
  return list.filter((t): t is string => typeof t === 'string' && !!t.trim()).slice(0, 2);
}

export function useNotInterested() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const refetchFeeds = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
    queryClient.invalidateQueries({ queryKey: ['dehub-feed'] });
  }, [queryClient]);

  /** Saves it and drops the card. Resolves with the post's topics, or null when it failed. */
  const mark = useCallback(async (tokenId: number): Promise<{ topics: string[] } | null> => {
    if (!tokenId) return null;
    const id = String(tokenId);
    let res: { topics?: string[] };
    try {
      res = await setNotInterested(tokenId);
    } catch {
      toast.error(t('common.tryAgain', 'Try again'));
      return null;
    }
    // Drop it where it sits; a refetch would jump the feed back to the top.
    for (const key of ['unified-feed', 'dehub-feed']) {
      for (const query of queryClient.getQueryCache().findAll({ queryKey: [key] })) {
        queryClient.setQueryData(query.queryKey, (old: InfiniteData<{ items?: Row[]; data?: Row[] }> | undefined) => {
          if (!old?.pages) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              ...(Array.isArray(page?.items) ? { items: page.items.filter((r) => idOf(r) !== id) } : {}),
              ...(Array.isArray(page?.data) ? { data: page.data.filter((r) => idOf(r) !== id) } : {}),
            })),
          };
        });
      }
    }
    return { topics: choiceTopics(res) };
  }, [queryClient, t]);

  /** What the viewer picked in the pop-up (closing it = just this post). Toast with Undo. */
  const choose = useCallback(async (tokenId: number, choice: NotInterestedChoice) => {
    if (!tokenId) return;
    if (choice.scope !== 'post') {
      try {
        await setNotInterested(tokenId, false, choice.scope === 'topic' ? { scope: 'topic', topic: choice.topic } : { scope: 'creator' });
      } catch {
        toast.error(t('common.tryAgain', 'Try again'));
        return;
      }
      // Later pages come without them; the cards already on screen stay put.
      queryClient.invalidateQueries({ queryKey: ['unified-feed'], refetchType: 'none' });
      queryClient.invalidateQueries({ queryKey: ['dehub-feed'], refetchType: 'none' });
    }
    const message = choice.scope === 'creator'
      ? t('postOptions.notInterestedCreatorDone', { name: choice.name, defaultValue: "Got it. You'll see fewer posts from {{name}}." })
      : choice.scope === 'topic'
        ? t('postOptions.notInterestedTopicDone', { topic: `#${choice.topic}`, defaultValue: "Got it. You'll see fewer posts about {{topic}}." })
        : t('postOptions.notInterestedDone', "Got it. You'll see fewer posts like this.");
    toast.success(message, {
      action: {
        label: t('common.undo', 'Undo'),
        onClick: () => {
          void setNotInterested(tokenId, true)
            .then(refetchFeeds)
            .catch(() => toast.error(t('common.tryAgain', 'Try again')));
        },
      },
    });
  }, [queryClient, refetchFeeds, t]);

  return { mark, choose };
}
