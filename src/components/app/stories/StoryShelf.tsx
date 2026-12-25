import { byLatest, colors, detailOf, elapsed, isSoftTag, RIFTN_ACCOUNT, tagFills, tagWord, timeLeft, type ActivityKind, type Extra } from './activity';
import { activityItem, groupFor, type ActivityPlay } from './activity-play';
import { useExtraActivity } from './useExtraActivity';
import { JACKPOT_FACE, JACKPOT_KEY, JACKPOT_PATH, JACKPOT_SCENE } from '@/lib/jackpot-shelf';
import { TV_FACE, TV_SCENE, tvKey, tvPath } from '@/lib/shelf-tv';
import { tvSound } from '@/lib/tv-sound';
import { openedVideoMuted } from '@/lib/video-preferences';
import { tokenLabel } from '@/lib/token-label';
import { roomPlace, useGameLobbies, useGameLobbiesLoading } from '@/hooks/use-game-lobbies';
import { useIsDesktopViewport } from '@/hooks/use-is-desktop';
import { isPhoneWelcome } from '@/hooks/use-welcome-focus';
import { lobbyFace, useLobbyDetails } from '@/components/app/arcade/LobbyDetails';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { personHandle, personName } from '@/lib/person-name';
import Refresh from '@/components/ui/cut-icons/refresh';
import { useBadgeBalance } from '@/hooks/use-badge-balance';
import { useNameBadgeUrl } from '@/hooks/use-name-badge-url';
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
import { expectedRowLook, rememberRowLook, rowOwner, savedActivityRow, saveActivityRow, useSteadyRow, type ActivityRow, type RowLook } from '@/lib/activity-first-paint';
import { expectedShelfSeat, rememberShelfSeat, type ShelfSeat } from '@/lib/story-shelf-seat';
import { useImmersiveDesktop } from '@/lib/feed-view-mode';
import { useTodayBarHidden } from '@/lib/today-bar';
import { markActivityViewed, useViewedActivity } from '@/lib/activity-viewed';
import { StoryCreatePill, StoryCreateTile } from './StoryCreatePill';
import { formatCount } from '@/lib/format-count';
import { useActivityShelfPreferences } from '@/lib/activity-shelf-preferences';
import { activityMenuEvents as menuEvents, useActivityMenu } from '@/hooks/use-activity-menu';
import type { ActivityTarget } from './ActivityShelfMenu';
import '@/styles/stories.css';
import '@/styles/live-ripple.css';

const ActivityShelfMenu = lazy(() => import('./ActivityShelfMenu').then(module => ({ default: module.ActivityShelfMenu })));

export function StoryShelf({ showCreateAboveActivity = false }: { showCreateAboveActivity?: boolean }) {
  const { hidden, dismissed } = useActivityShelfPreferences();
  const todayHidden = useTodayBarHidden();
  useEffect(() => {
    if (hidden) rememberShelfSeat(todayHidden ? 'none' : 'ask');
  }, [hidden, todayHidden]);
  if (hidden) return todayHidden ? null : <StoryCreatePill />;
  return <VisibleStoryShelf dismissed={dismissed} todayHidden={todayHidden} showCreateAboveActivity={showCreateAboveActivity} />;
}

const EMPTY_ROW: ActivityRow = { live: [], rooms: [], extras: [], jackpot: null, tv: null, storiesEnabled: false };

type OpenActivityMenu = Parameters<typeof menuEvents>[0];

const liveKey = (item: LiveNowItem) => `${item.kind}:${item.id}`;

function VisibleStoryShelf({ dismissed, todayHidden, showCreateAboveActivity }: {
  dismissed: string[];
  todayHidden: boolean;
  showCreateAboveActivity: boolean;
}) {
  const { view, tagsHidden } = useActivityShelfPreferences();
  const { t, i18n } = useTranslation();
  const { isAuthenticated, walletAddress, user, openLoginModal } = useAuth();
  const { items: liveNow, open: openLive, loading: liveLoading } = useLiveNowItems();
  const isDesktop = useIsDesktopViewport();
  const immersiveDesktop = useImmersiveDesktop();
  const canSeeMature = useHomeMatureAllowed();
  const roomsNow = useGameLobbies();
  const roomsLoading = useGameLobbiesLoading();
  const owner = rowOwner(isAuthenticated ? walletAddress : null, canSeeMature);
  const saved = useMemo(() => savedActivityRow(owner), [owner]);
  const { rows: extrasNow, jackpot: jackpotNow, openJackpot: goJackpot, tv: tvNow, openTv: goTv, openRow, loading: extrasLoading } = useExtraActivity(walletAddress || '', true, !saved);
  const liveHosts = [...new Set(liveNow.map(item => (item.wallet || '').toLowerCase()).filter(Boolean).concat(roomsNow.map(room => room.hostAddress.toLowerCase()), extrasNow.map(row => row.wallet.toLowerCase())))].slice(0, 100).sort().join(',');
  const { storiesEnabled: storiesOn, storiesSettingLoading } = useStoriesEnabled();
  const { data: shelfNow, isLoading, isFetching, isError } = useStoryShelf(liveHosts, canSeeMature, storiesOn || !!liveHosts, liveLoading || extrasLoading);
  // The shelf checks the hosts of everything else once they are all in, so
  // the row is complete when that check is back.
  const vetting = !!shelfNow && !isError && (shelfNow.askedHosts ?? '') !== liveHosts;
  const ready = !storiesSettingLoading && !(isLoading && !shelfNow) && !isFetching && !liveLoading && !extrasLoading && !roomsLoading && !vetting;
  const row = useSteadyRow({ live: liveNow, rooms: roomsNow, extras: extrasNow, jackpot: jackpotNow, tv: tvNow, storiesEnabled: storiesOn, data: shelfNow }, ready, owner, saved);
  const holding = !row;
  const { live, rooms, extras: rows, jackpot: jackpotUp, tv: tvUp, storiesEnabled, data } = row ?? EMPTY_ROW;
  const extras = rows.map(one => one.open ? one : { ...one, open: () => openRow(one) });
  const lobbies = rooms.filter(room => !dismissed.includes("lobby:" + room.code) && data?.liveHosts?.includes(room.hostAddress.toLowerCase()));
  const more = extras.filter(row => data?.liveHosts?.includes(row.wallet.toLowerCase()) && !dismissed.includes(row.kind + ":" + row.id) && !live.some(item => item.id === row.id));
  const jackpot = jackpotUp && !dismissed.includes(JACKPOT_KEY) ? jackpotUp : null;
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
  const { request: menu, open: openMenu, close: closeMenu } = useActivityMenu();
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

  // Fetch the viewer's code while the shelf is on screen, so the first tap opens at once.
  const hasMoments = watchable.length > 0;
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
        if (!cancelled && !document.hidden) return m.loadStoryViewer();
      }).catch(() => { /* Retry on demand. */ });
    };
    const id = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(warm);
      else warm();
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [storiesEnabled, hasMoments]);

  const hidden = (!storiesEnabled || (!isAuthenticated && others.length === 0)) && eligibleLive.length === 0 && lobbies.length === 0 && more.length === 0 && !jackpot && !tv;
  // Signed in and nobody has a Moment up (yours included): a thin pill that
  // invites you to create takes the row's place instead of a lone tile.
  const hasOwnMoment = !!own?.items.some(item => !dismissed.includes(`story:${item.id}`));
  const bare = storiesEnabled && isAuthenticated && !pending && !hasOwnMoment
    && others.length === 0 && eligibleLive.length === 0 && lobbies.length === 0 && more.length === 0 && !jackpot && !tv;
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
  }, [!complete, owner, live, rooms, rows, jackpotUp?.phase, tvUp?.id, storiesEnabled, data, seat]);
  const rowRef = useRef<HTMLDivElement>(null);
  useFacesTogether(rowRef, holding);
  // The loading skeletons read this to hold the right seat on the next visit.
  useEffect(() => {
    if (!holding) rememberShelfSeat(seat);
  }, [holding, seat]);
  if (holding) {
    const seats = expectedRowLook(isDesktop);
    const faces = view === 'faces' || (view === 'auto' && seats.faces);
    const lastSeat = heldSeat.current;
    if (lastSeat === 'none') return showCreateBar ? createPill() : null;
    const reserveBar = (lastSeat === 'both' || lastSeat === 'ask') && !todayHidden && !isAuthenticated;
    const placeholder = reserveBar ? <div aria-hidden="true" className="home-skeleton-block h-12 mt-[2px] mb-3 rounded-xl" /> : null;
    if (lastSeat === 'ask') return isAuthenticated ? createPill() : placeholder;
    return (
      <>
        {showCreateBar ? createBar : placeholder}
        <div ref={rowRef} data-stories data-story-shelf data-no-swipe data-no-pull role="group" aria-label={t('nav.activity', { defaultValue: 'Activity' })} aria-busy="true" data-avatars-only={faces || undefined} {...menuEvents(openMenu)}>
          {isAuthenticated && !showCreateBar && <StoryCreateTile />}
          {Array.from({ length: seats.count }, (_, index) => <LoadingPill key={index} />)}
        </div>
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
  const liveOne = eligibleLive.filter(item => firstFor(item.wallet));
  const lobbyOne = lobbies.filter(room => firstFor(room.hostAddress));
  const shownOthers = (storiesEnabled ? others : []).filter(entry => firstFor(entry.author.address));
  const moreOne = more.filter(row => firstFor(row.wallet));
  const rest = [
    ...shownOthers.map(entry => ({ at: entry.latestAt, wallet: entry.author.address, entry, row: null })),
    ...moreOne.map(row => ({ at: row.at, wallet: row.wallet, entry: null, row })),
  ].sort(byLatest(Date.now()));
  // Replays close the row, with live TV just before them (owner 2026-12-24).
  const isReplay = ({ row }: (typeof rest)[number]) => row?.kind === 'replay';
  const beforeTv = rest.filter(one => !isReplay(one));
  const replays = rest.filter(isReplay);
  const upCount = (showMe ? 1 : 0) + liveOne.length + lobbyOne.length + (jackpot ? 1 : 0) + (tv ? 1 : 0) + shownOthers.length + moreOne.length;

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
        show: { type: 'event', eventId: row.id, at: row.at, place: row.place, going: row.going },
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
  // The jackpot is Riftn's own: it has a tile of its own, never a person's.
  const jackpotKey = jackpot?.phase === 'won' ? JACKPOT_KEY + ':won' : JACKPOT_KEY;
  const jackpotPrize = jackpot ? `${jackpot.prize.toLocaleString(i18n.language)} ${tokenLabel()}` : '';
  const openJackpot = () => { leaveTo(JACKPOT_PATH); goJackpot(); };
  const jackpotEntry = (): ShelfEntry => {
    const author: StoryAuthor = { address: RIFTN_ACCOUNT, username: null, displayName: t('jackpotPage.title', { defaultValue: 'Christmas Jackpot' }), avatarImageUrl: null };
    return { author, own: false, following: false, seen: false, latestAt: null, items: [activityItem(author, jackpotKey, null, JACKPOT_SCENE, {
      kind: 'jackpot', hideIds: [JACKPOT_KEY], detail: jackpotPrize, when: t('jackpotPage.eyebrow', { defaultValue: 'One night. One winner.' }), show: { type: 'jackpot' }, house: { face: JACKPOT_FACE }, share: JACKPOT_PATH,
      main: { label: t('stories.play.seeJackpot', { defaultValue: 'See the jackpot' }), icon: 'go', run: openJackpot },
    })] };
  };
  // The TV channel most people are watching, with the number it shows itself.
  const tvId = tv ? tvKey(tv.id) : '';
  const tvLine = tv?.watching ? t('stories.spot.watching', { n: formatCount(tv.watching), defaultValue: '{{n}} watching' }) : onNow;
  const openTv = () => {
    // Heard in the preview, heard on the TV page.
    if (useStoriesStore.getState().viewer) tvSound.off = openedVideoMuted();
    leaveTo('/tv');
    goTv();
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
    for (const room of lobbies) {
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
    // Row order: you, lives, lobbies, the rest newest first, TV, replays. Each person
    // opens on what their tile shows, then the rest of what they have up.
    const leadOf = ({ wallet, row }: (typeof rest)[number]) => ({ address: wallet, lead: row ? row.kind + ':' + row.id : 'moment' });
    const rowOrder = [
      ...(showMe && walletAddress ? [{ address: walletAddress, lead: 'moment' }] : []),
      ...liveOne.map(item => ({ address: item.wallet, lead: liveKey(item) })),
      ...lobbyOne.map(room => ({ address: room.hostAddress, lead: 'lobby:' + room.code })),
      ...(jackpot ? [{ address: '', lead: jackpotKey }] : []),
      ...beforeTv.map(leadOf),
      ...(tv ? [{ address: tvId, lead: tvId }] : []),
      ...replays.map(leadOf),
    ];
    return rowOrder.flatMap(({ address, lead }) => {
      if (jackpot && lead === jackpotKey) return [jackpotEntry()];
      if (tv && lead === tvId) return [tvEntry(tv)];
      const p = people.get(address.toLowerCase());
      return p ? [groupFor(p.author, p.stories, p.activity, p.base, lead)] : [];
    }).filter(entry => entry.items.length > 0);
  };
  const openPlaylist = (address: string | null | undefined, el?: HTMLElement | null, fallback?: () => void) => {
    const playlist = buildPlaylist();
    const index = playlist.findIndex(entry => address === JACKPOT_KEY ? entry.items[0].activity?.kind === 'jackpot'
      : entry.items[0].activity?.kind !== 'jackpot' && entry.author.address === (address || '').toLowerCase());
    if (index < 0) return fallback?.();
    openViewer(playlist, index, { item: startIndex(playlist[index]), from: el?.getBoundingClientRect() ?? null });
  };

  // Faces only draws no names, badges or times, so nothing is built, looked up
  // or downloaded for them.
  // Desktop has room for twice the pills, so the row stays full pills up to 12
  // there and only turns into single avatars past that (6 on phones).
  // Immersive's wider desktop feed keeps them up to 25 (owner 2026-12-22).
  // The row's menu can fix either look, whatever the count.
  const avatarsOnly = view === 'faces' || (view === 'auto' && upCount > (isDesktop ? (immersiveDesktop ? 25 : 12) : 6));
  look.current = { faces: avatarsOnly, count: upCount, create: storiesEnabled && isAuthenticated && !showCreateBar };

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
        {storiesEnabled && isAuthenticated && !showCreateBar && <StoryCreateTile />}
        {showMe && (
          <MeTile
            avatarsOnly={avatarsOnly}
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
        {liveOne.map(item => (
          <LiveTile key={liveKey(item)} item={item} seen={item.kind === 'stage' && viewed.has(liveKey(item))} avatarsOnly={avatarsOnly} onOpen={el => openPlaylist(item.wallet, el, viewing(liveKey(item), () => openLive(item)))}
            onMenu={event => openMenu(event, {
              kind: item.kind, ids: [liveKey(item)], open: viewing(liveKey(item), () => openLive(item)),
              creator: { address: item.wallet, name: item.displayName || item.username },
            })} />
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
        {jackpot && (
          <button type="button" data-story-tile data-kind="person" {...activityTag('jackpot')} data-seen={viewed.has(jackpotKey)} aria-label={`${tagWord('jackpot', t)}, ${jackpotPrize}`}
            onClick={e => openPlaylist(JACKPOT_KEY, e.currentTarget, openJackpot)}
            {...menuEvents(event => openMenu(event, { kind: 'activity', ids: [JACKPOT_KEY], open: viewing(jackpotKey, openJackpot) }))}>
            <ShelfAvatar src={JACKPOT_FACE} />
            {avatarsOnly && <FaceTag kind="jackpot" />}
            {!avatarsOnly && <span data-st-text>
              <span data-st-label><span data-st-name>{jackpot.winner ? personName(jackpot.winner) : jackpotPrize}</span></span>
              <ActivityLine kind="jackpot" startsAt={jackpot.phase === 'open' ? jackpot.drawAt : undefined}
                detail={jackpot.phase === 'open' ? undefined : jackpot.phase === 'won' ? jackpot.prize.toLocaleString(i18n.language) : t('events.now', { defaultValue: 'Now' })} />
            </span>}
          </button>
        )}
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
        {replays.map(restTile)}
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
let painted = false;

/** The first row of a visit is drawn in: ring, face, then word tag (stories.css). */
function paintRow(row: HTMLElement) {
  if (painted) return undefined;
  painted = true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
  const tiles = [...row.querySelectorAll<HTMLElement>('[data-story-tile][data-activity]')].slice(0, PAINTED_TILES);
  tiles.forEach((tile, index) => {
    tile.style.setProperty('--st-i', String(index));
    tile.dataset.paint = '';
  });
  const done = () => tiles.forEach(tile => {
    tile.style.removeProperty('--st-i');
    delete tile.dataset.paint;
  });
  const id = window.setTimeout(done, PAINT_MS + PAINT_STEP_MS * tiles.length);
  return () => { window.clearTimeout(id); done(); };
}

/**
 * The first faces start together. Until the pictures at the front of the row
 * are here (or a slow one has had its time) the tiles look like empty seats.
 */
function useFacesTogether(rowRef: RefObject<HTMLDivElement>, holding: boolean) {
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (holding || !row) return;
    const waiting = [...row.querySelectorAll<HTMLImageElement>('img[data-st-avatar]')].slice(0, PAINTED_TILES).filter(img => !img.complete);
    if (!waiting.length) return paintRow(row);
    row.dataset.facesLoading = '';
    let stopPaint: (() => void) | undefined;
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      delete row.dataset.facesLoading;
      stopPaint = paintRow(row);
    };
    const id = window.setTimeout(show, 1200);
    void Promise.all(waiting.map(img => new Promise(done => {
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }))).then(show);
    return () => {
      window.clearTimeout(id);
      shown = true;
      delete row.dataset.facesLoading;
      stopPaint?.();
    };
  }, [rowRef, holding]);
}

function LoadingPill() {
  return (
    <div data-story-tile data-st-loading aria-hidden="true">
      <span data-st-avatar />
      <span data-st-text><span /><span /></span>
    </div>
  );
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

/** Faces only: the same word on the face, scheduled or not. Its width goes on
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
  return <span ref={ref} data-st-face-tag data-st-tag={isSoftTag(kind) ? 'soft' : 'solid'} aria-hidden="true">{tagWord(kind, t)}</span>;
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

function MeTile({ address, handle, avatar, entry, seen, processing, pending, onAdd, onOpen, onMenu, avatarsOnly }: {
  handle: string;
  avatarsOnly: boolean;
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
  return (
    <span data-st-label>
      <span data-st-name>{label}</span>
      <NameBadgeStill src={url} />
    </span>
  );
}

function LiveTile({ item, seen, avatarsOnly, onOpen, onMenu }: { item: LiveNowItem; seen: boolean; avatarsOnly: boolean; onOpen: (el: HTMLElement) => void; onMenu: OpenActivityMenu }) {
  const { t } = useTranslation();
  const face = faceUrlOf(item);
  const line = item.kind === 'stage'
    ? [item.count && t('stories.play.going', { n: item.count, defaultValue: '{{n}} going' })]
    : [
        item.count && t('stories.spot.watching', { n: item.count, defaultValue: '{{n}} watching' }),
        item.views != null ? t('stories.spot.views', { count: item.views, n: formatCount(item.views) }) : '',
      ];
  return (
    <button type="button" data-story-tile data-kind="live" {...activityTag(item.kind)} data-seen={seen} onClick={e => onOpen(e.currentTarget)} aria-label={item.title || personName(item)} {...menuEvents(onMenu)}>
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
