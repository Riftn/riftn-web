/**
 * Meet people
 * ===========
 * New members and suggested people as one stack of cards. Swipe right (or the
 * right arrow) follows, left skips. Skipped people stay away for a month on
 * this device.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { toast } from 'sonner';

import { SEOHead } from '@/components/SEOHead';
import { BadgedName } from '@/components/app/BadgedName';
import { LadderAvatar } from '@/components/app/LadderAvatar';
import { LoadFailed } from '@/components/app/LoadFailed';
import { toAccount } from '@/components/app/NewMembersCarousel';
import { KitButton, PageBody, PageEmpty, PageIsland } from '@/components/app/page-kit/PageKit';
import { getDefaultBanner } from '@/components/app/profile/ProfileConstants';
import { useAuth } from '@/contexts/AuthContext';
import { toggleFollowFor, useFollowOverrides } from '@/hooks/use-follow';
import { useFollowStatuses } from '@/hooks/use-follow-status';
import { isWithinNewWindow, joinedAgoLabel, useNewMembers } from '@/hooks/use-new-members';
import { getRankedSuggestions } from '@/lib/api/dehub';
import { searchNFTs } from '@/lib/api/dehub/feed';
import { askSignIn } from '@/lib/ask-sign-in';
import { CachedPageActiveContext } from '@/contexts/CachedPageActiveContext';
import { buildCoverUrl, buildFeedImageUrls, buildImageUrl, deviceWidth } from '@/lib/media-url';
import { canShowOnCard, mixPeople, readSkips, saveSkips, swipeChoice, type MeetPerson } from '@/lib/meet-people';
import { personHandle, personName } from '@/lib/person-name';
import { profilePath } from '@/lib/profile-path';
import './meet-people.css';

type Choice = 'follow' | 'skip';

/** Up to three pictures from their newest posts. Paid and adult posts stay out. */
function usePostPictures(address: string) {
  return useQuery({
    queryKey: ['meet-people-posts', address],
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data: posts } = await searchNFTs({ creator_id: address, unit: 9 });
      const width = deviceWidth(280);
      return posts.flatMap((post: any) => {
        if (!canShowOnCard(post)) return [];
        const picture = buildFeedImageUrls(post.imageUrls?.slice(0, 1), width)?.[0] || buildImageUrl(post.tokenId, post.imageUrl, width);
        return picture ? [picture] : [];
      }).slice(0, 3) as string[];
    },
  });
}

function reasonFor(person: MeetPerson, t: (key: string, options?: any) => string): string | null {
  const { user, joinedAt } = person;
  if (joinedAt && isWithinNewWindow(joinedAt)) return t('meetPeople.joined', { defaultValue: 'Joined {{when}}', when: joinedAgoLabel(joinedAt) });
  if (user.followsYou || user.reason === 'follows_you') return t('copy.3457098e7042', { defaultValue: 'Follows you' });
  const known = (user.mutualConnections ?? []).slice(0, 2).map((friend) => personName(friend)).join(', ');
  if (known) return t('copy.fef6a1a97127', { defaultValue: 'Followed by {{value1}}', value1: known });
  if (user.reason === 'engagement_overlap') return t('meetPeople.sameTaste', { defaultValue: 'Likes the same posts as you' });
  return null;
}

function PersonCard({ person, top, onChoose, onOpen, throwTo }: {
  person: MeetPerson;
  top: boolean;
  /** False: the choice needs an account first, so the card comes back. */
  onChoose: (choice: Choice) => boolean;
  onOpen: () => void;
  /** Set by the buttons and arrow keys: the card leaves as if it was swiped. */
  throwTo: Choice | null;
}) {
  const { t } = useTranslation();
  const calm = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], calm ? [0, 0, 0] : [-9, 0, 9]);
  const followInk = useTransform(x, [30, 110], [0, 1]);
  const skipInk = useTransform(x, [-110, -30], [1, 0]);
  const dragged = useRef(false);
  const left = useRef(false);
  const { user } = person;
  const { data: pictures } = usePostPictures(user.address);
  const name = personName(user);
  const reason = reasonFor(person, t);
  const cover = user.coverImageUrl ? buildCoverUrl(user.address, user.coverImageUrl, deviceWidth(420)) : getDefaultBanner(user.address);

  const leave = useCallback((choice: Choice) => {
    if (left.current) return;
    left.current = true;
    const away = (choice === 'follow' ? 1 : -1) * (window.innerWidth / 2 + 320);
    animate(x, away, { duration: calm ? 0 : 0.26, ease: [0.45, 0, 0.6, 1], onComplete: () => {
      if (onChoose(choice)) return;
      left.current = false;
      animate(x, 0, { duration: calm ? 0 : 0.2 });
    } });
  }, [calm, onChoose, x]);

  useEffect(() => { if (top && throwTo) leave(throwTo); }, [top, throwTo, leave]);

  return (
    <motion.article
      data-meet-card
      className="meet-card absolute inset-0 flex touch-pan-y select-none flex-col overflow-hidden"
      style={{ x, rotate, zIndex: top ? 2 : 1 }}
      initial={false}
      animate={{ scale: top ? 1 : 0.96, y: top ? 0 : 10 }}
      transition={{ duration: 0.2 }}
      drag={top ? 'x' : false}
      dragSnapToOrigin
      dragElastic={1}
      onDragStart={() => { dragged.current = true; }}
      onDragEnd={(_, info) => {
        const choice = swipeChoice(info.offset.x, info.velocity.x);
        if (choice) leave(choice);
        setTimeout(() => { dragged.current = false; }, 0);
      }}
      onClick={() => { if (top && !dragged.current) onOpen(); }}
      aria-hidden={!top}
      {...(top ? {} : { inert: '' } as object)}
    >
      <div className="relative min-h-0 flex-1 overflow-hidden bg-zinc-800">
        {pictures?.length ? (
          <div className="grid h-full gap-0.5" style={{ gridTemplateColumns: `repeat(${pictures.length}, minmax(0, 1fr))` }}>
            {pictures.map((src) => <img key={src} src={src} alt="" draggable={false} className="h-full w-full object-cover" />)}
          </div>
        ) : <img src={cover} alt="" draggable={false} className="h-full w-full object-cover" />}
        <motion.span aria-hidden data-on-media style={{ opacity: followInk }} className="absolute left-4 top-4 rounded-lg bg-black/70 px-3 py-1.5 text-base font-semibold text-white">
          {t('meetPeople.follow', { defaultValue: 'Follow' })}
        </motion.span>
        <motion.span aria-hidden data-on-media style={{ opacity: skipInk }} className="absolute right-4 top-4 rounded-lg bg-black/70 px-3 py-1.5 text-base font-semibold text-white">
          {t('meetPeople.skip', { defaultValue: 'Skip' })}
        </motion.span>
      </div>
      <div className="flex items-center gap-3 p-4">
        <LadderAvatar address={user.address} avatar={user.avatarImageUrl || user.avatarUrl} name={name} size={56} className="h-14 w-14 shrink-0 rounded-2xl" fallbackClassName="text-lg font-semibold" />
        <div className="min-w-0 flex-1">
          <BadgedName address={user.address} badgeBalance={user.hideBadgeAndBalance ? 0 : user.badgeBalance} badgeLock={user.hideBadgeAndBalance ? null : user.badgeLock} username={user.username} className="truncate" wrapperClassName="max-w-full">
            <span className="text-base font-semibold text-white">{name}</span>
          </BadgedName>
          <p className="truncate text-sm text-zinc-400">{reason ?? personHandle(user)}</p>
        </div>
      </div>
      {user.aboutMe?.trim() && <p className="-mt-1 line-clamp-2 px-4 pb-4 text-sm leading-snug text-zinc-300">{user.aboutMe.trim()}</p>}
    </motion.article>
  );
}

export default function MeetPeoplePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, walletAddress } = useAuth();
  const active = useContext(CachedPageActiveContext);
  const followOverrides = useFollowOverrides();
  const [skips, setSkips] = useState(readSkips);
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const [thrown, setThrown] = useState<{ address: string; choice: Choice } | null>(null);

  const newcomers = useNewMembers(walletAddress);
  const suggested = useInfiniteQuery({
    queryKey: ['suggested-accounts', walletAddress, 'meet'],
    queryFn: ({ pageParam }) => getRankedSuggestions('active', pageParam, 10),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    initialPageParam: null as string | null,
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
  });

  const fresh = useMemo(() => (newcomers.data?.pages.flatMap((page) => page.items) ?? []).filter((member) => isWithinNewWindow(member.joinedAt)), [newcomers.data]);
  const statuses = useFollowStatuses(isAuthenticated ? fresh.map((member) => member.address) : []);

  const people = useMemo(() => {
    const line = mixPeople(
      fresh.filter((member) => {
        const status = statuses[member.address.toLowerCase()];
        return !status?.isFollowing && !status?.isFollowRequestPending;
      }).map((member) => ({ user: toAccount(member), joinedAt: member.joinedAt })),
      suggested.data?.pages.flatMap((page) => page.items) ?? [],
    );
    return line.filter(({ user }) => {
      const key = user.address.toLowerCase();
      return !done.has(key) && !skips[key] && !followOverrides.get(key);
    });
  }, [fresh, statuses, suggested.data, done, skips, followOverrides]);

  // Keep a few cards ahead.
  const { hasNextPage: moreSuggested, isFetchingNextPage: gettingSuggested, fetchNextPage: nextSuggested } = suggested;
  const oldest = newcomers.data?.pages.at(-1)?.items.at(-1);
  const moreFresh = newcomers.hasNextPage && (!oldest || isWithinNewWindow(oldest.joinedAt));
  const { isFetchingNextPage: gettingFresh, fetchNextPage: nextFresh } = newcomers;
  useEffect(() => {
    if (people.length >= 5) return;
    if (moreSuggested && !gettingSuggested) void nextSuggested();
    if (moreFresh && !gettingFresh) void nextFresh();
  }, [people.length, moreSuggested, gettingSuggested, nextSuggested, moreFresh, gettingFresh, nextFresh]);

  const choose = useCallback((person: MeetPerson, choice: Choice): boolean => {
    const { user } = person;
    const key = user.address.toLowerCase();
    setThrown(null);
    if (choice === 'follow' && !isAuthenticated) {
      askSignIn({ path: '/meet' });
      return false;
    }
    setDone((before) => new Set(before).add(key));
    if (choice === 'skip') {
      setSkips((before) => {
        const next = { ...before, [key]: Date.now() };
        saveSkips(next);
        return next;
      });
      return true;
    }
    void toggleFollowFor(queryClient, user.address, false, {
      name: personName(user),
      silent: true,
      retries: 3,
      onError: () => {
        setDone((before) => { const next = new Set(before); next.delete(key); return next; });
        toast.error(t('copy.f5a7643bdaac', { defaultValue: "Couldn't follow user" }), { id: `follow-retry-${key}`, description: personName(user) });
      },
    });
    return true;
  }, [isAuthenticated, queryClient, t]);

  const first = people[0];
  const press = useCallback((choice: Choice) => {
    if (first) setThrown({ address: first.user.address, choice });
  }, [first]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]')) return;
      if (event.key === 'ArrowRight') press('follow');
      else if (event.key === 'ArrowLeft') press('skip');
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, press]);

  const waiting = newcomers.isLoading || suggested.isLoading || gettingFresh || gettingSuggested;
  const failed = newcomers.isLoadingError && (suggested.isLoadingError || !isAuthenticated);
  const skipped = Object.keys(skips).length > 0;

  return (
    <div>
      <SEOHead
        title={t('meetPeople.seoTitle', { defaultValue: 'Meet people and new members on Riftn' })}
        description={t('meetPeople.seoDescription', { defaultValue: 'Say hello to new members and find people who like what you like. Swipe right to follow, left to skip.' })}
        url="https://riftn.com/meet"
      />
      <PageIsland className="mx-auto max-w-md" icon="communities" back backFallback="/app/explore" title={t('meetPeople.title', { defaultValue: 'Meet people' })} />
      <PageBody className="mx-auto max-w-md">
        {first ? (
          <div data-no-swipe className="mx-auto max-w-[440px] pt-2">
            <div className="relative h-[min(560px,calc(100dvh-270px))] min-h-[320px]">
              {people.slice(0, 2).reverse().map((person) => {
                  const top = person === first;
                  return (
                    <PersonCard
                      key={person.user.address}
                      person={person}
                      top={top}
                      throwTo={top && thrown?.address === person.user.address ? thrown.choice : null}
                      onChoose={(choice) => choose(person, choice)}
                      onOpen={() => navigate(profilePath((!person.joinedAt && person.user.username) || person.user.address))}
                    />
                  );
                })}
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <KitButton variant="quiet" onClick={() => press('skip')}>{t('meetPeople.skip', { defaultValue: 'Skip' })}</KitButton>
              <KitButton onClick={() => press('follow')}>{t('meetPeople.follow', { defaultValue: 'Follow' })}</KitButton>
            </div>
          </div>
        ) : waiting ? (
          <div aria-busy="true" className="mx-auto mt-2 max-w-[440px] h-[min(560px,calc(100dvh-270px))] min-h-[320px] theme-skeleton rounded-2xl" />
        ) : failed ? (
          <LoadFailed icon="communities" size="section" onRetry={() => { void newcomers.refetch(); if (isAuthenticated) void suggested.refetch(); }} />
        ) : (
          <PageEmpty
            icon="communities"
            title={t('meetPeople.done', { defaultValue: 'You have met everyone for now' })}
            action={skipped ? <KitButton onClick={() => { saveSkips({}); setSkips({}); setDone(new Set()); }}>{t('meetPeople.again', { defaultValue: 'Show skipped people' })}</KitButton> : undefined}
          />
        )}
      </PageBody>
    </div>
  );
}
