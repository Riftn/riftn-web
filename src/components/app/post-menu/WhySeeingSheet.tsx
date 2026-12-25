/**
 * "Why am I seeing this?" sheet for a post: the main reasons it is in your
 * feed (lib/why-seeing), with quick controls under them. The controls reuse
 * the signals the app already sends: tag follows for More like this, Not
 * interested for Fewer like this, and Not interested on the topic plus a
 * hidden muted word for Mute topic. Every one has Undo in its toast.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import Superpowers from '@/components/ui/cut-icons/superpowers';
import Profile from '@/components/ui/cut-icons/profile';
import Topics from '@/components/ui/cut-icons/topics';
import Trending from '@/components/ui/cut-icons/trending';
import Growing from '@/components/ui/cut-icons/growing';
import Clock from '@/components/ui/cut-icons/clock';
import World from '@/components/ui/cut-icons/world';
import Add from '@/components/ui/cut-icons/add';
import Minus from '@/components/ui/cut-icons/minus';
import VolumeX from '@/components/ui/cut-icons/mute';
import { useAuth } from '@/contexts/AuthContext';
import { useFollow } from '@/hooks/use-follow';
import { setNotInterested, useNotInterested } from '@/hooks/use-not-interested';
import { KEYWORD_FILTERS_QUERY_KEY } from '@/hooks/use-keyword-filters';
import { isFollowing as checkIsFollowing } from '@/lib/api/dehub';
import { closeWhySeeing, useWhySeeingState, type WhySeeingOpen } from '@/lib/post-menu';
import { postTopics, whyReasons, type WhyReason, type WhyReasonKey, type WhySignals } from '@/lib/why-seeing';

const FOLLOWED_TAGS_QUERY_KEY = ['followed-tags'] as const;

const ICONS: Record<WhyReasonKey, ReactNode> = {
  boosted: <Superpowers className="h-5 w-5 shrink-0" />,
  following: <Profile className="h-5 w-5 shrink-0" />,
  followedTag: <Topics className="h-5 w-5 shrink-0" />,
  topic: <Topics className="h-5 w-5 shrink-0" />,
  popular: <Trending className="h-5 w-5 shrink-0" />,
  newCreator: <Growing className="h-5 w-5 shrink-0" />,
  recent: <Clock className="h-5 w-5 shrink-0" />,
  discover: <World className="h-5 w-5 shrink-0" />,
};

const ROW = 'flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white transition-colors [@media(hover:hover)]:hover:bg-white/10 disabled:opacity-45';

export interface WhySeeingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tokenId: number;
  authorId?: string | null;
  /** "@handle" or the display name. */
  authorLabel?: string | null;
  text?: string | null;
  signals?: WhySignals | null;
  /** Whether the viewer follows the author; looked up when not given. */
  following?: boolean | null;
}

export function WhySeeingSheet({ open, onOpenChange, tokenId, authorId, authorLabel, text, signals, following: given }: WhySeeingSheetProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { isAuthenticated, openLoginModal } = useAuth();
  const notInterested = useNotInterested();
  const { isFollowing: followOverride, toggleFollow } = useFollow(authorId);
  const [looked, setLooked] = useState<boolean | null>(null);
  useEffect(() => {
    if (!open || !isAuthenticated || !authorId || given != null || followOverride !== undefined || looked !== null) return;
    let cancelled = false;
    checkIsFollowing(authorId).then((res) => { if (!cancelled) setLooked(res); }).catch(() => {});
    return () => { cancelled = true; };
  }, [open, isAuthenticated, authorId, given, followOverride, looked]);
  const following = followOverride ?? given ?? looked;
  const [busy, setBusy] = useState<null | 'more' | 'fewer' | 'mute'>(null);

  const { data: followedTags = [] } = useQuery({
    queryKey: FOLLOWED_TAGS_QUERY_KEY,
    queryFn: async () => (await import('@/lib/api/dehub/followed-tags')).getFollowedTags(),
    enabled: open && isAuthenticated,
    staleTime: 5 * 60 * 1000,
  });

  const topics = useMemo(() => postTopics(text, signals?.categories), [text, signals?.categories]);
  const reasons = useMemo(
    () => whyReasons({ signals, topics, followedTags, followingAuthor: following, authorName: authorLabel }),
    [signals, topics, followedTags, following, authorLabel],
  );
  const newTopic = topics.find((topic) => !followedTags.includes(topic));
  const topic = topics[0];

  const reasonText = (r: WhyReason) => {
    switch (r.key) {
      case 'boosted': return t('whySeeing.reasonBoosted');
      case 'following': return t('whySeeing.reasonFollowing', { name: r.value ?? '' });
      case 'followedTag': return t('whySeeing.reasonFollowedTag', { topic: r.value });
      case 'topic': return t('whySeeing.reasonTopic', { topic: r.value });
      case 'popular': return t('whySeeing.reasonPopular');
      case 'newCreator': return t('whySeeing.reasonNewCreator');
      case 'recent': return t('whySeeing.reasonRecent');
      default: return t('whySeeing.reasonDiscover');
    }
  };

  const needLogin = useCallback(() => {
    if (isAuthenticated) return false;
    openLoginModal();
    return true;
  }, [isAuthenticated, openLoginModal]);

  const lighterFeeds = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['unified-feed'], refetchType: 'none' });
    queryClient.invalidateQueries({ queryKey: ['dehub-feed'], refetchType: 'none' });
  }, [queryClient]);

  const moreLikeThis = useCallback(async () => {
    if (needLogin()) return;
    if (newTopic) {
      setBusy('more');
      try {
        const api = await import('@/lib/api/dehub/followed-tags');
        await api.followTag(newTopic);
        queryClient.setQueryData<string[]>(FOLLOWED_TAGS_QUERY_KEY, (old) => [...(old ?? []), newTopic]);
        lighterFeeds();
        onOpenChange(false);
        toast.success(t('whySeeing.moreDone', { topic: `#${newTopic}` }), {
          action: {
            label: t('common.undo', 'Undo'),
            onClick: () => {
              void api.unfollowTag(newTopic)
                .then(() => {
                  queryClient.setQueryData<string[]>(FOLLOWED_TAGS_QUERY_KEY, (old) => (old ?? []).filter((x) => x !== newTopic));
                  lighterFeeds();
                })
                .catch(() => toast.error(t('common.tryAgain', 'Try again')));
            },
          },
        });
      } catch {
        toast.error(t('common.tryAgain', 'Try again'));
      } finally {
        setBusy(null);
      }
      return;
    }
    if (following === false && authorId) {
      onOpenChange(false);
      void toggleFollow(false, { name: authorLabel || undefined });
    }
  }, [needLogin, newTopic, following, authorId, authorLabel, toggleFollow, queryClient, lighterFeeds, onOpenChange, t]);

  const fewerLikeThis = useCallback(async () => {
    if (needLogin() || !(tokenId > 0)) return;
    setBusy('fewer');
    const res = await notInterested.mark(tokenId);
    setBusy(null);
    if (!res) return;
    onOpenChange(false);
    void notInterested.choose(tokenId, { scope: 'post' });
  }, [needLogin, tokenId, notInterested, onOpenChange]);

  const muteTopic = useCallback(async () => {
    if (needLogin() || !(tokenId > 0) || !topic) return;
    setBusy('mute');
    const res = await notInterested.mark(tokenId);
    if (!res) { setBusy(null); return; }
    let filterId: string | null = null;
    try {
      await setNotInterested(tokenId, false, { scope: 'topic', topic });
      const filters = await import('@/lib/api/dehub/keyword-filters');
      const filter = await filters.createKeywordFilter({ phrase: `#${topic}`, wholeWord: true, action: 'hide', contexts: ['home', 'public'], expiresIn: null });
      filterId = filter?.id ?? null;
      queryClient.invalidateQueries({ queryKey: KEYWORD_FILTERS_QUERY_KEY });
    } catch {
      // The post is already out of the feed; the topic part can be retried.
      setBusy(null);
      toast.error(t('common.tryAgain', 'Try again'));
      return;
    }
    setBusy(null);
    lighterFeeds();
    onOpenChange(false);
    toast.success(t('whySeeing.muteDone', { topic: `#${topic}` }), {
      action: {
        label: t('common.undo', 'Undo'),
        onClick: () => {
          void (async () => {
            const filters = await import('@/lib/api/dehub/keyword-filters');
            await Promise.all([
              filterId ? filters.deleteKeywordFilter(filterId) : Promise.resolve(),
              setNotInterested(tokenId, true),
            ]);
            queryClient.invalidateQueries({ queryKey: KEYWORD_FILTERS_QUERY_KEY });
            queryClient.invalidateQueries({ queryKey: ['unified-feed'] });
            queryClient.invalidateQueries({ queryKey: ['dehub-feed'] });
          })().catch(() => toast.error(t('common.tryAgain', 'Try again')));
        },
      },
    });
  }, [needLogin, tokenId, topic, notInterested, queryClient, lighterFeeds, onOpenChange, t]);

  const canMore = !!newTopic || (following === false && !!authorId);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      {open && (
        <DrawerContent scrollable column glass className="px-4 pb-6" data-why-seeing-sheet>
          <DrawerHeader className="pb-2">
            <DrawerTitle className="text-lg text-white">{t('whySeeing.title')}</DrawerTitle>
            <DrawerDescription className="text-[13px] text-white/70">{t('whySeeing.subtitle')}</DrawerDescription>
          </DrawerHeader>

          <ul className="flex flex-col gap-1">
            {reasons.map((r) => (
              <li key={r.key} className="flex items-center gap-3 px-4 py-2.5 text-[14px] leading-snug text-white">
                {ICONS[r.key]}
                <span className="min-w-0">{reasonText(r)}</span>
              </li>
            ))}
          </ul>

          <div className="mx-4 my-2 h-px bg-white/10" />
          <p className="px-4 pb-1 text-[12px] font-semibold text-white/70">{t('whySeeing.tuneTitle')}</p>

          <div className="flex flex-col gap-1">
            {canMore && (
              <button type="button" className={ROW} disabled={busy !== null} onClick={() => { void moreLikeThis(); }}>
                <Add className="h-5 w-5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t('whySeeing.more')}</span>
                  <span className="block text-[12px] text-white/70">
                    {newTopic ? t('whySeeing.moreTopicHint', { topic: `#${newTopic}` }) : t('whySeeing.moreCreatorHint', { name: authorLabel || '' })}
                  </span>
                </span>
              </button>
            )}
            {tokenId > 0 && (
              <button type="button" className={ROW} disabled={busy !== null} onClick={() => { void fewerLikeThis(); }}>
                <Minus className="h-5 w-5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t('whySeeing.fewer')}</span>
                  <span className="block text-[12px] text-white/70">{t('whySeeing.fewerHint')}</span>
                </span>
              </button>
            )}
            {tokenId > 0 && !!topic && (
              <button type="button" className={ROW} disabled={busy !== null} onClick={() => { void muteTopic(); }}>
                <VolumeX className="h-5 w-5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium">{t('whySeeing.mute', { topic: `#${topic}` })}</span>
                  <span className="block text-[12px] text-white/70">{t('whySeeing.muteHint')}</span>
                </span>
              </button>
            )}
          </div>
        </DrawerContent>
      )}
    </Drawer>
  );
}

/** The one sheet for every opener (lib/post-menu openWhySeeing). */
export default function WhySeeingHost() {
  const state = useWhySeeingState();
  // The last post it opened on stays rendered while the sheet slides away.
  const [last, setLast] = useState<WhySeeingOpen | null>(null);
  useEffect(() => { if (state) setLast(state); }, [state]);
  const shown = state ?? last;
  if (!shown) return null;
  const { target } = shown;
  return (
    <WhySeeingSheet
      key={shown.seq}
      open={!!state}
      onOpenChange={(o) => { if (!o) closeWhySeeing(); }}
      tokenId={parseInt(target.id, 10) || 0}
      authorId={target.authorId}
      authorLabel={target.authorHandle ? `@${target.authorHandle.replace(/^@/, '')}` : target.authorName}
      text={target.text}
      signals={target.why}
      following={shown.following}
    />
  );
}
