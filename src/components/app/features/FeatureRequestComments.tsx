/**
 * Feature Request Comments
 * ========================
 * The comment thread under a feature request: the shared threaded UI
 * (`components/app/comments/ThreadedComments`) on this board's tables and in
 * this board's words. Governance proposals wear the same component, so the two
 * boards cannot drift apart on how a thread behaves.
 *
 * @module components/app/features/FeatureRequestComments
 */

import { useCallback, useMemo, useState } from 'react';
import { useTranslation as useI18n } from 'react-i18next';
import { ThreadedComments, type ThreadedCommentsLabels } from '@/components/app/comments/ThreadedComments';
import {
  useFeatureRequestComments,
  useSubmitComment,
  useEditComment,
  useDeleteComment,
  useReactToComment,
  uploadFeatureCommentMedia,
  getFeatureCommentLikers,
  type FeatureRequestComment,
  type FeatureRequestThread,
} from '@/hooks/use-feature-request-comments';
import { useAuth } from '@/contexts/AuthContext';
import { useRequestCommentTips } from '@/hooks/use-request-comment-tips';
import { TipModalLazy } from '@/components/app/modals/TipModalLazy';
import { personName } from '@/lib/person-name';
import { toast } from 'sonner';
import { useBlockedPeople } from '@/hooks/use-blocked-people';
import { isFeatureStatusEditor } from '@/hooks/use-feature-requests';
import { ASSISTANT_MENTION, isAssistantAddress } from '@/lib/assistant';

/** Build threads hold long write-ups, so a reply can run well past a post comment. */
const FEATURE_COMMENT_MAX_LENGTH = 20_000;
/** Screenshots one reply can carry (the extras follow as replies under it). */
const FEATURE_COMMENT_MAX_IMAGES = 6;

interface FeatureRequestCommentsProps {
  featureRequestId: string;
  featureTitle: string;
  featureAuthorAddress: string;
  /** A comment a notification pointed at — ringed and forced into view. */
  focusCommentId?: string | null;
  scrollToComment?: (row: Element) => void;
  /** Private request: only its poster and the team can read the thread. */
  isPrivate?: boolean;
}

/**
 * A reply in a thread the assistant just answered is meant for it: tag it so
 * the person doesn't have to type @assistant on every turn. Only when the
 * reply is straight to the assistant, or the assistant had the last word in
 * that thread, and nobody else is tagged.
 */
export function addressAssistantInThread(
  content: string,
  parent: { id: string; wallet_address?: string | null } | null | undefined,
  threads: FeatureRequestThread[] | undefined,
): string {
  const text = content.trim();
  if (!parent || !text || ASSISTANT_MENTION.test(text) || /(^|\s)@[a-zA-Z0-9_.-]{2,}/.test(text)) return content;
  if (isAssistantAddress(parent.wallet_address)) return `@assistant ${text}`;
  const thread = threads?.find((t) => t.comment.id === parent.id || t.replies.some((r) => r.id === parent.id));
  if (!thread) return content;
  const last = thread.replies.length ? thread.replies[thread.replies.length - 1] : thread.comment;
  return isAssistantAddress(last.wallet_address) ? `@assistant ${text}` : content;
}

export function FeatureRequestComments({
  featureRequestId,
  featureTitle,
  featureAuthorAddress,
  focusCommentId,
  scrollToComment,
  isPrivate = false,
}: FeatureRequestCommentsProps) {
  const { t } = useI18n();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const { tips, addTip } = useRequestCommentTips(featureRequestId, isPrivate);
  const [tipping, setTipping] = useState<FeatureRequestComment | null>(null);
  const [tipOpen, setTipOpen] = useState(false);
  const handleTip = (comment: FeatureRequestComment) => {
    if (!isAuthenticated) { openLoginModal(); return; }
    // Your own shows what came in; it has nobody to pay.
    if (comment.wallet_address.toLowerCase() === walletAddress?.toLowerCase()) {
      toast.info(t('tip.cannotTipSelf', "You can't tip yourself"));
      return;
    }
    setTipping(comment);
    setTipOpen(true);
  };

  const { data: allThreads, isLoading, isLoadingError, isFetching, refetch } = useFeatureRequestComments(featureRequestId, isPrivate);
  // Nobody reads a comment across a block. The team still sees every one.
  const blocked = useBlockedPeople();
  const everyone = !blocked.size || isFeatureStatusEditor(walletAddress);
  const threads = useMemo(() => {
    if (!allThreads || everyone) return allThreads;
    const open = (comment: { wallet_address: string }) => !blocked.has(comment.wallet_address.toLowerCase());
    return allThreads
      .filter((thread) => open(thread.comment))
      .map((thread) => ({ ...thread, replies: thread.replies.filter(open) }));
  }, [allThreads, blocked, everyone]);
  const submitComment = useSubmitComment();
  const editComment = useEditComment();
  const deleteComment = useDeleteComment();
  const reactToComment = useReactToComment();

  const labels = useMemo<ThreadedCommentsLabels>(() => ({
    addComment: t('features.addComment'),
    writeReply: t('features.writeReply'),
    reply: t('features.replyToComment'),
    replyingTo: (name) => t('features.replyingTo', { name }),
    edited: t('features.commentEdited'),
    empty: t('features.noComments'),
    showMoreReplies: (count) => (count === 1 ? t('features.showOneMoreReply') : t('features.showMoreReplies', { count })),
  }), [t]);

  // Same paperclip and GIFs a post comment has; files land in the board's own
  // bucket. The mic only dictates into the box here, it never sends audio.
  const media = useMemo(() => ({
    upload: (file: File) => {
      if (!walletAddress) return Promise.reject(new Error('Not signed in'));
      return uploadFeatureCommentMedia(file, walletAddress);
    },
  }), [walletAddress]);

  const permalink = useCallback(
    (commentId: string) => `${window.location.origin}/build?request=${featureRequestId}&comment=${commentId}`,
    [featureRequestId],
  );

  return (
    <>
    <ThreadedComments<FeatureRequestComment>
      tips={tips}
      onTip={handleTip}
      translateDraft
      dictate
      draftScope={`thread:featureRequestId:${featureRequestId}`}
      threads={threads}
      isLoading={isLoading}
      isError={isLoadingError}
      isFetching={isFetching}
      onRetry={() => { void refetch(); }}
      entityAuthorAddress={featureAuthorAddress}
      focusCommentId={focusCommentId}
      scrollToComment={scrollToComment}
      labels={labels}
      busy={reactToComment.isPending}
      submitting={submitComment.isPending}
      media={media}
      maxLength={FEATURE_COMMENT_MAX_LENGTH}
      maxImages={FEATURE_COMMENT_MAX_IMAGES}
      permalink={permalink}
      loadLikers={getFeatureCommentLikers}
      onSubmit={({ content, parent, media: attached }) =>
        submitComment.mutateAsync({
          featureRequestId,
          content: addressAssistantInThread(content, parent, threads),
          media: attached,
          parentId: parent?.id ?? null,
          featureTitle,
          isPrivate,
          featureAuthorAddress,
          parentAuthorAddress: parent?.wallet_address ?? null,
        })
      }
      onEdit={(comment, content) => editComment.mutateAsync({ commentId: comment.id, content, featureRequestId })}
      onDelete={(comment) => deleteComment.mutate({ commentId: comment.id, featureRequestId })}
      onReact={(comment, reaction) =>
        reactToComment.mutate({ commentId: comment.id, reaction, current: comment.myReaction, featureRequestId })
      }
    />
    <TipModalLazy
      open={tipOpen}
      onOpenChange={setTipOpen}
      requestCommentId={tipping?.id}
      creatorAddress={tipping?.wallet_address}
      creatorName={tipping ? personName({ username: tipping.username }) : undefined}
      onTipped={(amount) => { if (tipping) addTip(tipping.id, amount); }}
    />
    </>
  );
}
