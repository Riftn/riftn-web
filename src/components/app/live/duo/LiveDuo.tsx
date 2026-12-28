/**
 * Two lives at once.
 *
 * One press on a live moves the sound and the chat to it. Two presses put it
 * on the whole screen, two more bring both back. Both chats stay open behind
 * their tabs, so switching never loads anything again, and both streamers
 * count this viewer.
 */
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import '@/styles/live-duo.css';
import { useAuth } from '@/contexts/AuthContext';
import { useDarkSurface } from '@/contexts/ThemeContext';
import { ActionBar } from '@/components/app/cards/ActionBar';
import { ChatLinesLoading } from '@/components/app/chat/ChatLoading';
import { TipModalLazy as TipModal } from '@/components/app/modals/TipModalLazy';
import { GlowTabs } from '@/components/app/page-kit/GlowTabs';
import { LiveTabChatContext, LiveViewerActionsProvider, LiveWatchPanelContext } from '@/components/app/live/live-viewer-actions';
import type { SelfReaction } from '@/components/app/live/LiveReactionFlow';
import { LiveShelfTile } from '@/pages/app/LiveShelf';
import { useEngagementWeight } from '@/hooks/use-engagement-weight';
import { useVisualViewportBox } from '@/hooks/use-keyboard-open';
import { useLiveShape } from '@/hooks/use-media-aspect';
import { useOtherLives } from '@/hooks/use-other-lives';
import { stopAudioPost } from '@/lib/audio-post-playback';
import { markBody } from '@/lib/body-mark';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
import { duoLayout, soloBox } from '@/lib/live/duo-layout';
import { holdLiveSeat, searchWithDuo, takeDuoEntry } from '@/lib/live/duo';
import { bumpLiveLikes } from '@/lib/live/like-count';
import { claimMediaSession, releaseMediaSession, setMediaSessionPlaying } from '@/lib/media-session';
import type { PostReaction } from '@/lib/reactions';
import { stopStageRecording } from '@/lib/stage-playback';
import { videoPlaybackManager } from '@/lib/video-playback-manager';
import type { LiveStream } from '@/types/feed.types';
import { LiveDuoTile, type DuoTileHandle } from './LiveDuoTile';
import { useDuoPartner } from './use-duo-partner';

const LivePostChat = lazy(() => import('@/components/app/cards/LivePostChat').then((m) => ({ default: m.LivePostChat })));

const OWNER = 'live-duo';
const DOUBLE_PRESS_MS = 320;
/** How long the buttons stay over a full screen live nobody touches. */
const QUIET_MS = 2600;
/** The picture that goes fades before the page changes. */
const LEAVE_MS = 200;

type Side = 0 | 1;
const other = (side: Side): Side => (side === 0 ? 1 : 0);
const postNumber = (stream: LiveStream) => [stream.tokenId, stream.id].find((id) => id && /^[1-9]\d*$/.test(String(id)));

export default function LiveDuo({ main, partnerId, onPartnerGone }: {
  main: LiveStream;
  partnerId: string;
  /** The second live can't be watched here: the page goes back to one. */
  onPartnerGone: () => void;
}) {
  const partner = useDuoPartner(partnerId);
  const gone = partner === null;
  const goneRef = useRef(onPartnerGone);
  goneRef.current = onPartnerGone;
  useEffect(() => { if (gone) goneRef.current(); }, [gone]);
  if (!partner) return createPortal(<div className="fixed inset-0 z-[55] bg-black" />, document.body);
  return createPortal(<DuoRoom main={main} partner={partner} />, document.body);
}

function DuoRoom({ main, partner }: { main: LiveStream; partner: LiveStream }) {
  useDarkSurface();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { walletAddress } = useAuth();
  const roomRef = useRef<HTMLDivElement>(null);
  const tiles = [useRef<DuoTileHandle>(null), useRef<DuoTileHandle>(null)] as const;
  const streams = [main, partner] as const;
  const [entry] = useState(() => takeDuoEntry(main.streamId));

  const [heard, setHeard] = useState<Side>(0);
  const [soundOn, setSoundOn] = useState(() => !entry?.muted);
  const [solo, setSolo] = useState<Side | null>(null);
  const [leaving, setLeaving] = useState<Side | null>(null);
  const [tipFor, setTipFor] = useState<Side | null>(null);
  const [reactions, setReactions] = useState<[SelfReaction | null, SelfReaction | null]>([null, null]);

  /* Sound: one of the two, or neither. */
  const sound = useCallback((side: Side, on: boolean) => {
    tiles[other(side)].current?.setMuted(true);
    tiles[side].current?.setMuted(!on);
    setHeard(side);
    setSoundOn(on);
    if (on) videoPlaybackManager.claimAudio(OWNER);
    // The refs never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    stopAudioPost();
    stopStageRecording();
    videoPlaybackManager.register(
      OWNER,
      () => tiles.forEach((tile) => tile.current?.pause()),
      (muted) => { if (muted) setSoundOn(false); },
      () => true,
      () => tiles[0].current?.video() ?? null,
      true,
    );
    videoPlaybackManager.play(OWNER);
    if (soundOn) videoPlaybackManager.claimAudio(OWNER);
    return () => { videoPlaybackManager.stop(OWNER); videoPlaybackManager.unregister(OWNER); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const playing = streams[heard];
  useEffect(() => {
    claimMediaSession(OWNER, { title: playing.title, artist: playing.streamer, artwork: playing.avatar }, {
      play: () => setSoundOn(true), pause: () => setSoundOn(false),
    });
    setMediaSessionPlaying(OWNER, true);
    return () => releaseMediaSession(OWNER);
  }, [playing.title, playing.streamer, playing.avatar]);

  /* The room and where everything sits in it. */
  useEffect(() => lockBodyScroll(OWNER), []);
  // The site's own bars sit above a page; this room takes their place.
  useLayoutEffect(() => {
    markBody('data-live-duo-open', true);
    return () => markBody('data-live-duo-open', false);
  }, []);
  const visible = useVisualViewportBox(true, { keepPageScroll: true });
  const [size, setSize] = useState<{ w: number; h: number; top: number; bottom: number } | null>(null);
  useLayoutEffect(() => {
    const room = roomRef.current;
    if (!room) return;
    const measure = () => {
      const style = getComputedStyle(room);
      setSize({ w: room.clientWidth, h: room.clientHeight, top: parseFloat(style.paddingTop) || 0, bottom: parseFloat(style.paddingBottom) || 0 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(room);
    return () => observer.disconnect();
  }, []);
  const [seen, setSeen] = useState<Record<string, number>>({});
  const shapes = [useLiveShape(main), useLiveShape(partner)];
  const ratioOf = (side: Side) => seen[streams[side].streamId ?? ''] ?? shapes[side] ?? 16 / 9;
  const { lives } = useOtherLives([main.streamId, partner.streamId]);
  const room = useMemo(
    () => (size ? duoLayout(size.w, size.h, ratioOf(0), ratioOf(1), lives.length > 0, size) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size, ratioOf(0), ratioOf(1), lives.length > 0],
  );

  /* The picture that was already playing shrinks into place from where it was. */
  const [arrived, setArrived] = useState(!entry?.rect);
  const [glide, setGlide] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      setGlide(true);
      second = requestAnimationFrame(() => setArrived(true));
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, []);

  /* Full screen. The browser's own where there is one, else the room fills the page. */
  const canFill = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  const enterSolo = (side: Side) => {
    setSolo(side);
    const el = roomRef.current;
    if (!canFill || !el || document.fullscreenElement === el) return;
    void el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      if (ratioOf(side) <= 1 || !matchMedia('(pointer: coarse)').matches) return;
      const turn = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> };
      return turn.lock?.('landscape');
    }).catch(() => undefined);
  };
  const leaveSolo = useCallback(() => {
    setSolo(null);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, []);
  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) setSolo(null); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.fullscreenElement) setSolo(null); };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  const [quiet, setQuiet] = useState(false);
  const quietTimer = useRef<ReturnType<typeof setTimeout>>();
  const wake = useCallback(() => {
    setQuiet(false);
    clearTimeout(quietTimer.current);
    quietTimer.current = setTimeout(() => setQuiet(true), QUIET_MS);
  }, []);
  useEffect(() => {
    if (solo === null) { setQuiet(false); return; }
    wake();
    return () => clearTimeout(quietTimer.current);
  }, [solo, wake]);

  const lastPress = useRef<{ side: Side; at: number } | null>(null);
  const press = (side: Side) => {
    const now = Date.now();
    const twice = lastPress.current?.side === side && now - lastPress.current.at < DOUBLE_PRESS_MS;
    lastPress.current = twice ? null : { side, at: now };
    if (twice) { if (solo === null) enterSolo(side); else leaveSolo(); return; }
    if (solo === null && (side !== heard || !soundOn)) sound(side, true);
  };

  /* Back to one live, the other one's page carrying on with the running picture. */
  const keeping = useRef<Side>(0);
  const close = (side: Side) => {
    if (leaving !== null) return;
    const kept = other(side);
    keeping.current = kept;
    holdLiveSeat(streams[kept].streamId);
    setLeaving(side);
    setTimeout(() => {
      const { duoPushed, ...state } = (location.state ?? {}) as { duoPushed?: boolean };
      if (kept === 1) navigate(`/app/post/${postNumber(partner) ?? partner.id}`, { replace: true, state: { ...state, liveRoom: true } });
      else if (duoPushed) navigate(-1);
      else navigate({ pathname: location.pathname, search: searchWithDuo(location.search, null) }, { replace: true, state });
    }, LEAVE_MS);
  };
  const ended = (side: Side) => {
    toast(t('liveMini.ended', 'This live has ended'));
    close(side);
  };

  /* Hearts go to the live whose chat is open. */
  const weight = useEngagementWeight();
  const nonce = useRef(0);
  const react = (side: Side, type: PostReaction) => {
    const { streamId } = streams[side];
    nonce.current += 1;
    const next: SelfReaction = { type, weight, nonce: nonce.current };
    setReactions((now) => (side === 0 ? [next, now[1]] : [now[0], next]));
    if (!streamId) return;
    bumpLiveLikes(streamId, weight);
    void import('@/lib/api/dehub/stream-presence').then(({ sendStreamReaction }) => sendStreamReaction(streamId, type)).catch(() => undefined);
  };

  const place = (box: { x: number; y: number; w: number; h: number }): CSSProperties => ({ left: box.x, top: box.y, width: box.w, height: box.h });
  const away = solo !== null || !arrived;
  const box = visible.height ? { height: visible.height, top: visible.offsetTop, bottom: 'auto' } : undefined;

  return (
    <div
      ref={roomRef}
      data-live-duo
      data-keep-dark
      data-upright={room?.upright || undefined}
      onPointerMove={solo === null ? undefined : wake}
      onPointerDown={solo === null ? undefined : wake}
      className="live-duo fixed inset-0 z-[55] isolate overflow-hidden overscroll-none bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white"
      style={solo === null ? box : undefined}
    >
      {room && size && ([0, 1] as const).map((side) => {
        const stream = streams[side];
        const from = side === 0 && !arrived ? entry?.rect : undefined;
        return (
          <LiveDuoTile
            key={stream.streamId ?? side}
            handle={tiles[side]}
            stream={stream}
            box={from ?? (solo === side ? soloBox(size.w, size.h, ratioOf(side), !canFill) : room.tiles[side])}
            glide={glide}
            hidden={leaving === side || (solo !== null && solo !== side) || (side === 1 && !arrived)}
            heard={heard === side}
            soundOn={soundOn}
            solo={solo === side}
            quiet={solo === side && quiet}
            poster={side === 0 ? entry?.poster : undefined}
            reaction={reactions[side]}
            keep={() => keeping.current === side}
            onPress={() => press(side)}
            onSound={() => sound(side, !(heard === side && soundOn))}
            onSolo={() => (solo === null ? enterSolo(side) : leaveSolo())}
            onClose={() => close(side)}
            onShape={(ratio) => setSeen((now) => ({ ...now, [stream.streamId ?? '']: ratio }))}
            onEnded={() => ended(side)}
            onSoundRefused={() => setSoundOn(false)}
          />
        );
      })}

      {room && (
        <div data-live-duo-chat data-hidden={away || undefined} aria-hidden={away || undefined} className="live-duo-part flex flex-col" style={place(room.chat)}>
          <GlowTabs
            label={t('live.streamChat', { defaultValue: 'Stream chat' })}
            className="mx-0 shrink-0 -translate-x-3"
            value={String(heard)}
            onChange={(id) => sound(Number(id) as Side, soundOn)}
            tabs={streams.map((stream, side) => ({
              id: String(side),
              label: <span className="max-w-[9.5rem] truncate">{t('live.duoChat', { defaultValue: "{{name}}'s chat", name: stream.streamer || stream.creatorUsername })}</span>,
            }))}
          />
          <div className="relative min-h-0 flex-1">
            {streams.map((stream, index) => {
              const side = index as Side;
              const number = postNumber(stream);
              if (!number) return null;
              const mine = !!walletAddress && stream.creatorId?.toLowerCase() === walletAddress.toLowerCase();
              return (
                <div key={stream.streamId ?? side} role="tabpanel" data-hidden={heard !== side || undefined} aria-hidden={heard !== side || undefined} className="live-duo-part inset-0">
                  <LiveWatchPanelContext.Provider value>
                    <LiveTabChatContext.Provider value>
                      <LiveViewerActionsProvider value={
                        <ActionBar
                          compact
                          liveShare
                          visibility={stream.visibility}
                          articleSlug={stream.articleSlug}
                          isOwnPost={mine}
                          onLiveReaction={(reaction) => react(side, reaction)}
                          postId={String(number)}
                          tokenId={Number(number)}
                          likeCount={stream.likeCount}
                          onTip={() => setTipFor(side)}
                          nativeShare={{ title: stream.title }}
                        />
                      }>
                        <Suspense fallback={<ChatLinesLoading size="live" />}>
                          <LivePostChat tokenId={String(number)} streamId={stream.streamId} isHost={mine} />
                        </Suspense>
                      </LiveViewerActionsProvider>
                    </LiveTabChatContext.Provider>
                  </LiveWatchPanelContext.Provider>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {room?.strip && (
        <div data-hidden={away || undefined} aria-hidden={away || undefined} className="live-duo-part flex flex-col" style={place(room.strip)}>
          <h2 className="shrink-0 pb-2 text-sm font-semibold">{t('live.duoSwap', { defaultValue: 'Swap in another live' })}</h2>
          <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto [scrollbar-width:none]">
            {lives.map((item) => (
              <LiveShelfTile key={item.id} item={item} className="aspect-video h-full max-h-60 shrink-0"
                onPick={() => navigate(
                  { pathname: location.pathname, search: searchWithDuo(location.search, item.streamId ?? item.id) },
                  { replace: true, state: location.state },
                )} />
            ))}
          </div>
        </div>
      )}

      {([0, 1] as const).map((side) => (
        <TipModal key={streams[side].streamId ?? side} open={tipFor === side} onOpenChange={(open) => { if (!open) setTipFor(null); else setTipFor(side); }}
          creatorAddress={streams[side].creatorId} creatorName={streams[side].streamer} tokenId={postNumber(streams[side])?.toString()} liveGift />
      ))}
    </div>
  );
}
