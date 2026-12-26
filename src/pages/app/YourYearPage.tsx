/**
 * /<link>/2026wrapup: someone's year, in the story viewer.
 *
 * Only its owner can open it: the hours and people in it are nobody else's
 * business. The link is a random code, so it can't be worked out from a name;
 * your own username still opens it and turns into the code. Anybody else sees a
 * page that names nobody, whether the link exists or not. A page leaves only as a picture or in a video they looked at
 * first, in a post or a story they send themselves. Closing it lands on their
 * profile.
 */
import { useNameBadgeUrl } from '@/hooks/use-name-badge-url';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { KitButton, PageBody, PageEmpty, PageIsland, PageRowsLoading, PageSection } from '@/components/app/page-kit/PageKit';
import { loadYearViewer } from '@/components/app/stories/lazy-viewer';
import { StoryOpening } from '@/components/app/stories/StoryLoading';
import { prepareYearSlide, saveYearCard, yearThumb } from '@/components/app/stories/year/year-card';
import { yearEntry, yearFaces, yearSlides, type YearSlide } from '@/components/app/stories/year/year';
import { useBadgeTierLabel } from '@/i18n/badge-tier-label';
import { badgeUrls } from '@/hooks/use-badge-balance';
import { useAuth } from '@/contexts/AuthContext';
import { findAffiliateCode } from '@/lib/affiliate';
import { getAuthToken } from '@/lib/api/dehub/core';
import { getYearNumbers, getYearRows, shareYearLink } from '@/lib/api/dehub/your-year';
import { buildInviteUrl } from '@/lib/inviteLink';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { getBadgeName } from '@/lib/staking-badges';
import { isWrapUpCode, WRAP_YEAR, wrapUpPath } from '@/lib/year-wrap';
import { canFilm } from '@/components/app/stories/year/year-film-picks';
import { appTakesFilms, filmToApp, pictureToApp, tellApp, yearInApp } from '@/components/app/stories/year/year-app';
import { useStoriesStore } from '@/store/storiesStore';

const PostModal = lazy(() => import('@/features/post').then(m => ({ default: m.PostModal })));

const YEAR = WRAP_YEAR;
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

async function load(me: string) {
  const numbers = getYearNumbers(YEAR, timeZone());
  const [year, rows, code, badges] = await Promise.all([
    numbers, getYearRows(me, YEAR), findAffiliateCode(me).catch(() => null),
    numbers.then(data => badgeUrls(yearFaces(data))).catch(() => ({})),
  ]);
  return { data: { ...year, ...rows }, code: code?.code ?? null, badges };
}

/** A member's year and what shows it are asked for with this page's code, before the app has drawn anything. */
let early: { me: string; year: ReturnType<typeof load>; here?: Awaited<ReturnType<typeof load>>; at?: number } | null = null;
let viewerHere = false;
/** The start waits a moment for this (preloadAppPage), so the year opens with the app's first drawing instead of after it. */
export let yearHere: Promise<unknown> | undefined;
if (getAuthToken()) {
  const viewer = loadYearViewer().then(() => { viewerHere = true; });
  const me = localStorage.getItem('dehub_wallet')?.toLowerCase();
  if (me) {
    const mine: NonNullable<typeof early> = early = { me, year: load(me) };
    // Asked for again by the page, which has a way to say that it failed.
    yearHere = Promise.all([viewer, mine.year.then(data => { mine.here = data; mine.at = Date.now(); }, () => { early = null; })]);
  }
}

export default function YourYearPage() {
  const { username = '' } = useParams();
  const handle = username.replace(/^@/, '');
  const { t, i18n } = useTranslation();
  const tierLabel = useBadgeTierLabel();
  const navigate = useNavigate();
  const { user, walletAddress, isLoading: authLoading, connect } = useAuth();
  const me = walletAddress?.toLowerCase() ?? null;
  const named = !!me && (handle.toLowerCase() === user?.username?.toLowerCase() || handle.toLowerCase() === me);
  const coded = !named && isWrapUpCode(handle);
  const waiting = authLoading || (!!me && !user);

  const year = useQuery({
    queryKey: ['your-year', YEAR, me],
    enabled: !!me && (named || coded),
    staleTime: 10 * 60_000,
    // Here before the page is: it opens with its first drawing, not three later.
    initialData: () => (early?.me === me ? early.here : undefined),
    initialDataUpdatedAt: () => early?.at,
    queryFn: () => {
      const held = early?.me === me && !early!.here ? early!.year : null;
      early = null;
      return held ?? load(me!);
    },
  });
  // Only ever your own year is asked for, so a code is yours when it is the one that came with it.
  const link = year.data?.data.link ?? null;
  const own = named || (coded && link === handle);
  const profile = `/${user?.username || me || ''}`;
  const moving = named && !!link && !yearInApp();
  useEffect(() => {
    if (moving) navigate(wrapUpPath(link!), { replace: true });
  }, [moving, link, navigate]);

  const name = user ? personName(user) : '';
  const badge = useNameBadgeUrl({ address: me, hidden: user?.hideBadgeAndBalance === true, badgeBalance: user?.badgeBalance, badgeLock: user?.badgeLock, username: user?.username });
  const face = (me && (user?.avatarImageUrl ? buildAvatarUrl(me, user.avatarImageUrl) : buildAvatarCdnFallbackUrl(me))) || null;
  const slides = useMemo(() => {
    if (!own || !year.data || !user) return null;
    const invite = year.data.code ? buildInviteUrl('https://riftn.com', year.data.code, name) : `https://riftn.com/${user.username || me}`;
    return yearSlides(year.data.data, {
      tier: getBadgeName(user.badgeBalance, user.username, { lock: user.badgeLock }),
      hideBadge: user.hideBadgeAndBalance === true,
      invite,
    }, year.data.badges);
  }, [own, year.data, user, name, me]);

  const author = useMemo(() => ({ address: me ?? '', username: user?.username ?? null, displayName: user?.displayName ?? null, avatarImageUrl: user?.avatarImageUrl ?? null }), [me, user]);

  const openViewer = useStoriesStore(s => s.openViewer);
  const closeViewer = useStoriesStore(s => s.closeViewer);
  const openPhotoMoment = useStoriesStore(s => s.openPhotoMoment);
  const viewer = useStoriesStore(s => s.viewer);
  const creator = useStoriesStore(s => s.creator);
  const queryClient = useQueryClient();
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState(viewerHere);
  useEffect(() => { if (me) void loadYearViewer().then(() => setLoaded(true)); }, [me]);
  /** The page they were on when a picture went to the composer or the story maker, to come back to. */
  const [sending, setSending] = useState<{ page: number; files: FileList | null } | null>(null);
  const startAt = useRef(0);
  const leaving = useRef(false);
  const linkShown = useRef(false);
  useEffect(() => { linkShown.current = year.data?.data.shared === true; }, [year.data]);

  useEffect(() => {
    if (!slides || !loaded || opened || sending || !me || moving) return;
    const frame = { t, locale: i18n.language || 'en', year: String(YEAR), name, badge, face, tier: tierLabel };
    const picture = (slide: YearSlide) => prepareYearSlide(slide, frame);
    const toApp = (what: 'post' | 'story' | 'save', file: File, seconds?: number) => (file.type.startsWith('video/') ? filmToApp(what, file, seconds) : pictureToApp(what, file));
    const save = async (slide: YearSlide) => {
      const ready = await picture(slide);
      if (!ready) return void toast.error(t('year.shareFailed', { defaultValue: "Couldn't make your picture. Try again." }));
      if (yearInApp()) return pictureToApp('save', ready);
      saveYearCard(ready);
      toast.success(t('year.saved', { defaultValue: 'Your picture is saved' }));
    };
    // In one go: a viewer that closes before this page knows why would look like leaving.
    const hand = (next: NonNullable<typeof sending>, open: () => void) => flushSync(() => { setSending(next); open(); });
    const post = (file: File, page: number, seconds?: number) => {
      if (yearInApp()) return void toApp('post', file, seconds);
      const held = new DataTransfer();
      held.items.add(file);
      hand({ page, files: held.files }, closeViewer);
    };
    const story = (file: File, page: number, seconds?: number) => {
      if (yearInApp()) return void toApp('story', file, seconds);
      hand({ page, files: null }, () => openPhotoMoment(file, seconds));
    };
    const open = (path: string) => {
      if (yearInApp()) return tellApp({ do: 'open', path });
      leaving.current = true;
      closeViewer();
      navigate(path);
    };
    const showLink = async (shown: boolean) => {
      linkShown.current = await shareYearLink(YEAR, shown);
      // The year itself has not changed, so only this answer is written back.
      queryClient.setQueryData<typeof year.data>(['your-year', YEAR, me], had => had && { ...had, data: { ...had.data, shared: linkShown.current } });
      return linkShown.current;
    };
    openViewer([yearEntry(author, YEAR, slides, {
      picture, post, story,
      film: canFilm() && (!yearInApp() || appTakesFilms()) ? {
        thumb: slide => yearThumb(slide, frame),
        make: async (chosen, options) => (await import('@/components/app/stories/year/year-film')).makeYearFilm(chosen, frame, options),
        save: async file => {
          if (yearInApp()) return toApp('save', file);
          saveYearCard(file);
          toast.success(t('year.videoSaved', { defaultValue: 'Your video is saved' }));
        },
      } : undefined,
      save: slide => void save(slide), open, showLink,
      ...(yearInApp() && { elsewhere: (file: File) => pictureToApp('share', file), copy: async (text: string) => tellApp({ do: 'copy', text }) }),
      link: `https://riftn.com${wrapUpPath(link ?? (user?.username || me))}`, linkShown: () => linkShown.current,
    }, t, badge)], 0, { item: startAt.current });
    setOpened(true);
  }, [slides, loaded, opened, sending, me, user, openViewer, closeViewer, openPhotoMoment, queryClient, navigate, t, i18n.language, author, name, badge, face, tierLabel, moving, link]);

  useEffect(() => () => closeViewer(), [closeViewer]);
  useEffect(() => {
    if (!opened || viewer || leaving.current || sending) return;
    if (yearInApp()) tellApp({ do: 'close' });
    else navigate(profile, { replace: true });
  }, [opened, viewer, sending, navigate, profile]);

  // The app covers this page until there is something to look at.
  const settled = opened || (!waiting && (!(named || coded) || year.isError || (year.isSuccess && !own)));
  useEffect(() => {
    if (settled && yearInApp()) tellApp({ do: 'ready' });
  }, [settled]);

  // Back to the page they shared from, whether it was sent or not.
  const back = () => {
    startAt.current = sending?.page ?? 0;
    setOpened(false);
    setSending(null);
  };
  const storyDone = !!sending && !sending.files && !creator;
  useEffect(() => {
    if (storyDone) back();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storyDone]);

  // A year covers the screen, so a member waits for theirs on the viewer's own black. A visitor gets the page.
  const opening = (waiting ? !!getAuthToken() : !!me && (own || (coded && year.isPending))) && !year.isError && !opened && !viewer && !sending;
  const leave = () => (yearInApp() ? tellApp({ do: 'close' }) : navigate(profile, { replace: true }));

  const title = t('year.pageTitle', { year: YEAR, defaultValue: 'Your {{year}}' });
  const retry = (
    <PageEmpty icon="trophy" title={t('year.loadFailed', { defaultValue: "Couldn't load your year" })}
      action={<KitButton variant="quiet" onClick={() => void year.refetch()}>{t('common.retry', { defaultValue: 'Retry' })}</KitButton>} />
  );
  const body = () => {
    if (sending || opening) return null;
    if (waiting || own || (coded && !!me && year.isPending)) {
      if (year.isError) return retry;
      return <PageRowsLoading />;
    }
    if (!me) {
      return <PageEmpty icon="trophy" title={t('year.signIn', { year: YEAR, defaultValue: 'Sign in to see your {{year}}' })}
        action={<KitButton onClick={() => void connect()}>{t('myWeek.signInAction', { defaultValue: 'Sign in' })}</KitButton>} />;
    }
    if (year.isError) return retry;
    return <PageEmpty icon="lock" title={t('year.privateLink', { defaultValue: 'Only the person it belongs to can open this' })}
        action={user?.username ? <KitButton onClick={() => navigate(wrapUpPath(user.username!), { replace: true })}>{t('year.seeYours', { defaultValue: 'See yours' })}</KitButton> : undefined} />;
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={t('year.linkTitle', { year: YEAR, defaultValue: 'Your {{year}} on Riftn' })}
        description={t('year.seoDescription', { year: YEAR, defaultValue: 'A look back at {{year}} on Riftn: hours watched, favourite people, the biggest post and more.' })}
        url={`https://riftn.com/${handle}/${YEAR}wrapup`}
        noindex
      />
      <div className="mx-auto max-w-3xl">
        <PageIsland back backFallback={own ? profile : '/app'} icon="trophy" title={title} />
        <PageBody><PageSection>{body()}</PageSection></PageBody>
      </div>
      {opening && <StoryOpening entry={{ author, own: true, following: false, seen: false, latestAt: null, items: [] }} item={0} plain onClose={leave} />}
      {sending?.files && (
        <Suspense fallback={null}>
          <PostModal isOpen onClose={back} initialFiles={sending.files} initialText={t('year.shareText', { year: YEAR, defaultValue: 'My {{year}} on Riftn' })} />
        </Suspense>
      )}
    </div>
  );
}
