/**
 * Drafts and Scheduled: two tabs that only exist on your own profile.
 *
 * Neither list is new data. Drafts are the composer's own saved drafts (this
 * browser's copy plus the post_drafts rows, which RLS only ever returns for
 * the signed-in wallet). Scheduled is GET /api/scheduled_posts, which reads
 * the caller from the token, the same list as the Planned page. Both panels
 * also refuse to show anything unless the profile is the signed-in account.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isTomorrow } from 'date-fns';
import { toast } from 'sonner';
import Pencil from '@/components/ui/cut-icons/edit';
import Clock from '@/components/ui/cut-icons/clock';
import ImageIcon from '@/components/ui/cut-icons/images';
import VideoIcon from '@/components/ui/cut-icons/video';
import MicIcon from '@/components/ui/cut-icons/mic';
import { Loader2 } from 'lucide-react';
import { AppState } from '@/components/app/AppState';
import { EditPostModal } from '@/components/app/modals/EditPostModal';
import { useAuth } from '@/contexts/AuthContext';
import { useAccountDraftKey } from '@/hooks/use-draft-state';
import { useGlobalDropZone } from '@/hooks/use-global-drop-zone';
import { getMediaUrl } from '@/lib/api/dehub/core';
import { getNFTInfo } from '@/lib/api/dehub';
import { deletePost } from '@/lib/api/dehub/content';
import { getMyScheduledPosts, moveScheduledPost, type ScheduledPost } from '@/lib/api/dehub/scheduled';
import { countdownParts, useMinuteTick } from '@/lib/schedule/countdown';
import { ScheduleSheet } from '@/features/post/components/ScheduleSheet';
import type { Draft } from '@/features/post/components/DraftsSheet';
import { DRAFTS_STORAGE_KEY, loadDraftsFromDb, loadDraftsLocal } from '@/features/post/lib/saved-drafts';
import { requestOpenDraft } from '@/features/post/lib/open-draft';

/** True only when the profile on screen is the signed-in account. */
function useIsOwner(profileAddress: string, isOwnProfile: boolean): string | null {
  const { walletAddress } = useAuth();
  const me = walletAddress?.toLowerCase() || null;
  return isOwnProfile && me && profileAddress && profileAddress.toLowerCase() === me ? me : null;
}

function OnlyYouNote() {
  const { t } = useTranslation();
  return (
    <p className="px-1 pb-1 text-[12px] text-white/55">
      {t('profile.ownerQueue.onlyYou', { defaultValue: 'Only you can see this' })}
    </p>
  );
}

function PanelLoading() {
  return (
    <div className="flex items-center justify-center py-10">
      <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
    </div>
  );
}

const ROW = 'flex gap-3 rounded-xl border border-white/[0.12] bg-white/[0.03] p-3';
const THUMB = 'flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white/[0.06]';

// ============================================================================
// Drafts
// ============================================================================

function draftTitle(draft: Draft): string {
  const fromTitle = draft.articleTitle || draft.payload?.titleText || '';
  if (fromTitle.trim()) return fromTitle.trim();
  return draft.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Your saved drafts, for the Drafts tab and its count. Off for anyone else. */
export function useMyDrafts(enabled: boolean) {
  const { walletAddress } = useAuth();
  const owner = enabled ? walletAddress?.toLowerCase() || null : null;
  const draftsKey = useAccountDraftKey(DRAFTS_STORAGE_KEY);

  return useQuery({
    queryKey: ['my-post-drafts', owner, draftsKey],
    enabled: !!owner,
    staleTime: 0,
    queryFn: async () => {
      const local = loadDraftsLocal(draftsKey);
      const remote = owner ? await loadDraftsFromDb(owner) : [];
      // Same fold as the composer: the server's drafts plus anything only
      // this browser has (saved signed out or offline), newest first.
      const seen = new Set(remote.map((d) => d.id));
      return [...remote, ...local.filter((d) => !seen.has(d.id))]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 10);
    },
  });
}

/** Your posts still waiting to go out; the same query as the Planned page. */
export function useMyScheduledPosts(enabled: boolean) {
  const { walletAddress } = useAuth();
  return useQuery({
    queryKey: ['planned-posts', walletAddress],
    queryFn: getMyScheduledPosts,
    enabled: enabled && !!walletAddress,
    staleTime: 15_000,
  });
}

export function DraftsTabPanel({ profileAddress, isOwnProfile }: { profileAddress: string; isOwnProfile: boolean }) {
  const { t, i18n } = useTranslation();
  const owner = useIsOwner(profileAddress, isOwnProfile);
  const { openPostModal, isPostModalOpen } = useGlobalDropZone();
  const drafts = useMyDrafts(!!owner);
  const queryClient = useQueryClient();

  // Closing the composer may have saved, updated or posted a draft.
  const wasOpen = useRef(isPostModalOpen);
  useEffect(() => {
    if (wasOpen.current && !isPostModalOpen) void queryClient.invalidateQueries({ queryKey: ['my-post-drafts'] });
    wasOpen.current = isPostModalOpen;
  }, [isPostModalOpen, queryClient]);

  const savedAt = (date: Date) =>
    Number.isNaN(date?.getTime?.()) ? '' : new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(date);

  if (!owner) return null;
  if (drafts.isLoading) return <PanelLoading />;

  const list = drafts.data || [];
  if (!list.length) {
    return (
      <AppState
        icon="posts"
        title={t('drafts.emptyTitle', { defaultValue: 'No drafts yet' })}
        description={t('profile.ownerQueue.draftsEmpty', { defaultValue: 'Posts you save for later wait here. Only you can see them.' })}
        size="section"
      />
    );
  }

  const open = (draft: Draft) => {
    requestOpenDraft(draft);
    openPostModal();
  };

  return (
    <div className="space-y-3" data-profile-owner-tab="drafts">
      <OnlyYouNote />
      {list.map((draft) => {
        const title = draftTitle(draft) || t('drafts.noText', { defaultValue: 'No text' });
        const when = savedAt(draft.createdAt);
        return (
          <div key={draft.id} className={ROW} data-profile-draft-row>
            <div className={THUMB}>
              {draft.hasVideo ? (
                <VideoIcon className="h-5 w-5 text-white/60" />
              ) : draft.hasImage ? (
                <ImageIcon className="h-5 w-5 text-white/60" />
              ) : draft.hasAudio ? (
                <MicIcon className="h-5 w-5 text-white/60" />
              ) : (
                <Pencil className="h-5 w-5 text-white/60" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 break-words text-[14px] font-semibold leading-snug text-white">{title}</p>
              {when && (
                <p className="mt-0.5 truncate text-[12px] text-white/55">
                  {t('profile.ownerQueue.savedAt', { defaultValue: 'Saved {{when}}', when })}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-kit-chip onClick={() => open(draft)} className="!h-8 !px-3 !text-[12px]">
                  {t('profile.ownerQueue.keepEditing', { defaultValue: 'Keep editing' })}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// Scheduled
// ============================================================================

export function ScheduledTabPanel({ profileAddress, isOwnProfile }: { profileAddress: string; isOwnProfile: boolean }) {
  const { t } = useTranslation();
  const owner = useIsOwner(profileAddress, isOwnProfile);
  const queryClient = useQueryClient();
  const now = useMinuteTick();
  const [moving, setMoving] = useState<ScheduledPost | null>(null);
  const [editing, setEditing] = useState<ScheduledPost | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  // Same key as the Planned page, so a change on either shows on both.
  const posts = useMyScheduledPosts(!!owner);

  const list = useMemo(
    () => (posts.data || [])
      .filter((p) => !Number.isNaN(new Date(p.scheduledAt).getTime()))
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [posts.data],
  );

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['planned-posts'] });

  const run = async (post: ScheduledPost, job: () => Promise<unknown>, done?: string) => {
    if (busy != null) return;
    setBusy(post.tokenId);
    try {
      await job();
      if (done) toast.success(done);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : t('planned.moveFailed', { defaultValue: 'Could not move it. Try again.' }));
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  const cancel = (post: ScheduledPost) => {
    if (confirming !== post.tokenId) {
      setConfirming(post.tokenId);
      return;
    }
    void run(post, () => deletePost(post.tokenId), t('planned.cancelled', { defaultValue: 'Cancelled' }));
  };

  if (!owner) return null;
  if (posts.isLoading) return <PanelLoading />;

  if (!list.length) {
    return (
      <AppState
        icon="events"
        title={t('profile.ownerQueue.scheduledEmptyTitle', { defaultValue: 'Nothing scheduled' })}
        description={t('profile.ownerQueue.scheduledEmpty', { defaultValue: 'Schedule a post while making it and it waits here until it goes out. Only you can see it.' })}
        size="section"
      />
    );
  }

  return (
    <>
    <div className="space-y-3" data-profile-owner-tab="scheduled">
      <OnlyYouNote />
      {list.map((post) => {
        const at = new Date(post.scheduledAt);
        const image = getMediaUrl(post.imageUrls?.[0] || post.imageUrl);
        const countdown = countdownParts(at, now);
        const day = isToday(at)
          ? t('whenSheet.today', { defaultValue: 'Today' })
          : isTomorrow(at)
            ? t('whenSheet.tomorrow', { defaultValue: 'Tomorrow' })
            : format(at, 'EEE d MMM');
        const isBusy = busy === post.tokenId;
        return (
          <div key={post.tokenId} className={ROW} data-profile-scheduled-row>
            <div className={THUMB}>
              {image ? (
                <img src={image} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <Clock className="h-5 w-5 text-white/60" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-white">
                {post.name || post.description || t('planned.untitledPost', { defaultValue: 'Post' })}
              </p>
              <p className="mt-0.5 truncate text-[12px] text-white/55">
                {day} · {format(at, 'h:mm a')}
                {countdown && ` · ${t('whenSheet.startsIn', { defaultValue: 'Starts in {{time}}', time: countdown })}`}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" data-kit-chip disabled={isBusy} onClick={() => setEditing(post)} className="!h-8 !px-3 !text-[12px]">
                  {t('common.edit', { defaultValue: 'Edit' })}
                </button>
                <button type="button" data-kit-chip disabled={isBusy} onClick={() => setMoving(post)} className="!h-8 !px-3 !text-[12px]">
                  {t('planned.move', { defaultValue: 'Move' })}
                </button>
                <button
                  type="button"
                  data-kit-chip
                  data-active={confirming === post.tokenId ? 'true' : undefined}
                  disabled={isBusy}
                  onClick={() => cancel(post)}
                  onBlur={() => setConfirming((c) => (c === post.tokenId ? null : c))}
                  className="!h-8 !px-3 !text-[12px]"
                >
                  {confirming === post.tokenId
                    ? t('planned.confirmCancel', { defaultValue: 'Tap again to cancel' })
                    : t('planned.cancel', { defaultValue: 'Cancel' })}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>

      <ScheduleSheet
        isOpen={!!moving}
        onClose={() => setMoving(null)}
        scheduledDate={moving ? new Date(moving.scheduledAt) : null}
        kind="post"
        minimumMinutes={0}
        moving
        onSchedule={(date) => {
          const post = moving;
          setMoving(null);
          if (post && date) {
            void run(post, () => moveScheduledPost(post.tokenId, date), t('planned.moved', {
              defaultValue: 'Moved to {{when}}',
              when: format(date, 'EEE d MMM, h:mm a'),
            }));
          }
        }}
      />

      {editing && (
        <ScheduledPostEditor
          key={editing.tokenId}
          post={editing}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}
    </>
  );
}

/**
 * The ordinary edit sheet, filled from the post itself: the scheduled list
 * only carries a title and text, and the sheet shows (and compares against)
 * every setting, so it waits for the full post before it opens.
 */
function ScheduledPostEditor({ post, onClose, onSaved }: { post: ScheduledPost; onClose: () => void; onSaved: () => void }) {
  const info = useQuery({
    queryKey: ['scheduled-post-info', post.tokenId],
    queryFn: () => getNFTInfo(String(post.tokenId)),
    staleTime: 0,
  });
  useEffect(() => {
    if (info.isError) onClose();
  }, [info.isError, onClose]);
  const nft = info.data as any;
  if (!nft) return null;
  return (
    <EditPostModal
      open
      onOpenChange={(open) => { if (!open) onClose(); }}
      tokenId={post.tokenId}
      canReplaceVideo={nft.postType === 'video'}
      currentTitle={nft.title || nft.name || ''}
      currentDescription={nft.description || ''}
      currentCategories={Array.isArray(nft.category) ? nft.category : nft.category ? [nft.category] : []}
      currentContentRating={nft.contentRating}
      currentSpoilerText={nft.spoilerText}
      currentQuotePolicy={nft.quotePolicy}
      currentLicense={nft.license}
      currentReplyPolicy={nft.replyPolicy}
      currentVisibility={nft.justMe ? 'self' : nft.visibility}
      currentForKids={nft.forKids}
      currentShopLinks={nft.shopLinks}
      onSuccess={() => { onClose(); onSaved(); }}
    />
  );
}
