import { useTranslation as _useCopy } from 'react-i18next';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
/**
 * Arcade game player
 * ==================
 * `/arcade/:slug` — one game, the whole viewport, nothing else.
 *
 * This is a STANDALONE route, outside AppLayout. The sidebars and the header
 * are the right frame for a feed and the wrong one for a game: all three of
 * these want the full window, two of them take the pointer, and one of them
 * runs a post chain that has to share a frame budget with whatever else is on
 * screen. So the app chrome steps aside and the host draws no exit of its own:
 * the browser's own Back is always there, and each game's pause menu has a
 * close that routes through the exit bridge below.
 *
 * Everything game-specific — the URL and its settings, the boot shape, the
 * preflight — comes from `config/arcade-games`. This component knows how to
 * host a sandboxed game and nothing about any particular one.
 *
 * WHY AN IFRAME AND NOT AN IMPORT
 * -------------------------------
 * Each game is a separate Vite app pinned to its own Three.js (r170, r180,
 * r185) against this app's 0.181, and one is on React 19. The frame keeps the
 * dependency trees from ever meeting and keeps megabytes of engine out of the
 * entry bundle until somebody actually plays. `allow-same-origin` is withheld,
 * so third-party code served from our own origin still cannot reach app
 * storage, cookies or the parent DOM — see ARCADE_SANDBOX for what that costs
 * and how the vendored builds pay for it.
 */

import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTrenchstarHost } from '@/lib/trenchstar-host';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Loader2 } from "lucide-react";

import { SEOHead } from '@/components/SEOHead';
import { AppState } from '@/components/app/AppState';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { dropCurtain, lowerCurtain, raiseCurtain } from '@/components/app/arcade/loaders/curtain';
import { GameOpen } from '@/components/app/arcade/loaders/GameOpen';
import { askSignIn } from '@/lib/ask-sign-in';
import { useGameExitRequest } from '@/lib/game-exit-request';
import { useGameSaves } from '@/lib/game-save-bridge';
import { useGameStore } from '@/lib/game-store-bridge';
import { useTideCup } from '@/lib/tide-cup-bridge';
import { useGameHostBridge } from '@/lib/game-host-bridge';
import { useGameRun } from '@/lib/game-run-report';
import { formatProgress } from '@/lib/api/arcade-leaderboard';
import { scheduleBackgroundResume, setBackgroundPaused } from '@/lib/background-gate';
import { ARCADE_SANDBOX, getArcadeGame, type ArcadeGame, type ArcadeGameCapability } from '@/config/arcade-games';
import { useKidsModeLock } from '@/hooks/use-kids-mode';
import { getAuthToken } from '@/lib/api/dehub';
import { parsePresenceRequest } from '@/lib/map-presence';
import { gameVoice, type VoiceRoster, type VoiceVolumes } from '@/lib/game-voice/game-voice';
import { useArcadeTime } from '@/hooks/use-arcade-time';
import { useChadEntry } from '@/hooks/use-chad-entry';
import { chadEntryCopy } from '@/i18n/chad-entry-copy';
import { useAfterRun } from '@/lib/after-run';
import { GameTokens } from '@/components/app/arcade/GameTokens';
import { ArcadeGameGoLive } from '@/components/app/arcade/ArcadeGoLive';
import { cleanRoomCode, onlineLink, useArenaSession, type ArenaChoice } from '@/lib/arena/arena-session';

const MAP_PRESENCE_ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL || 'https://aigxuutjaqsywioxjefr.supabase.co'}/functions/v1/map-presence`;

/** A game that never says it is ready is shown anyway, well past the slowest start measured. */
const BOOT_CAP_MS = 180000;

/**
 * The real composer, opened over the game when a game asks for it.
 *
 * Lazy for the same reason every other mount of it is: PostModal reaches
 * usePostForm, which reaches the wallet and contract stack. A player who never
 * touches Trenchstar's desk must not pay for that in the arcade bundle —
 * scripts/check-entry-bundle.mjs fails the build if it leaks in.
 */
// Solo games can start without the room, voice controls or results board.
const ArenaLobby = React.lazy(() => import('@/components/app/arcade/ArenaLobby').then(m => ({ default: m.ArenaLobby })));
const GameVoiceBar = React.lazy(() => import('@/components/app/arcade/GameVoiceBar').then(m => ({ default: m.GameVoiceBar })));
const ArcadeLeaderboard = React.lazy(() => import('@/components/app/arcade/ArcadeLeaderboard').then(m => ({ default: m.ArcadeLeaderboard })));
const GameTopup = React.lazy(() => import('@/components/app/arcade/GameTopup').then(m => ({ default: m.GameTopup })));
const PostModal = React.lazy(() =>
  import('@/features/post/PostModal').then((m) => ({ default: m.PostModal })),
);

function NotInTheArcade() {
  const { t: _copy } = _useCopy();
  const navigate = useNavigate();
  return (
    <div data-theme-page-surface data-empty-panes className="relative z-[1] flex min-h-screen items-center justify-center bg-background px-3 text-foreground">
      <SEOHead title={_copy("copy.034c667c0011", { defaultValue: "Arcade | Riftn" })} noindex />
      <AppState
        icon="arcade"
        size="page"
        title={_copy('arcade.gameNotFound')}
        primaryAction={{ label: _copy("copy.90327bbe01ea", { defaultValue: "Back to the arcade" }), onClick: () => navigate('/arcade') }}
      />
    </div>
  );
}

/** How long somebody waits before they are offered to look for themselves. */
const OFFER_MS = 20_000;

/** What this page adds to the loading screen: how to play, what went wrong, and a way past it. */
function CurtainWords({ game, fault, onDismiss }: { game: ArcadeGame; fault: string; onDismiss: () => void }) {
  const { t: _copy } = _useCopy();
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOffered(true), OFFER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-8 text-center">
      {fault ? <p className="max-w-sm text-xs text-amber-400">{fault}</p> : null}
      {game.controls?.length ? (
        <ul data-game-controls aria-label={_copy("copy.799c26913574", { defaultValue: "Controls" })} className="max-w-[30rem] space-y-0.5 text-[13px] leading-snug text-zinc-200 [@media(max-height:700px),(pointer:coarse)]:hidden">
          {game.controls.map((line) => <li key={line}>{line}</li>)}
        </ul>
      ) : null}
      {offered ? (
        <button type="button" onClick={onDismiss} className="min-h-11 px-3 text-[13px] text-white underline-offset-2 hover:underline">
          {_copy("copy.33832e6712de", { defaultValue: "Hide this" })}
        </button>
      ) : null}
    </div>
  );
}

export default function ArcadeGamePage() {
  const { t: _copy, i18n } = _useCopy();
  const entryCopy = chadEntryCopy(i18n?.languages);
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const game = getArcadeGame(slug);
  const { walletAddress, user, openLoginModal, isLoading, isAuthenticated } = useAuth();
  const wallet = walletAddress?.toLowerCase() ?? null;
  const frameRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (slug !== 'kings-gambit') return;
    const openLobby = (event: MessageEvent) => {
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      if (event.data?.source === 'chess-game' && event.data.type === 'online') {
        navigate('/arcade/kings-gambit/online');
      }
    };
    window.addEventListener('message', openLobby);
    return () => window.removeEventListener('message', openLobby);
  }, [navigate, slug]);

  const configurePresenceFrame = useCallback(() => {
    if (!game?.socialPresence) return;
    frameRef.current?.contentWindow?.postMessage({
      source: 'social-presence-host', type: 'configure', endpoint: MAP_PRESENCE_ENDPOINT,
    }, '*');
  }, [game?.socialPresence]);

  useEffect(() => {
    if (!game?.socialPresence) return;
    const lifetime = new AbortController();
    let busy = false;
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const message = parsePresenceRequest(event.data);
      if (!message || busy) return;
      const target = frameRef.current?.contentWindow;
      const reply = (result: { error?: string; removed?: boolean }) => {
        if (lifetime.signal.aborted || target !== frameRef.current?.contentWindow) return;
        target?.postMessage({ source: 'social-presence-host', type: 'presence-result', requestId: message.requestId, ...result }, '*');
      };
      const token = getAuthToken();
      if (!token || !wallet) {
        reply({ error: _copy("copy.6e3e8fecb404", { defaultValue: "Sign in to place yourself on the globe." }) });
        askSignIn({ path: '/arcade/gods-eye' });
        return;
      }
      busy = true;
      try {
          const removing = message.type === 'presence-remove-requested';
          let coords = { latitude: message.latitude, longitude: message.longitude };
          if (!removing && message.latitude === undefined) {
            if (!navigator.geolocation) throw new Error(_copy("copy.7d8fbc624b73", { defaultValue: "Location is not available in this browser." }));
            coords = await new Promise<GeolocationCoordinates>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(({ coords: position }) => resolve(position),
                () => reject(new Error(_copy("copy.5c07dbf054bd", { defaultValue: "Location permission was not granted." }))),
                { enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 });
            });
          }
          if (lifetime.signal.aborted) return;
          const response = await fetch(MAP_PRESENCE_ENDPOINT, {
            method: removing ? 'DELETE' : 'POST',
            signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(15_000)]),
            headers: {
              'Content-Type': 'application/json',
              'x-dehub-token': token,
              'x-wallet-address': wallet,
            },
            body: removing ? undefined : JSON.stringify({
              latitude: coords.latitude,
              longitude: coords.longitude,
              precisionKm: 25,
              username: user?.username,
              avatarUrl: user?.avatarImageUrl || user?.avatarUrl || user?.avatar_url,
            }),
          });
          if (!response.ok) throw new Error('save failed');
          reply({ removed: removing });
      } catch (error) {
          reply({ error: error instanceof Error && error.message !== 'save failed' && error.name === 'Error'
            ? error.message : _copy("copy.971acf3159e1", { defaultValue: "Could not place you on the globe." }) });
      } finally { busy = false; }
    };
    window.addEventListener('message', onMessage);
    return () => { lifetime.abort(); window.removeEventListener('message', onMessage); };
  }, [game?.socialPresence, user, wallet, _copy]);

  // Resolved once per game. Re-running buildUrl on a render would change the
  // iframe's src and restart a boot that can take the better part of a minute.
  // Same for the preflight, which costs a throwaway GL context each call.
  // Online play, for the one game that has it. The player picks a way in on
  // the lobby; the frame is only mounted once that is settled, because the
  // room's seed is part of the game's URL and changing a URL restarts the boot.
  const [search] = useSearchParams();
  const invitedTo = game?.online ? cleanRoomCode(search.get('room')) : null;
  const [arenaChoice, setArenaChoice] = useState<ArenaChoice | null>(null);
  const [solo, setSolo] = useState(false);
  const [entered, setEntered] = useState(false);
  const arena = useArenaSession(frameRef, game?.online ? arenaChoice : null, onlineLink(game?.onlineKind));
  // A private room its host just made waits on the invite panel; every other
  // way in goes straight to the game.
  const hostingRoom = arenaChoice?.mode === 'private' && !arenaChoice.code && !invitedTo;
  const inLobby = Boolean(game?.online) && !solo && !(arena.room && (entered || !hostingRoom));
  const arenaSeed = arena.room?.seed ?? null;
  const openManual = Boolean(game?.manual) && search.get('manual') === '1';

  // Kids Mode has no chat anywhere: no microphone for the game, no voice bar.
  const kids = useKidsModeLock();
  const gameUrl = useMemo(() => {
    const built=game?.buildUrl() ?? '';
    // The game shows its own name on its pause menu; it is handed the listing's.
    const raw=game?.online?`${built}${built.includes('?')?'&':'?'}title=${encodeURIComponent(game.title)}`:built;
    if(game?.online&&arenaSeed!==null&&!solo)return `${raw}&mp=1&seed=${arenaSeed}`;
    if(game?.slug==='last-chad-standing'){
      const url = new URL(raw, window.location.origin);
      url.searchParams.set('arcade', '1');
      if (kids) url.searchParams.set('kids', '1');
      const room = search.get('room');
      if (room && /^[A-Z0-9]{4,8}$/.test(room)) url.searchParams.set('room', room);
      if (search.has('pot')) url.searchParams.set('pot', '1');
      return url.href;
    }
    if(kids&&game?.slug==='smashed')return `${raw}${raw.includes('?')?'&':'?'}kids=1`;
    if(game?.slug!=='trenchstar')return openManual?`${raw}#manual`:raw;
    const url=new URL(raw,window.location.origin);
    const params=new URLSearchParams(window.location.search);
    for(const key of ['room','symbol','lobby'])if(params.has(key))url.searchParams.set(key,params.get(key)!);
    return url.href;
  }, [game, arenaSeed, solo, openManual, kids, search]);
  useTrenchstarHost(game?.slug==='trenchstar',frameRef);
  // Chartopia's floor keeps its own socket inside the frame; it hands this page
  // the room's voice (who is in it, how loud) and the talking happens here, the
  // same as for the games whose socket lives on this page.
  const chartopiaVoice = game?.slug === 'trenchstar';
  useEffect(() => {
    if (!chartopiaVoice) return;
    let last = '';
    const syncSpeakers = () => {
      const state = gameVoice.getState();
      const uids = state.people.filter(p => p.here && p.speaking && !p.muted && p.gain > 0.02).map(p => p.uid);
      const message = { source: 'chartopia-speakers', uids, self: state.live && state.speaking };
      const payload = JSON.stringify(message);
      if (last === payload) return;
      last = payload;
      frameRef.current?.contentWindow?.postMessage(message, window.location.origin);
    };
    const unsubscribe = gameVoice.subscribe(syncSpeakers);
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frameRef.current?.contentWindow) return;
      const d = e.data as { source?: string; type?: string; ev?: string; data?: unknown } | null;
      if (!d || d.source !== 'chartopia-online' || d.type !== 'voice') return;
      if (d.ev === 'voice') gameVoice.roster((d.data as VoiceRoster | null) ?? null);
      else if (d.ev === 'vol') gameVoice.volumes(d.data as VoiceVolumes);
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      unsubscribe();
      gameVoice.roster(null);
    };
  }, [chartopiaVoice]);
  const checked = useMemo<ArcadeGameCapability>(() => game?.checkCapability() ?? { ok: true, reason: '', detail: '' }, [game]);
  // A slow machine is told so, and may still go in.
  const [tryAnyway, setTryAnyway] = useState(false);
  const cap = useMemo(() => (checked.canTry && tryAnyway ? { ...checked, ok: true } : checked), [checked, tryAnyway]);
  const holder = isAuthenticated ? wallet : null;
  const entry = useChadEntry(game?.slug === 'last-chad-standing' && cap.ok, holder);

  const [ready, setReady] = useState(false);
  const [fault, setFault] = useState('');

  // Readiness bridge, for the games that have one.
  useEffect(() => {
    const source = game?.readySource;
    if (!source) return;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { source?: string; type?: string; text?: string } | null;
      if (!d || d.source !== source) return;
      // Only the game's own frame may speak here: the `source` name in the
      // payload is something any page holding this window could write.
      if (e.source !== frameRef.current?.contentWindow) return;
      if (d.type === 'ready') setReady(true);
      else if (d.type === 'error') setFault(d.text ?? 'unknown');
      // Unknown types are tolerated rather than asserted on, so a stale
      // vendored index.html cannot break the host.
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [game?.readySource]);

  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => setReady(true), BOOT_CAP_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  // The loading screen went up with the tap. It goes when the game says it is
  // there, or at once when there is something else to show first.
  const playing = Boolean(game) && cap.ok && !inLobby && entry.allowed;
  const ownScreen = Boolean(game?.hasOwnBootScreen);
  const title = game?.title;
  const [curtain, setCurtain] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!slug || !title || !cap.ok || !entry.allowed) dropCurtain(true);
    else if (playing) {
      setCurtain(raiseCurtain(slug, title));
      if (ownScreen) lowerCurtain();
    }
  }, [slug, title, playing, ownScreen, cap.ok, entry.allowed]);
  useEffect(() => { if (playing && ready) dropCurtain(); }, [playing, ready]);

  // The close button inside the game's own settings/pause menu. With no host
  // chrome on screen, this and the browser's Back are the way out; it is also
  // the one that works while a pointer lock is held — see lib/game-exit-request.
  useGameExitRequest(
    game?.exitSource,
    frameRef,
    useCallback(() => navigate('/arcade'), [navigate]),
  );

  useGameSaves(game?.saves ? game.exitSource : undefined, game?.slug ?? '', frameRef);
  useArcadeTime(game?.slug ?? '', playing && Boolean(wallet));
  useAfterRun(game?.exitSource, game?.slug ?? '', frameRef, wallet);
  useTideCup(game?.cup ? game.exitSource : undefined, frameRef);

  // The store inside a game. It names a thing, this page asks the player, and
  // the server sets the price and keeps who owns what.
  const [toppingUp, setToppingUp] = useState(false);
  const refreshStore = useGameStore(game?.store ? game.exitSource : undefined, game?.slug ?? '', frameRef, wallet, kids, useCallback(() => setToppingUp(true), []));

  // "Take me to this post", "give me the feed", "here is what I typed" —
  // Trenchstar's desk monitors are Riftn, and neither the data nor the click
  // can reach the app from inside the frame: no allow-same-origin means no
  // window.open, no top navigation, and an `Origin: null` the API will never
  // answer. Paths are allowlisted, every fetch goes out uncredentialed, and a
  // composed post opens the REAL composer rather than being posted for the
  // frame — see lib/game-host-bridge.
  const [draft, setDraft] = useState<string | null>(null);
  // Mounted on first use and left mounted, so the close animation has
  // something to play on — the same shape AppLayout uses.
  const [composerMounted, setComposerMounted] = useState(false);
  const openComposer = useCallback((text: string) => {
    setComposerMounted(true);
    // A space rather than '' when the game sends nothing: PostModal only
    // resets and applies `initialText` when it is truthy, and an empty draft
    // still has to arrive at an empty composer rather than yesterday's.
    setDraft(text || ' ');
  }, []);
  useGameHostBridge(
    game?.exitSource,
    frameRef,
    useMemo(() => ({ address: wallet, onCompose: openComposer }), [wallet, openComposer]),
  );

  // The run bridge, for the games that keep a board. It opens a run on the
  // server when the game says one has started and closes it when the game says
  // it is over; `result` is what comes back, and drawing it is the only thing
  // this page does with a leaderboard while a game is on screen.
  //
  // Gated on being signed in as well as on the preflight: a board row is keyed
  // on a wallet, so with nobody signed in there is no row to write and no
  // reason to spend a request per checkpoint finding that out.
  const run = useGameRun(
    game?.leaderboard?.runSource,
    game?.slug ?? '',
    frameRef,
    cap.ok && Boolean(wallet),
  );

  useEffect(() => {
    // The game owns the viewport; stop the document scrolling behind it.
    const releaseScroll = lockBodyScroll('ArcadeGamePage');
    return () => {
      releaseScroll();
    };
  }, []);

  useEffect(() => {
    // Park any WebGL theme background for the duration. It is a full-screen
    // shader that would otherwise keep burning fill rate underneath an opaque
    // full-screen game, on the exact frame budget the game needs.
    setBackgroundPaused(true);
    // Deferred on the way out, so the background spins back up as this page
    // unmounts rather than competing with the game's teardown.
    return () => scheduleBackgroundResume();
  }, []);

  if (!game) return <NotInTheArcade />;

  return (
    <div className={cn("fixed inset-0 z-[100]", ownScreen && playing && !ready ? null : "bg-black")}>
      <SEOHead
        title={`${game.title} | Riftn Arcade`}
        description={game.description}
        // The game's own share card, not `game.art`. Two reasons: the worker
        // serves this card to crawlers and declares it 1200x630, so the SPA
        // must not name a different image at that size; and `art` is a WebP,
        // which several scrapers (X among them) will not render as a preview.
        // The capture stays the JSON-LD image, where a real screenshot belongs.
        image={`https://riftn.com/og/arcade-${game.slug}.jpg`}
        // Unlisted games are shared by link while they are tested, so they keep
        // the card but stay out of the index. The worker says the same.
        noindex={game.unlisted}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'VideoGame',
          name: game.title,
          description: game.description,
          url: `https://riftn.com/arcade/${game.slug}`,
          image: `https://riftn.com${game.art}`,
          applicationCategory: 'Game',
          gamePlatform: 'Web browser',
          operatingSystem: 'Any',
          playMode: game.online ? 'MultiPlayer' : 'SinglePlayer',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          ...(game.creator !== 'riftn' && game.credit.author
            ? { creator: { '@type': 'Person', name: game.credit.author } }
            : {}),
        }}
      />

      {!cap.ok ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
          {cap.reason ? <p className="text-xs font-semibold text-amber-400">{cap.reason}</p> : null}
          <p className="text-lg font-semibold text-white">
            {cap.canTry
              ? _copy('arcade.slowTitle', { defaultValue: '{{game}} may run slowly here', game: game.title })
              : <>{_copy("copy.956273c1f906", { defaultValue: "Cannot play " })}{game.title}</>}
          </p>
          <p className="max-w-md text-sm leading-relaxed text-zinc-400">{cap.detail}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {cap.canTry ? (
              <KitButton onClick={() => setTryAnyway(true)}>{_copy('loginModal.tryAnyway', { defaultValue: 'Try anyway' })}</KitButton>
            ) : null}
            <Link to="/arcade" data-kit-button="quiet">{_copy("copy.90327bbe01ea", { defaultValue: "Back to the arcade" })}</Link>
          </div>
        </div>
      ) : !entry.allowed ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white">
          {entry.checking || (isLoading && !holder) ? (
            <img className="w-full max-w-sm rounded-lg" src={game.art} alt={game.title} />
          ) : <>
            <p role="status">{entry.error ? entryCopy.offline : entryCopy.required}</p>
            {!holder ? (
              <KitButton onClick={() => openLoginModal({ path: window.location.pathname + window.location.search })}>
                {entryCopy.signIn}
              </KitButton>
            ) : <KitButton onClick={entry.retry}>{_copy('common.retry')}</KitButton>}
          </>}
          <Link className="inline-flex min-h-11 items-center" to="/arcade">{_copy('arcade.backToArcade')}</Link>
        </div>
      ) : inLobby ? (
        <Suspense fallback={null}>
          <ArenaLobby
            slug={game.slug}
            title={game.title}
            art={game.art}
            coop={game.onlineKind === 'coop'}
            signedIn={Boolean(wallet)}
            invitedTo={invitedTo}
            choice={arenaChoice}
            status={arena.status}
            error={arena.error}
            room={arena.room}
            onChoose={setArenaChoice}
            onSolo={() => { setArenaChoice(null); setSolo(true); }}
            onEnter={() => setEntered(true)}
            onSignIn={() => openLoginModal({ path: `/arcade/${game.slug}${invitedTo ? `?room=${invitedTo}` : ''}` })}
          />
          <GameOpen lobby />
        </Suspense>
      ) : (
        <iframe
          ref={frameRef}
          src={gameUrl}
          title={game.title}
          className="h-full w-full border-0"
          // The scheme most games have. A frame with another one than its page is white until it paints.
          style={{ colorScheme: 'normal' }}
          allow={kids ? game.allow.replace(/;\s*microphone/, '') : game.allow}
          // allow-same-origin is deliberately withheld for everything vendored
          // from outside — see ARCADE_SANDBOX. A game written in this repo may
          // name its own, and so may ours on a site of its own; the test names them.
          sandbox={game.sandbox ?? ARCADE_SANDBOX}
          // A game that says nothing itself has its menu up by the time its
          // page has loaded.
          onLoad={() => {
            if (game.slug === 'last-chad-standing' && entry.ticket) {
              frameRef.current?.contentWindow?.postMessage({ source: 'riftn-arcade', ticket: entry.ticket }, 'https://lastchadstanding.com');
            }
            configurePresenceFrame();
            if (!game.readySource) setReady(true);
          }}
        />
      )}

      {cap.ok && !kids && (game.online || chartopiaVoice) && !solo ? (
        <Suspense fallback={null}>
          <GameVoiceBar
            // Phones: under the top corner's Go live button, clear of the thumbsticks.
            className="right-3 top-[60px] lg:right-4 lg:top-4"
            onSignIn={() => openLoginModal({ path: `/arcade/${game.slug}` })}
          />
        </Suspense>
      ) : null}

      {toppingUp ? (
        <Suspense fallback={null}><GameTopup title={game.title} onFunded={refreshStore} onClose={() => { setToppingUp(false); refreshStore(); frameRef.current?.focus(); }} /></Suspense>
      ) : null}

      {/* Stream this game: the Go Live sheet with the game's name on it, and
          the broadcast tucked behind a LIVE pill while playing. */}
      {cap.ok && entry.allowed ? <ArcadeGameGoLive game={game} frameRef={frameRef} beside={
        <GameTokens title={game.title} path={`/arcade/${game.slug}`}
          // God's Eye keeps its own buttons beside Go live and its panels under it on a phone.
          className={game.slug === 'gods-eye' ? 'backdrop-blur-xl max-sm:fixed max-sm:right-3 max-sm:top-[28%]' : 'backdrop-blur-xl'}
          onOpen={() => setToppingUp(true)} />
      } /> : null}

      {game.socialPresence ? (
        <details className="absolute bottom-4 right-4 z-20 max-w-[min(24rem,calc(100%-2rem))] rounded-xl border border-amber-400/25 bg-black/80 p-3 text-xs leading-relaxed text-zinc-300 backdrop-blur-xl">
          <summary className="cursor-pointer">{_copy("copy.592314529223", { defaultValue: "Change privacy settings" })}</summary>
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p>{_copy("copy.3a0d0a6ad5c4", { defaultValue: "If you hold a large amount of tokens or live in an insecure area, hide your badge and balance before using this feature. On-chain transactions still reveal your address." })}{' '}<Link className="pointer-events-auto font-medium text-white underline underline-offset-2" to="/app/settings?tab=privacy#private-balance">{_copy("copy.592314529223", { defaultValue: "Change privacy settings" })}</Link>
            </p>
          </div>
          <Link className="mt-2 block underline" to="/build?feature=4c8cc200-e8a9-4b4e-a7e8-a7cadb4309f7">{_copy('nav.featureRequests')}</Link>
        </details>
      ) : null}

      {curtain && playing && !ready && !ownScreen
        ? createPortal(<CurtainWords game={game} fault={fault} onDismiss={() => setReady(true)} />, curtain)
        : null}

      {/* The run is over. Drawn only once the server has answered, and only
          over a game that keeps a board — it is a result, not a game-over
          screen, and the game already has one of those underneath.

          Dismissable rather than blocking: the frame is still live behind it
          and the player may already be back on the title screen. Nothing here
          touches the game, so closing it is the whole interaction. */}
      {run.result ? (
        <div data-dim="" className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-4">
          <div className="max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-zinc-950 p-5 ring-1 ring-white/10">
            <p className="text-xs font-semibold text-zinc-500">{_copy('arcade.runOver', { defaultValue: 'Run over' })}</p>
            <p className="mt-1 text-lg font-semibold text-white">
              {formatProgress(run.result.progress)}{_copy("copy.b17b8cb7bcca", { defaultValue: " down the street" })}</p>
            <p className="mt-0.5 text-xs text-zinc-400">
              {run.result.life > 0 ? _copy("copy.6261ebf7f093", { defaultValue: "{{value1}} HP left", value1: run.result.life }) : _copy("copy.7a31f3b31d5c", { defaultValue: "No health left" })}
              {run.result.scored && run.result.rank ? _copy("copy.5636cc5a29b8", { defaultValue: " · ranked #{{value1}}", value1: run.result.rank }) : ''}
            </p>
            {run.result.scored ? (
              run.result.improved ? (
                <p className="mt-2 text-xs font-medium text-amber-300">{_copy("copy.5b7137d39643", { defaultValue: "A new personal best." })}</p>
              ) : (
                <p className="mt-2 text-xs text-zinc-500">{_copy("copy.9a735b4d3068", { defaultValue: "Not past your own best. The board keeps that one." })}</p>
              )
            ) : (
              <p className="mt-2 text-xs text-zinc-500">{run.result.reason}</p>
            )}

            <Suspense fallback={null}>
              <ArcadeLeaderboard slug={game.slug} wallet={wallet} limit={5} className="mt-5" />
            </Suspense>

            <div className="mt-5 flex gap-2">
              <KitButton className="flex-1" onClick={run.dismiss}>{_copy("copy.b0b47d01a067", { defaultValue: "Keep playing" })}</KitButton>
              <Link to="/arcade" data-kit-button="quiet" className="flex-1">{_copy("copy.90327bbe01ea", { defaultValue: "Back to the arcade" })}</Link>
            </div>
          </div>
        </div>
      ) : run.settling ? (
        // A beat between the run ending and the board answering. Small and in
        // the corner: the game is still playable underneath and a full-screen
        // spinner over a live game would be a lie about what is blocked.
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-black/70 px-3 py-2">
          <Loader2 className="h-3 w-3 animate-spin text-zinc-300" />
          <span className="text-[13px] text-zinc-200">{_copy("copy.d95ee7a7a4f6", { defaultValue: "Recording your run…" })}</span>
        </div>
      ) : null}

      {/* Written at the desk, posted from here. The game types the words; the
          wallet, the signature and the quota all stay on this side, which is
          the only reason the frame can be allowed to start a post at all. */}
      {composerMounted ? (
        <Suspense fallback={null}>
          <PostModal
            isOpen={draft !== null}
            onClose={() => setDraft(null)}
            initialText={draft ?? undefined}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
