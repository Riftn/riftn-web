import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import type { ActivityPlay, ActivityShow } from './activity-play';
import { colors, timeLeft } from './activity';
import { CardMelt, CardWords } from './CardWords';
import { YearPage } from './lazy-viewer';
import { useStageSpeakers } from './useStageSpeakers';
import { CHAIN_LABEL } from '@/lib/market/market-data';
import { personName } from '@/lib/person-name';
import { getLiveChatMessagePage, streamChatRoomId } from '@/lib/api/dehub/livechat';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, deviceWidth } from '@/lib/media-url';
import { useEventRsvps } from '@/hooks/use-events';
import { useStageReminderFaces } from '@/hooks/use-stage-reminders';
import { GeneratedEventCover } from '@/components/app/events/GeneratedEventCover';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { formatCount } from '@/lib/format-count';
import { RollingCount } from '@/components/ui/rolling-count';
import { useShelfTv } from '@/lib/shelf-tv';
import { warmLiveRoom } from '@/lib/preload-post-page';

const LiveFeedPreview = lazy(() => import('@/components/app/cards/LiveFeedPreview').then(m => ({ default: m.LiveFeedPreview })));

const chainName = (id: number) => (id === 56 ? 'BNB Chain' : CHAIN_LABEL[id]);

const viewsLine = (views: number | null | undefined, t: TFunction) =>
  views ? t('stories.spot.views', { count: views, n: formatCount(views), defaultValue: '{{n}} views' }) : null;

const faceOf = (address: string, avatar?: string | null) =>
  (avatar && buildAvatarUrl(address, avatar)) || buildAvatarCdnFallbackUrl(address, undefined) || null;

/**
 * One page of activity inside the Stories viewer: the thing itself fills the
 * card (the broadcast, the people on stage, the art, the poster, the time
 * left) and melts into its own dark colour under the words.
 */
export function ActivityPage({ play, cover, author, face, muted, covered = false, onReady, onSoundRefused }: {
  play: ActivityPlay;
  cover: string | null;
  author: StoryAuthor;
  face?: string | null;
  muted: boolean;
  /** Another page is open over the viewer: its videos stop until Back. */
  covered?: boolean;
  onReady: () => void;
  /** The browser would not start a video with sound, so it plays without. */
  onSoundRefused?: () => void;
}) {
  const show = play.show;
  const tint = colors[play.kind];
  // Until its picture is in, the card is see-through: the sender's blurred face
  // stays behind it. Dark in between read as an empty page.
  const [arrived, setArrived] = useState(false);
  const ready = useCallback(() => { setArrived(true); onReady(); }, [onReady]);
  if (play.year) {
    return <Suspense fallback={null}><YearPage slide={play.year} name={personName(author)} badge={play.badge} face={face} year={play.detail ?? ''} onReady={onReady} /></Suspense>;
  }
  return (
    <div data-sv-activity data-arrived={arrived || undefined} data-activity-kind={play.kind} data-show={show?.type ?? (play.live ? 'live' : 'cover')} style={{ '--activity-dark': tint[0], '--activity-deep': tint[1] } as React.CSSProperties}>
      {play.live ? (
        <LiveSlide play={play} cover={cover} author={author} muted={muted} onReady={ready} />
      ) : show ? (
        <ShowSlide show={show} play={play} cover={cover} author={author} face={face} muted={muted} covered={covered} onReady={ready} onSoundRefused={onSoundRefused} />
      ) : (
        <CoverSlide play={play} cover={cover} face={face} onReady={ready} />
      )}
    </div>
  );
}

/** The picture of someone's small poster beside the card on desktop. */
export function PeekPicture({ show, cover, face }: { show?: ActivityShow; cover: string | null; face: string | null }) {
  const [broken, setBroken] = useState(false);
  const speakers = useStageSpeakers(show?.type === 'stage' ? show.spaceId : undefined);
  if (show?.type === 'countdown') return <span data-sv-peek-time aria-hidden>{timeLeft(show.at, Date.now())}</span>;
  const people = (speakers.data ?? []).slice(0, 4).map(p => faceOf(p.wallet_address, p.avatar)).filter((src): src is string => !!src);
  if (people.length > 1) return <span data-sv-peek-people data-odd={people.length % 2 ? 'true' : undefined} aria-hidden>{people.map(src => <img key={src} src={src} alt="" draggable={false} />)}</span>;
  const picture = show?.type === 'lobby' ? show.cover : broken ? null : cover;
  if (picture) return <img data-sv-peek-cover src={picture} alt="" draggable={false} onError={() => setBroken(true)} />;
  const large = people[0] ?? face;
  return large ? <img data-sv-peek-cover data-mark={show?.type === 'post' ? 'true' : undefined} src={large} alt="" draggable={false} /> : null;
}

/** The broadcast itself, with the newest chat lines over its words. */
function LiveSlide({ play, cover, author, muted, onReady }: { play: ActivityPlay; cover: string | null; author: StoryAuthor; muted: boolean; onReady: () => void }) {
  useEffect(() => { onReady(); }, [onReady]);
  // Join live is one tap away: its code loads while the preview plays.
  useEffect(warmLiveRoom, []);
  const live = play.live!;
  // The room is named after the post. Any other id reads the public chat.
  const chat = useQuery({
    queryKey: ['story-live-chat', live.streamId],
    enabled: !!live.tokenId,
    queryFn: async () => (await getLiveChatMessagePage(streamChatRoomId(live.tokenId!), { limit: 8 })).messages,
    refetchInterval: 4000,
    staleTime: 3000,
    retry: false,
  });
  const lines = (chat.data ?? [])
    .filter(m => (m.type ?? 'text') === 'text' && !m.messageType?.includes('system') && m.content?.trim())
    .slice(0, 2)
    .reverse();
  return (
    <>
      <Suspense fallback={cover ? <img data-sv-media src={cover} alt="" draggable={false} /> : null}>
        <LiveFeedPreview eager urls={live.urls} streamId={live.streamId} creatorId={author.address}
          live={{ title: play.title, host: author.username }} coverVariant="art"
          thumbnail={cover ?? undefined} muted={muted} className="absolute inset-0 w-full h-full" />
      </Suspense>
      <CardMelt src={cover} />
      <CardWords kind={play.kind} title={play.title} line={play.detail}>
        {lines.length > 0 && (
          <ul data-sv-live-chat aria-hidden>
            {lines.map(m => {
              const who = m.sender?.displayName || m.sender?.username || '';
              const pic = faceOf(m.sender?.address ?? '', m.sender?.avatarImageUrl || m.sender?.avatarUrl);
              return (
                <li key={m.id}>
                  <span data-sv-chat-face>{pic && <img src={pic} alt="" draggable={false} />}</span>
                  <b>{who}</b>
                  <span>{m.content}</span>
                </li>
              );
            })}
          </ul>
        )}
      </CardWords>
    </>
  );
}

/** A picture with a title, or the face on the activity colour when there is none. */
function CoverSlide({ play, cover, face, onReady }: { play: ActivityPlay; cover: string | null; face?: string | null; onReady: () => void }) {
  const [broken, setBroken] = useState(false);
  const picture = broken ? null : cover;
  useEffect(() => {
    if (!picture) return onReady();
    const id = window.setTimeout(onReady, 4000);
    return () => window.clearTimeout(id);
  }, [picture, onReady]);
  return (
    <>
      {picture ? (
        <img data-sv-activity-full src={picture} alt={play.title ?? ''} onLoad={onReady} onError={() => setBroken(true)} draggable={false} />
      ) : (
        <div data-sv-activity-face>{face ? <img src={face} alt="" draggable={false} /> : <span />}</div>
      )}
      <CardMelt src={picture} />
      <CardWords kind={play.kind} title={play.title} line={play.detail} />
    </>
  );
}

function ShowSlide({ show, play, cover, author, face, muted, covered, onReady, onSoundRefused }: {
  show: ActivityShow; play: ActivityPlay; cover: string | null; author: StoryAuthor; face?: string | null; muted: boolean; covered: boolean; onReady: () => void; onSoundRefused?: () => void;
}) {
  switch (show.type) {
    case 'stage': return <StageSlide spaceId={show.spaceId} play={play} author={author} face={face} onReady={onReady} />;
    case 'lobby': return <LobbySlide show={show} play={play} onReady={onReady} />;
    case 'countdown': return <CountdownSlide at={show.at} spaceId={show.spaceId} play={play} cover={cover} onReady={onReady} />;
    case 'replay': return <ReplaySlide url={show.url} views={show.views} play={play} cover={cover} muted={muted} covered={covered} onReady={onReady} onSoundRefused={onSoundRefused} />;
    case 'mint': return <MintSlide postId={show.postId} chain={show.nft && chainName(show.nft.chainId)} play={play} cover={cover} onReady={onReady} />;
    case 'event': return <EventSlide eventId={show.eventId} at={show.at} place={show.place} going={show.going} play={play} cover={cover} onReady={onReady} />;
    case 'tv': return <TvSlide url={show.url} play={play} cover={cover} muted={muted} covered={covered} onReady={onReady} onSoundRefused={onSoundRefused} />;
    case 'post': return <PostSlide text={show.text} video={show.video} views={show.views} play={play} cover={cover} face={face} muted={muted} covered={covered} onReady={onReady} onSoundRefused={onSoundRefused} />;
  }
}

/** People per row, the host first and biggest. */
const STAGE_ROWS = [[1], [1], [1, 1], [1, 2], [2, 2], [2, 3], [2, 2, 2]];

/** Who is on stage: their faces fill the card. */
function StageSlide({ spaceId, play, author, face, onReady }: { spaceId: string; play: ActivityPlay; author: StoryAuthor; face?: string | null; onReady: () => void }) {
  useEffect(() => { onReady(); }, [onReady]);
  const speakers = useStageSpeakers(spaceId);
  const people = (speakers.data ?? []).slice(0, 6).map(p => ({ id: p.wallet_address, name: p.username, face: faceOf(p.wallet_address, p.avatar), host: p.role === 'host' }));
  // Before the room answers it is the host's own.
  const shown = people.length > 0 ? people : [{ id: author.address, name: null, face: face ?? faceOf(author.address), host: false }];
  const rows = STAGE_ROWS[shown.length];
  const rowOf = rows.flatMap((size, row) => Array.from({ length: size }, () => row));
  return (
    <>
      <ul data-sv-stage-grid style={{ gridTemplateRows: `repeat(${rows.length}, minmax(0, 1fr))` }}>
        {shown.map((p, i) => (
          <li key={p.id} data-host={p.host && shown.length > 1 ? 'true' : undefined} data-low={rowOf[i] === rows.length - 1 && i > 0 ? 'true' : undefined} style={{ gridColumn: `span ${6 / rows[rowOf[i]]}` }}>
            {p.face && <img src={p.face} alt="" draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }} />}
            {shown.length > 1 && p.name && <small>{p.name}</small>}
          </li>
        ))}
      </ul>
      <CardMelt />
      <CardWords kind={play.kind} title={play.title} line={play.detail} />
    </>
  );
}

function LobbySlide({ show, play, onReady }: { show: Extract<ActivityShow, { type: 'lobby' }>; play: ActivityPlay; onReady: () => void }) {
  const { t } = useTranslation();
  const inside = Number.isFinite(show.max)
    ? t('stories.do.inside', { n: formatCount(show.players), max: show.max, defaultValue: '{{n}} of {{max}} inside' })
    : t('liveAudience.hereCount', { formatted: formatCount(show.players), defaultValue: '{{formatted}} here' });
  return (
    <>
      <img data-sv-activity-full src={show.cover} alt="" draggable={false} onLoad={onReady} onError={onReady} />
      <CardMelt src={show.cover} />
      <CardWords kind={play.kind} title={show.game} line={[play.title, inside].filter(Boolean).join(', ')}
        faces={play.kind === 'square' ? show.faces?.slice(0, 3) : undefined} />
    </>
  );
}

/** Something coming up: the time left fills the card, with who asked to be reminded. */
function CountdownSlide({ at, spaceId, play, cover, onReady }: { at: string; spaceId?: string; play: ActivityPlay; cover: string | null; onReady: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { onReady(); const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [onReady]);
  const { faces, total } = useStageReminderFaces(spaceId);
  const reminded = spaceId && total > 0 ? t('stories.play.reminded', { n: formatCount(total), defaultValue: '{{n}} reminded' }) : null;
  return (
    <>
      {cover && <img data-sv-activity-blur src={cover} alt="" aria-hidden draggable={false} />}
      <b data-sv-countdown role="timer" aria-live="off">{timeLeft(at, now)}</b>
      <CardWords kind={play.kind} title={play.title} line={reminded ?? play.detail}
        faces={reminded ? faces.slice(0, 3).map(p => p.avatarUrl || faceOf(p.address)) : undefined} />
    </>
  );
}

/**
 * Stops a page's video while another page is open over the viewer (hiding an
 * element does not silence it), and carries on, sound included, after Back.
 */
function useCoveredPause(ref: React.RefObject<HTMLVideoElement | null>, covered: boolean, onSoundRefused?: () => void) {
  const wasCovered = useRef(covered);
  useEffect(() => {
    if (wasCovered.current === covered) return;
    wasCovered.current = covered;
    const video = ref.current;
    if (!video) return;
    if (covered) return video.pause();
    video.play().catch((error: unknown) => {
      if ((error as DOMException | null)?.name !== 'NotAllowedError' || video.muted) return;
      video.muted = true;
      onSoundRefused?.();
      video.play().catch(() => undefined);
    });
  }, [ref, covered, onSoundRefused]);
}

/** Plays an HLS or plain video address in the page. `live`: opened again after Back, so it is never behind. */
function useVideoSource(url: string, onReady: () => void, { covered, live = false, onSoundRefused }: { covered: boolean; live?: boolean; onSoundRefused?: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const off = live && covered;
  useEffect(() => {
    const id = window.setTimeout(onReady, 4000);
    return () => window.clearTimeout(id);
  }, [onReady]);
  useEffect(() => {
    const video = ref.current;
    if (!video || off) return;
    let gone = false;
    let hls: { destroy: () => void } | null = null;
    if (/\.m3u8(\?|$)/.test(url) && !video.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js').then(({ default: Hls }) => {
        if (gone || !Hls.isSupported() || !ref.current) return;
        const h = new Hls({ startLevel: 0 });
        h.loadSource(url);
        h.attachMedia(ref.current);
        hls = h;
      });
    } else {
      video.src = url;
    }
    return () => {
      gone = true;
      hls?.destroy();
      if (!live) return;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, off, live]);
  // After the source above, so Back plays the fresh one.
  useCoveredPause(ref, covered, onSoundRefused);
  return ref;
}

/** A preview of the replay; Watch opens the whole of it. */
function ReplaySlide({ url, views, play, cover, muted, covered, onReady, onSoundRefused }: { url: string; views?: number | null; play: ActivityPlay; cover: string | null; muted: boolean; covered: boolean; onReady: () => void; onSoundRefused?: () => void }) {
  const { t } = useTranslation();
  const ref = useVideoSource(url, onReady, { covered, onSoundRefused });
  return (
    <>
      <video ref={ref} data-sv-media poster={cover ?? undefined} muted={muted} autoPlay playsInline onPlaying={onReady} />
      <CardMelt src={cover} />
      <CardWords kind={play.kind} title={play.title} line={viewsLine(views, t) ?? play.detail} />
    </>
  );
}

/** The channel itself plays, its whole wide picture over its own colours. */
function TvSlide({ url, play, cover, muted, covered, onReady, onSoundRefused }: { url: string; play: ActivityPlay; cover: string | null; muted: boolean; covered: boolean; onReady: () => void; onSoundRefused?: () => void }) {
  const { t } = useTranslation();
  const ref = useVideoSource(url, onReady, { covered, live: true, onSoundRefused });
  // The channel shows its own number in the picture, so this one keeps up with it.
  const tv = useShelfTv(true);
  const watching = tv?.streamUrl === url && tv.watching;
  const line = watching ? t('stories.spot.watching', { n: formatCount(watching), defaultValue: '{{n}} watching' }) : play.detail;
  return (
    <>
      {cover && <img data-sv-activity-blur src={cover} alt="" aria-hidden draggable={false} />}
      <video ref={ref} data-sv-tv poster={cover ?? undefined} muted={muted} autoPlay playsInline onPlaying={onReady} />
      <CardMelt src={cover} />
      <CardWords kind={play.kind} title={play.title} line={line} />
    </>
  );
}

/** Art and posters are never cropped: whole, over their own blur. */
function WholePicture({ children, place, onReady }: { children: React.ReactNode; place: 'middle' | 'top'; onReady: () => void }) {
  const [ratio, setRatio] = useState(0);
  return (
    <div data-sv-whole data-place={place} data-ready={ratio ? 'true' : undefined} style={{ '--ratio': ratio || 1 } as React.CSSProperties}
      onLoadCapture={e => { const img = e.target; if (img instanceof HTMLImageElement && img.naturalWidth) setRatio(img.naturalWidth / img.naturalHeight); onReady(); }}>
      {children}
    </div>
  );
}

function MintSlide({ postId, chain, play, cover, onReady }: { postId: string; chain?: string | null; play: ActivityPlay; cover: string | null; onReady: () => void }) {
  useEffect(() => { const id = window.setTimeout(onReady, 2500); return () => window.clearTimeout(id); }, [onReady]);
  return (
    <>
      {cover && <img data-sv-activity-blur src={cover} alt="" aria-hidden draggable={false} onError={e => { e.currentTarget.style.display = 'none'; }} />}
      <WholePicture place="middle" onReady={onReady}><NftArt width={deviceWidth(390)} src={cover} postTokenId={postId} alt={play.title ?? ''} className="h-full w-full object-cover" /></WholePicture>
      <CardMelt src={cover} />
      <CardWords kind={play.kind} title={play.title} size="medium" line={chain ?? play.detail} />
    </>
  );
}

function EventSlide({ eventId, at, place, going, play, cover, onReady }: { eventId: string; at?: string; place?: string | null; going?: number; play: ActivityPlay; cover: string | null; onReady: () => void }) {
  const { t, i18n } = useTranslation();
  const rsvps = useEventRsvps(eventId);
  const goingList = (rsvps.data ?? []).filter(r => r.status === 'going' || r.status === 'approved');
  // The guest list moves the moment you answer; the event's own number stands in until it is here,
  // or when there are more guests than one page of it holds.
  const people = rsvps.data && rsvps.data.length < 1000 ? goingList.length : Math.max(going ?? 0, goingList.length);
  useEffect(() => { if (!cover) onReady(); }, [cover, onReady]);
  const date = at && Number.isFinite(Date.parse(at))
    ? new Intl.DateTimeFormat(i18n?.language, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(at))
    : play.detail;
  const facts = [date, place].filter(Boolean).join(', ');
  const [before, after] = t('stories.play.going', { n: '#', defaultValue: '{{n}} going' }).split('#');
  return (
    <>
      {cover ? (
        <>
          <img data-sv-activity-blur src={cover} alt="" aria-hidden draggable={false} />
          <WholePicture place="top" onReady={onReady}><img src={cover} alt="" draggable={false} onError={onReady} /></WholePicture>
        </>
      ) : (
        <div data-sv-activity-full><GeneratedEventCover event={{ id: eventId, title: play.title }} variant="art" /></div>
      )}
      <CardMelt src={cover} />
      <CardWords kind={play.kind} title={play.title} size="medium"
        line={<span>{facts}{people > 0 && <>{facts && ', '}{before}<RollingCount value={people} format={formatCount} />{after}</>}</span>}
        faces={goingList.slice(0, 3).map(r => faceOf(r.wallet_address))} />
    </>
  );
}

/** The post: its picture or video, or its words over the sender's mark. */
function PostSlide({ text, video, views, play, cover, face, muted, covered, onReady, onSoundRefused }: {
  text?: string | null; video?: string | null; views?: number | null; play: ActivityPlay; cover: string | null; face?: string | null; muted: boolean; covered: boolean; onReady: () => void; onSoundRefused?: () => void;
}) {
  const { t } = useTranslation();
  useEffect(() => { const id = window.setTimeout(onReady, 2500); return () => window.clearTimeout(id); }, [onReady]);
  const [broken, setBroken] = useState(false);
  const [videoBroken, setVideoBroken] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useCoveredPause(ref, covered, onSoundRefused);
  const picture = broken ? null : cover;
  const plays = !!video && !videoBroken;
  return (
    <>
      {plays ? (
        <video ref={ref} data-sv-media src={video!} poster={cover ?? undefined} muted={muted} autoPlay loop playsInline onPlaying={onReady} onError={() => setVideoBroken(true)} />
      ) : picture ? (
        <img data-sv-activity-full src={picture} alt="" draggable={false} onLoad={onReady} onError={() => setBroken(true)} />
      ) : face ? <img data-sv-activity-mark src={face} alt="" draggable={false} onLoad={onReady} /> : null}
      <CardMelt src={picture} />
      <CardWords kind={play.kind} title={play.title || text} size={play.title && (plays || picture) ? undefined : 'text'} line={viewsLine(views, t) ?? play.detail} />
    </>
  );
}
