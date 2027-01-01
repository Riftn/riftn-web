import { byLatest, colors, detailOf, elapsed, isSoftTag, shortTag, tagFills, tagWord, timeLeft, type ActivityKind, type Extra } from './activity';
import { activityItem, groupFor, type ActivityPlay } from './activity-play';
import { useExtraActivity } from './useExtraActivity';
import { TV_FACE, TV_SCENE, tvKey, tvPath } from '@/lib/shelf-tv';
import { tvSound } from '@/lib/tv-sound';
import { openedVideoMuted } from '@/lib/video-preferences';
import { roomPlace, useGameLobbies, useGameLobbiesLoading, type PlaceFace } from '@/hooks/use-game-lobbies';
import { useSquareCrowd } from '@/hooks/use-square-now';
import { gatherRooms, PLACE_FACES, SQUARE_KEY } from '@/lib/activity-places';
import { scene } from '@/lib/square-season';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { isPhoneWelcome } from '@/hooks/use-welcome-focus';
import { lobbyFace, useLobbyDetails } from '@/components/app/arcade/LobbyDetails';
import { Fragment, lazy, startTransition, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { personHandle, personName } from '@/lib/person-name';
import Refresh from '@/components/ui/cut-icons/refresh';
import { useBadgeBalance } from '@/hooks/use-badge-balance';
import { useNameBadgeUrl } from '@/hooks/use-name-badge-url';
import { useSnugName } from '@/hooks/use-snug-name';
import { NameBadgeStill } from '@/components/app/NameBadgeStill';
import { useAuth } from '@/contexts/AuthContext';
import { useLiveNowItems, faceUrlOf, type LiveNowItem } from '@/components/app/feeds/LiveNowBar';
import { useStoriesEnabled } from '@/hooks/use-stories-enabled';
import { useStoryShelf } from '@/hooks/use-story-shelf';
import { useHomeMatureAllowed } from '@/hooks/use-home-post-filter';
import { useStoriesStore } from '@/store/storiesStore';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl, deviceWidth } from '@/lib/media-url';
import type { ShelfEntry, StoryAuthor, StoryItem } from '@/lib/api/dehub/stories';
import { handleOf, nameOf, playable, startIndex } from './story-utils';
import { expectedRowLook, rememberRowLook, rowOwner, savedActivityRow, saveActivityRow, useSteadyLook, useSteadyRow, type ActivityRow, type RowLook } from '@/lib/activity-first-paint';
import { expectedShelfSeat, rememberShelfSeat, type ShelfSeat } from '@/lib/story-shelf-seat';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { useTodayBarHidden } from '@/lib/today-bar';
import { markActivityViewed, useViewedActivity } from '@/lib/activity-viewed';
import { StoryCreatePill, StoryCreateFace, StoryCreatePlus, StoryCreateTile } from './StoryCreatePill';
import { formatCount } from '@/lib/format-count';
import { useActivityShelfPreferences } from '@/lib/activity-shelf-preferences';
import { activityMenuEvents as menuEvents, useActivityMenu } from '@/hooks/use-activity-menu';
import type { ActivityTarget } from './ActivityShelfMenu';
import '@/styles/stories.css';
import '@/styles/live-ripple.css';

const ActivityShelfMenu = lazy(() => import('./ActivityShelfMenu').then(module => ({ default: module.ActivityShelfMenu })));

export function StoryShelf({ showCreateAboveActivity = false }: { showCreateAboveActivity?: boolean }) {
  const { hidden, dismissed, view, tagsHidden } = useActivityShelfPreferences();
  const todayHidden = useTodayBarHidden();
  const { isAuthenticated } = useAuth();
  const menu = useActivityMenu();
  // Only a cold guest with empty seats needs a separate data commit. Keep
  // saved rows, create actions and the shelf menu live from the first render.
  const [ready, setReady] = useState(() => hidden || isAuthenticated || !isPhoneWelcome()
    || expectedShelfSeat() !== 'row' || !!savedActivityRow(rowOwner(null, false)));
  useEffect(() => {
    if (!ready) startTransition(() => setReady(true));
  }, [ready]);
  useEffect(() => {
    if (hidden) rememberShelfSeat(todayHidden ? 'none' : 'ask');
  }, [hidden, todayHidden]);
  if (hidden) return todayHidden ? null : <StoryCreatePill />;
  if (!ready && !isAuthenticated) return <ColdShelf view={view} menu={menu} />;
  return <VisibleStoryShelf view={view} tagsHidden={tagsHidden} activityMenu={menu} dismissed={dismissed} todayHidden={todayHidden} showCreateAboveActivity={showCreateAboveActivity} />;
}

const EMPTY_ROW: ActivityRow = { live: [], rooms: [], extras: [], tv: null, storiesEnabled: false };

type OpenActivityMenu = Parameters<typeof menuEvents>[0];

const liveKey = (item: LiveNowItem) => `${item.kind}:${item.id}`;

type View = ReturnType<typeof useActivityShelfPreferences>['view'];
type Menu = ReturnType<typeof useActivityMenu>;

function ColdShelf({ view, menu }: { view: View; menu: Menu }) {
  const row = useRef<HTMLDivElement>(null);
  useDrawnIn(row, true);
  return (
    <>
      <LoadingRow rowRef={row} view={view} desktop={false} create={false} face={null} open={menu.open} />
      {menu.request !== undefined && (
        <Suspense fallback={null}><ActivityShelfMenu request={menu.request} onClose={menu.close} compact={view === 'faces'} /></Suspense>
      )}
    </>
  );
}

function LoadingRow({ rowRef, view, desktop, create, face, open }: {
  rowRef: RefObject<HTMLDivElement>; view: View; desktop: boolean; create: boolean; face: string | null; open: OpenActivityMenu;
}) {
  const { t } = useTranslation();
  const seats = expectedRowLook(desktop);
  const faces = view === 'faces' || (view === 'auto' && seats.faces);
  return (
    <div ref={rowRef} data-stories data-story-shelf data-no-swipe data-no-pull role="group" aria-label={t('nav.activity', { defaultValue: 'Activity' })} aria-busy="true" data-avatars-only={faces || undefined} {...menuEvents(open)}>
      {/* Your story was up last time: its circle is the first empty seat. */}
      {create && (!faces ? <StoryCreateTile /> : !seats.own && <StoryCreateFace><ShelfAvatar src={face} /></StoryCreateFace>)}
      {Array.from({ length: seats.count }, (_, index) => <LoadingPill key={index} index={index} />)}
    </div>
  );
}

function VisibleStoryShelf({ dismissed, todayHidden, showCreateAboveActivity, view, tagsHidden, activityMenu }: {
  dismissed: string[];
  todayHidden: boolean;
  showCreateAboveActivity: boolean;
  view: View;
  tagsHidden: boolean;
  activityMenu: Menu;
}) {
  const { t } = useTranslation();
  const { isAuthenticated, walletAddress, user, openLoginModal } = useAuth();
  const canSeeMature = useHomeMatureAllowed();
  const liveSource = useLiveNowItems(canSeeMature);
  const { items: liveNow, open: openLive, loading: liveLoading } = liveSource;
  const isDesktop = useIsDesktopViewport();
  const immersiveDesktop = useImmersiveDesktop();
  const roomsNow = useGameLobbies();
  const roomsLoading = useGameLobbiesLoading();
  const { square: squareNow, loading: squareLoading } = useSquareCrowd();
  const owner = rowOwner(isAuthenticated ? walletAddress : null, canSeeMature);
  const saved = useMemo(() => savedActivityRow(owner), [owner]);
  const steadyFaces = useSteadyLook(`${owner}|${isDesktop}|${immersiveDesktop}`);
  const { rows: extrasNow, tv: tvNow, openTv: goTv, openSquare: goSquare, openRow, loading: extrasLoading } = useExtraActivity(walletAddress || '', liveSource, !saved);
  const liveHosts = [...new Set(liveNow.map(item => (item.wallet || '').toLowerCase()).filter(Boolean).concat(roomsNow.map(room => room.hostAddress.toLowerCase()), extrasNow.map(row => row.wallet.toLowerCase()),
    [...(squareNow?.faces ?? []), ...roomsNow.flatMap(room => room.faces ?? [])].map(face => face.address.toLowerCase())))].slice(0, 100).sort().join(',');
  const { storiesEnabled: storiesOn, storiesSettingLoading } = useStoriesEnabled();
  const { data: shelfNow, isLoading, isFetching, isError } = useStoryShelf(liveHosts, canSeeMature, storiesOn || !!liveHosts, liveLoading || extrasLoading);
  // The shelf checks the hosts of everything else once they are all in, so
  // the row is complete when that check is back.
  const vetting = !!shelfNow && !isError && (shelfNow.askedHosts ?? '') !== liveHosts;
  const ready = !storiesSettingLoading && !(isLoading && !shelfNow) && !isFetching && !liveLoading && !extrasLoading && !roomsLoading && !squareLoading && !vetting;
  const row = useSteadyRow({ live: liveNow, rooms: roomsNow, extras: extrasNow, tv: tvNow, square: squareNow, storiesEnabled: storiesOn, data: shelfNow }, ready, owner, saved);
  const holding = !row;
  const { live, rooms, extras: rows, tv: tvUp, square: squareUp, storiesEnabled, data } = row ?? EMPTY_ROW;
  const extras = rows.map(one => one.open ? one : { ...one, open: () => openRow(one) });
  const mayShow = (address: string) => !!data?.liveHosts?.includes(address.toLowerCase());
  const lobbies = rooms.filter(room => !dismissed.includes("lobby:" + room.code) && !dismissed.includes("lobby:" + room.hqFloor) && mayShow(room.hostAddress));
  const { places, alone } = gatherRooms(lobbies, mayShow);
  const square = squareUp && !dismissed.includes(SQUARE_KEY) ? squareUp : null;
  const squareFaces = (square?.faces ?? []).filter(face => face.avatar?.trim() && mayShow(face.address));
  const more = extras.filter(row => data?.liveHosts?.includes(row.wallet.toLowerCase()) && !dismissed.includes(row.kind + ":" + row.id) && !live.some(item => item.id === row.id));
  const tv = tvUp && !dismissed.includes(tvKey(tvUp.id)) ? tvUp : null;
  const { select, details } = useLobbyDetails(lobbies);
  const eligibleLive = live.filter(item => !dismissed.includes(liveKey(item)) && data?.liveHosts?.includes((item.wallet || '').toLowerCase()))
    .sort(byLatest(Date.now()));
  const viewed = useViewedActivity();
  const storiesSeen = (entry: ShelfEntry) => entry.items.every(item => item.viewed || viewed.has('story:' + item.id));
  // Opened straight from the menu, past the viewer.
  const viewing = (key: string, open: () => void) => () => { markActivityViewed([key]); open(); };
  const openViewer = useStoriesStore(s => s.openViewer);
  const openCreator = useStoriesStore(s => s.openCreator);
  const pending = useStoriesStore(s => s.pending);
  const { request: menu, open: openMenu, close: closeMenu } = activityMenu;
  const menuElement = (compact = view === 'faces') => menu !== undefined && (
    <Suspense fallback={null}><ActivityShelfMenu request={menu} onClose={closeMenu} compact={compact} /></Suspense>
  );
  const createBar = todayHidden ? null : <StoryCreatePill />;
  const createPill = () => <>{createBar}{menuElement()}</>;

  const shelf = useMemo(() => data?.shelf ?? [], [data]);
  const own = shelf.find(e => e.own) ?? null;
  // What the viewer can page through: your own day when it has something, then everyone else.
  const watchable = useMemo(
    () => shelf.map(e => ({ ...e, items: playable(e.items).filter(item => !dismissed.includes(`story:${item.id}`) && (canSeeMature || !item.isMature)) })).filter(e => e.items.length > 0),
    [shelf, canSeeMature, dismissed],
  );
  const others = watchable.filter(e => !e.own);
  const ownWatchable = watchable.find(e => e.own) ?? null;

  // The small part that opens a Story goes in place while the row is still
  // loading, so even the earliest tap shows the Story's page at once.
  useEffect(() => {
    if (isPhoneWelcome()) return;
    const place = () => { void import('./StoriesHost').then(() => useStoriesStore.setState({ mounted: true })).catch(() => { /* A tap asks again. */ }); };
    if (typeof window.requestIdleCallback !== 'function') {
      const id = window.setTimeout(place, 200);
      return () => window.clearTimeout(id);
    }
    const id = window.requestIdleCallback(place, { timeout: 800 });
    return () => window.cancelIdleCallback(id);
  }, []);

  // Fetch the viewer's code as soon as the shelf is on screen, so the first tap opens at once.
  const hasMoments = watchable.length > 0;
  const firstMoments = useRef(others);
  firstMoments.current = others.slice(0, 3);
  useEffect(() => {
    if (!storiesEnabled || !hasMoments || isPhoneWelcome()) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    // A tap still loads the viewer immediately through StoriesHost. Speculative
    // work can wait if the main thread is busy handling an interaction.
    let idle: number | undefined;
    let cancelled = false;
    const warm = () => {
      if (cancelled || document.hidden) return;
      void import('./StoriesHost').then(m => {
        if (cancelled || document.hidden) return;
        // The first pictures too, so a tap finds them there.
        for (const entry of firstMoments.current) {
          const item = entry.items[startIndex(entry)];
          const picture = item?.type === 'video' ? item.posterUrl : item?.mediaUrl ?? item?.posterUrl;
          if (picture) new Image().src = picture;
        }
        return m.loadStoryViewer();
      }).catch(() => { /* Retry on demand. */ });
    };
    const id = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(warm, { timeout: 1500 });
      else warm();
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [storiesEnabled, hasMoments]);

  const hidden = (!storiesEnabled || (!isAuthenticated && others.length === 0)) && eligibleLive.length === 0 && lobbies.length === 0 && more.length === 0 && !tv && !square;
  // Signed in and nobody has a Moment up (yours included): a thin pill that
  // invites you to create takes the row's place instead of a lone tile.
  const hasOwnMoment = !!own?.items.some(item => !dismissed.includes(`story:${item.id}`));
  const bare = storiesEnabled && isAuthenticated && !pending && !hasOwnMoment
    && others.length === 0 && eligibleLive.length === 0 && lobbies.length === 0 && more.length === 0 && !tv && !square;
  const showCreateBar = showCreateAboveActivity && storiesEnabled && isAuthenticated && !todayHidden;
  const seat: ShelfSeat = hidden || (bare && todayHidden) ? 'none' : bare ? 'ask' : showCreateBar ? 'both' : 'row';
  // The seat on screen stays put while holding: what the last visit (or the
  // last settled answer this visit) had, so the feed under it never moves.
  const heldSeat = useRef<ShelfSeat | null>(null);
  if (heldSeat.current === null) heldSeat.current = expectedShelfSeat();
  if (!holding) heldSeat.current = seat;
  // The next visit starts from this row, or from empty seats that match it.
  const look = useRef<RowLook | null>(null);
  const complete = ready ? row : null;
  const keep = useRef<ActivityRow | null>(null);
  keep.current = complete && { ...complete, live: eligibleLive, rooms: lobbies, extras: more.slice(0, 40) };
  useEffect(() => {
    if (!complete) return;
    const id = window.setTimeout(() => {
      if (keep.current) saveActivityRow(owner, keep.current);
      if (look.current) rememberRowLook(look.current);
    }, 1000);
    return () => window.clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `complete` is a new object on every redraw, its lists are not
  }, [!complete, owner, live, rooms, rows, tvUp?.id, squareUp, storiesEnabled, data, seat]);
  const ownAvatar = user?.avatarImageUrl ?? own?.author.avatarImageUrl;
  const ownFace = !walletAddress ? null : ownAvatar ? buildAvatarUrl(walletAddress, ownAvatar, deviceWidth(52)) : buildAvatarCdnFallbackUrl(walletAddress, undefined);
  const rowRef = useRef<HTMLDivElement>(null);
  useDrawnIn(rowRef, holding);
  // The loading skeletons read this to hold the right seat on the next visit.
  useEffect(() => {
    if (!holding) rememberShelfSeat(seat);
  }, [holding, seat]);
  if (holding) {
    const lastSeat = heldSeat.current;
    if (lastSeat === 'none') return showCreateBar ? createPill() : null;
    const reserveBar = (lastSeat === 'both' || lastSeat === 'ask') && !todayHidden && !isAuthenticated;
    const placeholder = reserveBar ? <div aria-hidden="true" className="home-skeleton-block h-12 mt-[2px] mb-3 rounded-xl" /> : null;
    if (lastSeat === 'ask') return isAuthenticated ? createPill() : placeholder;
    return (
      <>
        {showCreateBar ? createBar : placeholder}
        <LoadingRow rowRef={rowRef} view={view} desktop={isDesktop} create={isAuthenticated && !showCreateBar} face={ownFace} open={openMenu} />
        {menuElement()}
      </>
    );
  }
  if (hidden) return null;
  if (bare) return createPill();

  const openEntry = (entry: ShelfEntry, el: HTMLElement) => {
    const index = watchable.findIndex(e => e.author.address === entry.author.address);
    if (index >= 0) openViewer(watchable, index, { from: el.getBoundingClientRect() });
  };
  const storyTarget = (entry: ShelfEntry, element: HTMLElement): ActivityTarget => ({
    kind: 'story',
    ids: entry.items.map(item => `story:${item.id}`),
    open: () => openEntry(entry, element),
    add: entry.own ? addMoment : undefined,
    creator: entry.own ? undefined : { address: entry.author.address, name: nameOf(entry.author) },
  });

  const addMoment = () => (isAuthenticated ? openCreator() : openLoginModal());

  // While you are on air your tile is your live, like everybody else sees it;
  // your Moments stay behind it in the viewer.
  const me = (walletAddress ?? '').toLowerCase();
  const onAir = !!me && eligibleLive.some(item => (item.wallet || '').toLowerCase() === me);
  const showMe = storiesEnabled && isAuthenticated && !!(pending || (ownWatchable && !onAir));
  // On air first, then the rest newest first (owner 2026-12-22).
  // One tile per person (owner rule): a live or stage first, then a game
  // lobby, then Moments, then the newest other activity. Your own tile counts
  // as you, so none of your other activity repeats beside it.
  const seen = new Set<string>(showMe && walletAddress ? [walletAddress.toLowerCase()] : []);
  const firstFor = (wallet?: string | null) => {
    const key = (wallet || '').toLowerCase();
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  // Yours leads, where your own tile sits.
  const isMine = (item: LiveNowItem) => !!me && (item.wallet || '').toLowerCase() === me;
  const liveOne = [...eligibleLive.filter(isMine), ...eligibleLive.filter(item => !isMine(item))].filter(item => firstFor(item.wallet));
  const lobbyOne = alone.filter(room => firstFor(room.hostAddress));
  const shownOthers = (storiesEnabled ? others : []).filter(entry => firstFor(entry.author.address));
  const moreOne = more.filter(row => firstFor(row.wallet));
  const rest = [
    ...shownOthers.map(entry => ({ at: entry.latestAt, wallet: entry.author.address, entry, row: null })),
    ...moreOne.map(row => ({ at: row.at, wallet: row.wallet, entry: null, row })),
  ].sort(byLatest(Date.now()));
  // Replays close the row, with live TV just before them (owner 2026-12-24).
  const isReplay = ({ row }: (typeof rest)[number]) => row?.kind === 'replay';
  // Stories already watched come after everything else (owner 2026-12-29).
  const isWatched = ({ entry }: (typeof rest)[number]) => !!entry && storiesSeen(entry);
  const beforeTv = rest.filter(one => !isReplay(one) && !isWatched(one));
  const afterTv = [...rest.filter(isReplay), ...rest.filter(isWatched)];
  const upCount = (showMe ? 1 : 0) + liveOne.length + (square ? 1 : 0) + places.length + lobbyOne.length + (tv ? 1 : 0) + shownOthers.length + moreOne.length;

  // Every tile plays in the Moments viewer (owner 2026-12-21): one page per
  // thing, one person after another in row order, and a button to go further.
  const leaveTo = (path: string) => {
    const store = useStoriesStore.getState();
    if (store.viewer) store.parkViewer({ origin: window.history.state?.key ?? 'default', path, wallet: walletAddress?.toLowerCase() ?? null });
  };
  const closeViewer = () => useStoriesStore.getState().closeViewer();
  const liveCover = (item: LiveNowItem) => item.cover || null;
  const onNow = t('stories.play.liveNow', { defaultValue: 'Live now' });
  const livePlay = (item: LiveNowItem): ActivityPlay => item.kind === 'stage' ? {
    kind: 'stage', hideIds: [liveKey(item)], title: item.title,
    detail: item.count ? t('stories.spot.listening', { n: item.count, defaultValue: '{{n}} listening' }) : null, when: elapsed(item.at) || onNow,
    show: { type: 'stage', spaceId: item.id }, share: '/stages/' + item.id,
    main: { label: t('stories.play.joinStage', { defaultValue: 'Join stage' }), icon: 'mic', run: () => { closeViewer(); openLive(item); } },
  } : {
    kind: 'stream', hideIds: [liveKey(item)], title: item.title,
    detail: item.count ? t('stories.spot.watching', { n: item.count, defaultValue: '{{n}} watching' }) : null, when: elapsed(item.at) || onNow,
    share: item.tokenId ? '/app/post/' + item.tokenId : undefined,
    live: item.playbackUrls?.length ? { streamId: item.id, urls: item.playbackUrls, tokenId: item.tokenId } : undefined,
    heart: item.tokenId ? String(item.tokenId) : undefined,
    main: { label: t('stories.play.joinLive', { defaultValue: 'Join live' }), icon: 'play', run: () => { leaveTo('/app/post/' + item.id); openLive(item); } },
  };
  const extraPlay = (row: Extra): ActivityPlay => {
    const go = (label: string, icon: 'play' | 'go' = 'go', path = row.path, open = row.open) => ({ label, icon, run: () => {
      if (path) leaveTo(path.split('?')[0]); else closeViewer();
      open();
    } });
    const toPost = t('stories.play.goToPost', { defaultValue: 'Go to post' });
    const base = { kind: row.kind, hideIds: [row.kind + ':' + row.id], title: row.title, detail: detailOf(row), share: row.path,
      when: row.kind === 'event' || row.kind.startsWith('scheduled') ? t('stories.activity.inTime', { time: timeLeft(row.at, Date.now()), defaultValue: 'in {{time}}' }) : elapsed(row.at) };
    const postPath = row.tokenId ? '/app/post/' + row.tokenId : undefined;
    const goPost = postPath && row.openPost ? go(toPost, 'go', postPath, row.openPost) : undefined;
    switch (row.kind) {
      case 'replay': return { ...base, heart: row.tokenId ?? undefined,
        show: row.replayUrl ? { type: 'replay', url: row.replayUrl, views: row.views } : undefined,
        main: go(t('stories.play.watchReplay', { defaultValue: 'Watch replay' }), 'play') };
      case 'mint': return { ...base,
        show: { type: 'mint', postId: row.id, price: row.price, image: row.cover, nft: row.nft },
        main: go(row.price ? t('stories.play.collectPrice', { price: row.price, defaultValue: 'Collect · {{price}}' }) : t('stories.play.collect', { defaultValue: 'Collect' })),
        second: goPost };
      case 'event': return { ...base,
        show: { type: 'event', eventId: row.id, at: row.at, place: row.place, going: row.going, event: row.event },
        toggle: row.rsvpOpen ? { type: 'rsvp', eventId: row.id } : undefined,
        main: go(t('stories.play.goToEvent', { defaultValue: 'Go to event' })) };
      case 'scheduledStage': return { ...base,
        show: { type: 'countdown', at: row.at, spaceId: row.id },
        toggle: { type: 'stageReminder', spaceId: row.id },
        main: go(t('stories.play.openStage', { defaultValue: 'Open stage' })) };
      case 'scheduledLive': return { ...base,
        show: { type: 'countdown', at: row.at },
        toggle: { type: 'notifyLive', creator: row.wallet, name: row.name },
        main: go(toPost) };
      default: return { ...base, heart: row.tokenId ?? undefined,
        show: { type: 'post', text: row.text, video: row.video, views: row.views }, share: postPath,
        main: go(toPost) };
    }
  };
  const authorOf = (address: string, name: string | null | undefined, avatar: string | null | undefined, username?: string | null): StoryAuthor =>
    ({ address: address.toLowerCase(), username: username ?? null, displayName: name ?? null, avatarImageUrl: avatar ?? null });
  // The TV channel most people are watching, with the number it shows itself.
  const tvId = tv ? tvKey(tv.id) : '';
  const tvLine = tv?.watching ? t('stories.spot.watching', { n: formatCount(tv.watching), defaultValue: '{{n}} watching' }) : onNow;
  const openTv = () => {
    // Heard in the preview, heard on the TV page.
    if (useStoriesStore.getState().viewer) tvSound.off = openedVideoMuted();
    leaveTo('/tv');
    goTv();
  };
  // Places with many people in them: the square, a floor of HQ, a game room.
  const squareName = t('square.barName', { defaultValue: 'Town Hall' });
  const squareLine = t('liveAudience.hereCount', { formatted: formatCount(square?.people ?? 0), defaultValue: '{{formatted}} here' });
  const openSquare = () => { leaveTo('/square'); goSquare(); };
  const houseEntry = (key: string, name: string, play: Omit<ActivityPlay, 'hideIds' | 'when'>): ShelfEntry => {
    const author: StoryAuthor = { address: key, username: null, displayName: name, avatarImageUrl: null };
    return { author, own: false, following: false, seen: false, latestAt: null, items: [activityItem(author, key, null, null, { ...play, hideIds: [key], when: onNow })] };
  };
  const squareEntry = (now: NonNullable<typeof square>): ShelfEntry => {
    const enter = t('square.enter', 'Walk in');
    return houseEntry(SQUARE_KEY, squareName, {
      kind: 'square', title: now.halls[0]?.title || null, detail: squareLine, share: '/square', house: { face: `/square/door${scene}.webp` },
      show: { type: 'lobby', game: t('square.title', 'Town Hall Square'), players: now.people, max: Infinity, cover: `/square/door-tall${scene}.webp`, faces: facesOf(squareFaces), enter, seat: openSquare },
      main: { label: enter, icon: 'go', run: openSquare },
    });
  };
  const placeEntry = ({ key, name, people, max, faces, room }: (typeof places)[number]): ShelfEntry => {
    const { cover, href } = roomPlace(room), enter = room.hqFloor ? t('hq.enter', 'Enter HQ') : undefined;
    return houseEntry(key, name, {
      kind: 'lobby', title: room.hqFloor ? null : room.name || null, detail: people + '/' + max, share: href, house: { face: cover },
      show: { type: 'lobby', game: name, players: people, max, cover, faces: facesOf(faces), enter, seat: () => window.location.assign(href) },
      main: { label: enter ?? t('stories.play.joinGame', { defaultValue: 'Join game' }), icon: 'game', run: () => { closeViewer(); select(room.code); } },
    });
  };
  const tvEntry = (channel: NonNullable<typeof tv>): ShelfEntry => {
    const author: StoryAuthor = { address: tvId, username: null, displayName: channel.name, avatarImageUrl: null };
    return { author, own: false, following: false, seen: false, latestAt: null, items: [activityItem(author, tvId, null, TV_SCENE, {
      kind: 'tv', hideIds: [tvId], title: channel.name, detail: tvLine, when: onNow, show: { type: 'tv', url: channel.streamUrl }, house: { face: TV_FACE }, share: tvPath(channel.id),
      main: { label: t('stories.activity.watch', { defaultValue: 'Watch' }), icon: 'play', run: openTv },
    })] };
  };
  // Built on tap, not on every redraw: the row repaints several times while
  // Home loads, and a page per activity is only needed once the viewer opens.
  const buildPlaylist = () => {
    const people = new Map<string, { author: StoryAuthor; stories: StoryItem[]; activity: StoryItem[]; base?: ShelfEntry }>();
    const person = (author: StoryAuthor) => {
      const key = author.address.toLowerCase();
      if (!people.has(key)) people.set(key, { author, stories: [], activity: [] });
      return people.get(key)!;
    };
    if (storiesEnabled && isAuthenticated && ownWatchable) Object.assign(person(ownWatchable.author), { stories: ownWatchable.items, base: ownWatchable });
    for (const entry of storiesEnabled ? others : []) Object.assign(person(entry.author), { stories: entry.items, base: entry });
    for (const item of eligibleLive) {
      if (!item.wallet) continue;
      person(authorOf(item.wallet, item.displayName || item.username, faceUrlOf(item), item.username)).activity
        .push(activityItem(authorOf(item.wallet, null, null), liveKey(item), null, liveCover(item), livePlay(item)));
    }
    for (const room of alone) {
      const author = authorOf(room.hostAddress, room.host.replace(/^@/, ''), lobbyFace(room));
      const place = roomPlace(room), enter = room.hqFloor ? t('hq.enter', 'Enter HQ') : undefined;
      person(author).activity.push(activityItem(author, 'lobby:' + room.code, null, null, {
        kind: 'lobby', hideIds: ['lobby:' + room.code], title: room.hqFloor ? null : room.name || null, detail: room.players + '/' + room.max, when: onNow, share: place.href,
        show: { type: 'lobby', game: place.name, players: room.players, max: room.max, cover: place.cover, enter,
          seat: () => window.location.assign(place.href) },
        main: { label: enter ?? t('stories.play.joinGame', { defaultValue: 'Join game' }), icon: 'game', run: () => { closeViewer(); select(room.code); } },
      }));
    }
    for (const row of more) {
      const author = authorOf(row.wallet, row.name, row.avatar);
      person(author).activity.push(activityItem(author, row.kind + ':' + row.id, row.at, row.cover, extraPlay(row)));
    }
    // Row order: you, lives, the square, lobbies, the rest newest first, TV, replays, watched stories. Each person
    // opens on what their tile shows, then the rest of what they have up.
    const leadOf = ({ wallet, row }: (typeof rest)[number]) => ({ address: wallet, lead: row ? row.kind + ':' + row.id : 'moment' });
    const rowOrder = [
      ...(showMe && walletAddress ? [{ address: walletAddress, lead: 'moment' }] : []),
      ...liveOne.map(item => ({ address: item.wallet, lead: liveKey(item) })),
      ...(square ? [{ address: SQUARE_KEY, lead: SQUARE_KEY }] : []),
      ...places.map(({ key }) => ({ address: key, lead: key })),
      ...lobbyOne.map(room => ({ address: room.hostAddress, lead: 'lobby:' + room.code })),
      ...beforeTv.map(leadOf),
      ...(tv ? [{ address: tvId, lead: tvId }] : []),
      ...afterTv.map(leadOf),
    ];
    return rowOrder.flatMap(({ address, lead }) => {
      if (tv && lead === tvId) return [tvEntry(tv)];
      if (square && lead === SQUARE_KEY) return [squareEntry(square)];
      const place = places.find(({ key }) => key === lead);
      if (place) return [placeEntry(place)];
      const p = people.get(address.toLowerCase());
      return p ? [groupFor(p.author, p.stories, p.activity, p.base, lead)] : [];
    }).filter(entry => entry.items.length > 0);
  };
  const openPlaylist = (address: string | null | undefined, el?: HTMLElement | null, fallback?: () => void) => {
    const playlist = buildPlaylist();
    const index = playlist.findIndex(entry => entry.author.address.toLowerCase() === (address || '').toLowerCase());
    if (index < 0) return fallback?.();
    openViewer(playlist, index, { item: startIndex(playlist[index]), from: el?.getBoundingClientRect() ?? null });
  };

  // Faces only draws no names, badges or times, so nothing is built, looked up
  // or downloaded for them.
  // Desktop has room for twice the pills, so the row stays full pills up to 12
  // there and only turns into single avatars past that (6 on phones).
  // Immersive's wider desktop feed keeps them up to 25 (owner 2026-12-22).
  // The row's menu can fix either look, whatever the count.
  const avatarsOnly = view === 'faces' || (view === 'auto' && steadyFaces(upCount > (isDesktop ? (immersiveDesktop ? 25 : 12) : 6)));
  // Faces only: your live or story and the + share one circle, or the + sits on your picture.
  const canCreate = storiesEnabled && isAuthenticated && !showCreateBar;
  const oneCircle = avatarsOnly && canCreate && (showMe || onAir);
  const createTile = !canCreate || oneCircle ? null : avatarsOnly ? <StoryCreateFace><ShelfAvatar src={ownFace} /></StoryCreateFace> : <StoryCreateTile />;
  look.current = { faces: avatarsOnly, count: upCount, create: canCreate && !oneCircle, own: oneCircle };

  const restTile = ({ entry, row }: (typeof rest)[number]) => entry ? (
    <PersonTile key={entry.author.address} entry={entry} seen={storiesSeen(entry)} avatarsOnly={avatarsOnly} onOpen={el => openPlaylist(entry.author.address, el, () => openEntry(entry, el))}
      onMenu={event => openMenu(event, storyTarget(entry, event.currentTarget))} />
  ) : row && (
    <button key={row.kind + ':' + row.id} type="button" data-story-tile data-kind="person" {...activityTag(row.kind)} data-seen={viewed.has(row.kind + ':' + row.id)} aria-label={avatarsOnly ? `${personName({ displayName: row.name })}, ${tagWord(row.kind, t)}` : undefined} onClick={e => openPlaylist(row.wallet, e.currentTarget, viewing(row.kind + ':' + row.id, row.open))}
      {...menuEvents(event => openMenu(event, { kind: 'activity', ids: [row.kind + ':' + row.id], open: viewing(row.kind + ':' + row.id, row.open), creator: { address: row.wallet, name: row.name } }))}>
      <ShelfAvatar src={row.avatar ? buildAvatarUrl(row.wallet, row.avatar, deviceWidth(52)) : buildAvatarCdnFallbackUrl(row.wallet, undefined)} />
      {avatarsOnly && <FaceTag kind={row.kind} />}
      {!avatarsOnly && <span data-st-text>
        <TileIdentity address={row.wallet} username={null} displayName={row.name && row.name.toLowerCase() !== row.wallet.toLowerCase() ? row.name : null} />
        <ActivityLine kind={row.kind} detail={detailOf(row)} startsAt={countdownOf(row)} />
      </span>}
    </button>
  );

  return (
    <>
      {showCreateBar && createBar}
      <div ref={rowRef} data-stories data-story-shelf data-no-swipe data-no-pull role="group" aria-label={t('nav.activity', { defaultValue: 'Activity' })} data-up={upCount || undefined} data-avatars-only={avatarsOnly || undefined} data-tags-hidden={tagsHidden || undefined} {...menuEvents(openMenu)}>
        {createTile}
        {showMe && (
          <MeTile
            avatarsOnly={avatarsOnly}
            plus={oneCircle}
            address={walletAddress ?? ''}
            handle={personHandle(own?.author) || personHandle(user)}
            avatar={user?.avatarImageUrl ?? own?.author.avatarImageUrl ?? null}
            entry={ownWatchable}
            seen={!pending && !!ownWatchable && storiesSeen(ownWatchable)}
            processing={!!own?.items.some(i => i.status === 'processing')}
            pending={pending}
            onAdd={addMoment}
            onOpen={el => ownWatchable && openPlaylist(ownWatchable.author.address, el, () => openEntry(ownWatchable, el))}
            onMenu={ownWatchable && !pending ? event => openMenu(event, storyTarget(ownWatchable, event.currentTarget)) : undefined}
          />
        )}
        {oneCircle && showMe && <StoryCreatePlus />}
        {liveOne.map((item, index) => (
          <Fragment key={liveKey(item)}>
          <LiveTile item={item} plus={oneCircle && !showMe && index === 0} seen={item.kind === 'stage' && viewed.has(liveKey(item))} avatarsOnly={avatarsOnly} onOpen={el => openPlaylist(item.wallet, el, viewing(liveKey(item), () => openLive(item)))}
            onMenu={event => openMenu(event, {
              kind: item.kind, ids: [liveKey(item)], open: viewing(liveKey(item), () => openLive(item)),
              creator: { address: item.wallet, name: item.displayName || item.username },
            })} />
          {oneCircle && !showMe && index === 0 && <StoryCreatePlus />}
          </Fragment>
        ))}
        {square && (
          <PlaceTile kind="square" name={squareName} detail={squareLine} faces={squareFaces} people={square.people} cover={`/square/door${scene}.webp`} seen={false} avatarsOnly={avatarsOnly}
            onOpen={el => openPlaylist(SQUARE_KEY, el, openSquare)}
            onMenu={event => openMenu(event, { kind: 'activity', ids: [SQUARE_KEY], open: viewing(SQUARE_KEY, openSquare) })} />
        )}
        {places.map(({ key, name, people, max, faces, room }) => (
          <PlaceTile key={key} kind="lobby" name={name} detail={people + '/' + max} faces={faces} people={people} seen={viewed.has(key)} avatarsOnly={avatarsOnly}
            onOpen={el => openPlaylist(key, el, viewing(key, () => select(room.code)))}
            onMenu={event => openMenu(event, { kind: 'activity', ids: [key], open: viewing(key, () => select(room.code)) })} />
        ))}
        {lobbyOne.map(room => (
          <button key={room.code} type="button" data-story-tile data-kind="live" {...activityTag('lobby')} data-seen={viewed.has('lobby:' + room.code)} aria-label={`${room.host}, ${roomPlace(room).name}, ${room.players}/${room.max}`} onClick={e => openPlaylist(room.hostAddress, e.currentTarget, viewing('lobby:' + room.code, () => select(room.code)))}
            {...menuEvents(event => openMenu(event, { kind: 'activity', ids: ['lobby:' + room.code], open: viewing('lobby:' + room.code, () => select(room.code)), creator: { address: room.hostAddress, name: room.host } }))}>
            <ShelfAvatar src={lobbyFace(room)} />
            {avatarsOnly && <FaceTag kind="lobby" />}
            {!avatarsOnly && <span data-st-text>
              <TileIdentity address={room.hostAddress} username={room.host.replace(/^@/, '')} displayName={room.host} />
              <ActivityLine kind="lobby" detail={room.players + '/' + room.max} />
            </span>}
          </button>
        ))}
        {beforeTv.map(restTile)}
        {tv && (
          <button type="button" data-story-tile data-kind="person" {...activityTag('tv')} data-seen={false} aria-label={`${tv.name}, ${tagWord('tv', t)}, ${tvLine}`}
            onClick={e => openPlaylist(tvId, e.currentTarget, openTv)}
            {...menuEvents(event => openMenu(event, { kind: 'activity', ids: [tvId], open: viewing(tvId, openTv) }))}>
            <ShelfAvatar src={TV_FACE} />
            {avatarsOnly && <FaceTag kind="tv" />}
            {!avatarsOnly && <span data-st-text>
              <span data-st-label><span data-st-name>{tv.name}</span></span>
              <ActivityLine kind="tv" detail={tvLine} />
            </span>}
          </button>
        )}
        {afterTv.map(restTile)}
      </div>
      {details}
      {menuElement(avatarsOnly)}
    </>
  );
}

/** Tiles drawn in one by one; the rest of a long row is past the edge. */
const PAINTED_TILES = 12;
const PAINT_STEP_MS = 60;
const PAINT_MS = 750;
/** A slow picture, and a slow name badge, hold the row back no longer than this. */
const FACES_MS = 1200;
let painted = false;

const activityTiles = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>('[data-story-tile][data-activity]')];

// Start replacement seats at the same point in the page's animation cycle.
// Reading getAnimations() here would flush styles for the entire React commit.
function keepTime(row: HTMLElement) {
  const now = document.timeline?.currentTime;
  if (typeof now === 'number') row.style.setProperty('--st-phase', `${now % 1500}ms`);
}

/** Lays the empty seats over the real tiles until they are drawn in. */
function seatTiles(row: HTMLElement) {
  const seats = activityTiles(row).map((tile, index) => {
    const seat = document.createElement('i');
    seat.dataset.stSeat = '';
    seat.setAttribute('aria-hidden', 'true');
    tile.style.setProperty('--st-i', String(index));
    tile.append(seat);
    return seat;
  });
  keepTime(row);
  return () => seats.forEach(seat => {
    seat.parentElement?.style.removeProperty('--st-i');
    seat.remove();
  });
}

/** Draws the tiles in, one by one: ring, face, then word tag (stories.css). */
function paintRow(row: HTMLElement, clear: () => void) {
  const tiles = activityTiles(row);
  tiles.forEach((tile, index) => {
    tile.style.setProperty('--st-i', String(Math.min(index, PAINTED_TILES)));
    tile.dataset.paint = '';
  });
  const done = () => {
    tiles.forEach(tile => delete tile.dataset.paint);
    clear();
  };
  const id = window.setTimeout(done, PAINT_MS + PAINT_STEP_MS * Math.min(tiles.length, PAINTED_TILES + 1));
  return () => { window.clearTimeout(id); done(); };
}

const loaded = (img: HTMLImageElement) => new Promise(done => {
  img.addEventListener('load', done, { once: true });
  img.addEventListener('error', done, { once: true });
});
const pause = (ms: number) => new Promise(done => window.setTimeout(done, ms));

/**
 * The first row of a visit, and any row that has to wait for its pictures, is
 * drawn in together: the tiles keep their empty seats until the faces at the
 * front, and the badges beside their names, are here.
 */
function useDrawnIn(rowRef: RefObject<HTMLDivElement>, holding: boolean) {
  const client = useContext(QueryClientContext);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    if (holding) return keepTime(row);
    const waiting = [...row.querySelectorAll<HTMLImageElement>('img[data-st-avatar], [data-st-crowd] > img')].slice(0, PAINTED_TILES).filter(img => !img.complete);
    if (painted && !waiting.length) return;
    painted = true;
    // Animations switched off in Settings: the row is simply there.
    if (document.documentElement.classList.contains('reduce-motion')) return;
    const clear = seatTiles(row);
    row.dataset.facesLoading = '';
    let stop: (() => void) | null = () => { delete row.dataset.facesLoading; clear(); };
    const badges = async () => {
      const until = Date.now() + FACES_MS;
      do await pause(50);
      while (Date.now() < until && client?.isFetching({ predicate: query => /^(badge-balance|premium-status)$/.test(String(query.queryKey[0])) }));
    };
    const named = !('avatarsOnly' in row.dataset);
    void Promise.race([pause(FACES_MS), Promise.all([...waiting.map(loaded), named && badges()])]).then(() => {
      if (!stop) return;
      delete row.dataset.facesLoading;
      stop = paintRow(row, clear);
    });
    return () => { stop?.(); stop = null; };
  }, [rowRef, holding, client]);
}

function LoadingPill({ index }: { index: number }) {
  return <div data-story-tile data-st-loading aria-hidden="true" style={{ '--st-i': index } as CSSProperties}><i data-st-seat /></div>;
}

/** Tags a tile with its activity colours, used by its ring and its word tag. */
const activityTag = (kind: ActivityKind) => ({
  'data-activity': kind,
  style: {
    '--activity-dark': colors[kind][0], '--activity-light': colors[kind][1],
    '--tag-dark': tagFills[kind][0], '--tag-dark-ink': tagFills[kind][1],
    '--tag-light': tagFills[kind][2], '--tag-light-ink': tagFills[kind][3],
  } as CSSProperties,
});

/** Time left until `at`. Ticks each second only in the last minute or two. */
function TimeLeft({ at }: { at: string }) {
  const [now, setNow] = useState(() => Date.now());
  const near = Date.parse(at) - now < 120_000;
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), near ? 1000 : 15_000);
    return () => window.clearInterval(id);
  }, [near]);
  return <>{timeLeft(at, now)}</>;
}

/** The pill's second line: a word tag, then the detail or a countdown. */
function ActivityLine({ kind, detail, startsAt }: { kind: ActivityKind; detail?: string; startsAt?: string }) {
  const { t } = useTranslation();
  const [before, after] = t('stories.activity.inTime', { time: '\n', defaultValue: 'in {{time}}' }).split('\n');
  return (
    <span data-st-line>
      <span data-st-tag={isSoftTag(kind) ? 'soft' : 'solid'}>{tagWord(kind, t)}</span>
      {startsAt ? <span data-st-detail>{before}<TimeLeft at={startsAt} />{after}</span> : detail && <span data-st-detail>{detail}</span>}
    </span>
  );
}

/** Faces only: a short word for it on the face, scheduled or not. Its width goes on
    the tile, which cuts the face and ring out around it (stories.css). The row's
    menu can hide them all. */
function FaceTag({ kind }: { kind: ActivityKind }) {
  return useActivityShelfPreferences().tagsHidden ? null : <FaceTagWord kind={kind} />;
}

function FaceTagWord({ kind }: { kind: ActivityKind }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const tag = ref.current;
    if (!tag || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.borderBoxSize?.[0]?.inlineSize ?? tag.offsetWidth;
      if (width) tag.parentElement?.style.setProperty('--tag-width', `${width}px`);
    });
    observer.observe(tag, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);
  return <span ref={ref} data-st-face-tag data-st-tag={isSoftTag(kind) ? 'soft' : 'solid'} aria-hidden="true">{shortTag(kind, t)}</span>;
}

/** Scheduled Stages, Lives and events count down; everything else says its detail. */
const countdownOf = (row: Extra) => (row.kind === 'event' || row.kind.startsWith('scheduled') ? row.at : undefined);

function ShelfAvatar({ src }: { src?: string | null }) {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  return src && brokenSrc !== src ? (
    <img data-st-avatar src={src} alt="" draggable={false} onError={() => setBrokenSrc(src)} />
  ) : (
    <span data-st-avatar aria-hidden="true" />
  );
}

const faceSrc = ({ address, avatar }: PlaceFace) => (avatar && buildAvatarUrl(address, avatar, deviceWidth(52))) || buildAvatarCdnFallbackUrl(address, undefined);
const facesOf = (faces: PlaceFace[]) => faces.map(faceSrc).filter((src): src is string => !!src);

function PlaceFaceImage({ src }: { src?: string | null }) {
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  return src && brokenSrc !== src ? <img src={src} alt="" draggable={false} onError={() => setBrokenSrc(src)} /> : <i />;
}

/** One place with many people in it: up to three faces in one ring, then how many more. */
function PlaceTile({ kind, name, detail, faces, people, cover, seen, avatarsOnly, onOpen, onMenu }: {
  kind: 'square' | 'lobby'; name: string; detail: string; faces: PlaceFace[]; people: number;
  /** Stands in when nobody inside can be shown. */
  cover?: string;
  seen: boolean; avatarsOnly: boolean; onOpen: (el: HTMLElement) => void; onMenu: OpenActivityMenu;
}) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState<string[]>([]);
  const square = kind === 'square';
  const up = (square ? faces.filter(face => !broken.includes(faceSrc(face) || '')) : faces).slice(0, PLACE_FACES);
  const rest = square && !avatarsOnly ? 0 : Math.max(0, people - up.length);
  const more = (up.length ? '+' : '') + formatCount(rest);
  const circles = Math.max(1, up.length) + (rest ? 1 : 0);
  return (
    <button type="button" data-story-tile data-kind="place" {...activityTag(kind)} data-seen={seen} aria-label={`${name}, ${tagWord(kind, t)}, ${detail}`} onClick={e => onOpen(e.currentTarget)} {...menuEvents(onMenu)}>
      <span data-st-avatar data-st-crowd={circles}>
        {square && up.length ? up.map(face => {
          const src = faceSrc(face) || '';
          return <img key={face.address} src={src} alt="" draggable={false} onError={() => setBroken(old => [...old, src])} />;
        }) : up.length ? up.map(face => <PlaceFaceImage key={face.address} src={faceSrc(face)} />) : <PlaceFaceImage src={cover} />}
        {rest > 0 && <b data-long={more.length > 4 || undefined}><bdi dir="ltr">{more}</bdi></b>}
      </span>
      {avatarsOnly && <FaceTag kind={kind} />}
      {!avatarsOnly && <span data-st-text>
        <span data-st-label><span data-st-name>{name}</span></span>
        <ActivityLine kind={kind} detail={detail} />
      </span>}
    </button>
  );
}

function MeTile({ address, handle, avatar, entry, seen, processing, pending, onAdd, onOpen, onMenu, avatarsOnly, plus }: {
  handle: string;
  avatarsOnly: boolean;
  plus: boolean;
  address: string;
  avatar: string | null;
  entry: ShelfEntry | null;
  seen: boolean;
  processing: boolean;
  pending: ReturnType<typeof useStoriesStore.getState>['pending'];
  onAdd: () => void;
  onOpen: (el: HTMLElement) => void;
  onMenu?: OpenActivityMenu;
}) {
  const { t } = useTranslation();
  const face = avatar ? buildAvatarUrl(address, avatar, deviceWidth(52)) : buildAvatarCdnFallbackUrl(address, undefined);
  const busy = pending && pending.state !== 'failed';
  const failed = pending?.state === 'failed';
  const fill = busy ? `${Math.max(6, pending.state === 'processing' ? 100 : pending.progress)}%` : undefined;
  const you = handle || t('stories.you', { defaultValue: 'You' });

  return (
    <button
      type="button"
      data-story-tile
      data-kind="me"
      data-plus={plus || undefined}
      data-seen={seen}
      {...activityTag('moment')}
      aria-label={you}
      {...(onMenu && menuEvents(onMenu))}
      onClick={e => (entry && !pending ? onOpen(e.currentTarget) : !busy ? (pending?.retry ? pending.retry() : onAdd()) : undefined)}
    >
      {failed && !avatarsOnly ? <span data-st-avatar className="grid place-items-center"><Refresh className="w-5 h-5" /></span> : <ShelfAvatar src={face} />}
      {avatarsOnly && <FaceTag kind="moment" />}
      {!avatarsOnly && <span data-st-text>
        {address ? <TileIdentity address={address} username={null} displayName={you} /> : <span data-st-label><span data-st-name>{you}</span></span>}
        {!failed && !busy && !processing && <ActivityLine kind="moment" detail={elapsed(entry?.latestAt)} />}
        {(failed || busy || processing) && (
          <span data-st-line>
            {failed
              ? t('stories.tapToRetry', { defaultValue: 'Tap to retry' })
              : t('stories.posting', { defaultValue: 'Posting…' })}
          </span>
        )}
      </span>}
      {fill && <span data-st-fill style={{ '--st-upload-progress': fill } as CSSProperties} />}
    </button>
  );
}

/**
 * One person's badge, from the tile's own payload when it has one, else looked
 * up by wallet. Every tile asks the same way, so no kind of activity draws a
 * name without its badge.
 */
function useTileBadge(address: string, username: string | null, live?: LiveNowItem) {
  const account = useBadgeBalance(address, live?.badgeBalance);
  const url = useNameBadgeUrl({
    address,
    hidden: !!live?.hideBadgeAndBalance || !!account.hideBadgeAndBalance,
    badgeBalance: live?.badgeBalance ?? account.badgeBalance,
    badgeLock: live?.badgeLock ?? account.badgeLock,
    username: username || account.username,
    lookupId: address,
  });
  return { account, url };
}

function TileIdentity({ address, username, displayName, live }: {
  address: string;
  username: string | null;
  displayName?: string | null;
  live?: LiveNowItem;
}) {
  const { account, url } = useTileBadge(address, username, live);
  const label = displayName?.trim() || account.displayName?.trim() || handleOf({ address, username: username || account.username || null });
  const nameRef = useSnugName(label, url);
  return (
    <span data-st-label>
      <span data-st-name ref={nameRef} dir="auto">{label}</span>
      <NameBadgeStill src={url} />
    </span>
  );
}

function LiveTile({ item, seen, plus, avatarsOnly, onOpen, onMenu }: { item: LiveNowItem; seen: boolean; plus: boolean; avatarsOnly: boolean; onOpen: (el: HTMLElement) => void; onMenu: OpenActivityMenu }) {
  const { t } = useTranslation();
  const face = faceUrlOf(item);
  const line = item.kind === 'stage'
    ? [item.count && t('liveAudience.hereCount', { formatted: formatCount(item.count), defaultValue: '{{formatted}} here' })]
    : [
        item.count && t('liveAudience.hereCount', { formatted: formatCount(item.count), defaultValue: '{{formatted}} here' }),
        item.views != null ? t('stories.spot.views', { count: item.views, n: formatCount(item.views) }) : '',
      ];
  return (
    <button type="button" data-story-tile data-kind="live" data-plus={plus || undefined} {...activityTag(item.kind)} data-seen={seen} onClick={e => onOpen(e.currentTarget)} aria-label={item.title || personName(item)} {...menuEvents(onMenu)}>
      <ShelfAvatar src={face} />
      {avatarsOnly && <FaceTag kind={item.kind} />}
      {!avatarsOnly && <span data-st-text>
        <TileIdentity address={item.wallet} username={item.username} displayName={item.displayName} live={item} />
        <ActivityLine kind={item.kind} detail={line.find(Boolean) || undefined} />
      </span>}
    </button>
  );
}

function PersonTile({ entry, seen, avatarsOnly, onOpen, onMenu }: { entry: ShelfEntry; seen: boolean; avatarsOnly: boolean; onOpen: (el: HTMLElement) => void; onMenu: OpenActivityMenu }) {
  const a = entry.author;
  const name = personHandle(a) || nameOf(a);
  const face = a.avatarImageUrl ? buildAvatarUrl(a.address, a.avatarImageUrl, deviceWidth(52)) : buildAvatarCdnFallbackUrl(a.address, undefined);
  return (
    <button
      type="button"
      data-story-tile
      data-kind="person"
      {...activityTag('moment')}
      data-seen={seen}
      data-close-friends={entry.closeFriends && !entry.own ? '' : undefined}
      onClick={e => onOpen(e.currentTarget)}
      {...menuEvents(onMenu)}
      aria-label={name}
    >
      <ShelfAvatar src={face} />
      {avatarsOnly && <FaceTag kind="moment" />}
      {!avatarsOnly && <span data-st-text>
        <TileIdentity address={a.address} username={a.username} displayName={name} />
        <ActivityLine kind="moment" detail={elapsed(entry.latestAt)} />
      </span>}
    </button>
  );
}
