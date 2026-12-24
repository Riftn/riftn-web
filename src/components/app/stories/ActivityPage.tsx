import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { StoryAuthor } from '@/lib/api/dehub/stories';
import type { ActivityPlay, ActivityShow } from './activity-play';
import { colors } from './activity';
import { personName } from '@/lib/person-name';
import { supabase } from '@/integrations/supabase/client';
import { getLiveChatMessagePage, streamChatRoomId } from '@/lib/api/dehub/livechat';
import { buildAvatarUrl, buildAvatarCdnFallbackUrl } from '@/lib/media-url';
import { useEventRsvps } from '@/hooks/use-events';
import { useStageReminderFaces } from '@/hooks/use-stage-reminders';
import { GeneratedEventCover } from '@/components/app/events/GeneratedEventCover';
import { NftArt } from '@/components/app/nft-market/NftCard';
import { formatCount } from '@/lib/format-count';
import { warmLiveRoom } from '@/lib/preload-post-page';

const YearPage = lazy(() => import('./year/YearPage').then(m => ({ default: m.YearPage })));
const JackpotSlide = lazy(() => import('@/components/app/jackpot/JackpotSlide').then(m => ({ default: m.JackpotSlide })));
const LiveFeedPreview = lazy(() => import('@/components/app/cards/LiveFeedPreview').then(m => ({ default: m.LiveFeedPreview })));

const faceOf = (address: string, avatar?: string | null) =>
  (avatar && buildAvatarUrl(address, avatar)) || buildAvatarCdnFallbackUrl(address, undefined) || null;

/**
 * One page of activity inside the Stories viewer (concept 12-21): a live plays
 * with its chat floating in, a stage shows who is talking, a lobby who is in,
 * something coming up counts down, a replay plays, a mint shows the art and
 * price, an event its cover and who is going, a post its card.
 */
/** The first few pages of a visit say that the picture opens; after that it is known. */
let hinted = 0;
const HINTS = 3;

export function ActivityPage({ play, cover, author, face, muted, onReady, onVideo }: {
  play: ActivityPlay;
  cover: string | null;
  author: StoryAuthor;
  face?: string | null;
  muted: boolean;
  onReady: () => void;
  /** Hands over a replay's own video, for the scrubber at the foot. */
  onVideo?: (video: HTMLVideoElement | null) => void;
}) {
  const { t } = useTranslation();
  const show = play.show;
  const [hinting] = useState(() => hinted < HINTS);
  useEffect(() => { if (!play.year) hinted += 1; }, [play.year]);
  const tint = colors[play.kind];
  const hint = play.kind === 'stream' || play.kind === 'stage' || play.kind === 'lobby'
    ? t('stories.do.tapJoin', { defaultValue: 'Tap to join' })
    : play.kind === 'replay' ? t('stories.do.tapWatch', { defaultValue: 'Tap to keep watching' })
    : t('stories.do.tapOpen', { defaultValue: 'Tap to open' });
  if (play.year) {
    return <Suspense fallback={null}><YearPage slide={play.year} name={personName(author)} face={face} year={play.detail ?? ''} onReady={onReady} /></Suspense>;
  }
  return (
    <div data-sv-activity data-activity-kind={play.kind} data-show={show?.type ?? (play.live ? 'live' : 'cover')} style={{ '--activity-dark': tint[0], '--activity-deep': tint[1] } as React.CSSProperties}>
      {play.live ? (
        <LiveSlide play={play} cover={cover} author={author} muted={muted} onReady={onReady} />
      ) : show ? (
        <ShowSlide show={show} play={play} cover={cover} author={author} face={face} muted={muted} onReady={onReady} onVideo={onVideo} />
      ) : (
        <CoverSlide play={play} cover={cover} face={face} onReady={onReady} />
      )}
      {hinting && <span data-sv-tap-hint aria-hidden>{hint}</span>}
    </div>
  );
}

/** The broadcast itself, with a LIVE badge and the newest chat lines floating in. */
function LiveSlide({ play, cover, author, muted, onReady }: { play: ActivityPlay; cover: string | null; author: StoryAuthor; muted: boolean; onReady: () => void }) {
  const { t } = useTranslation();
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
    .slice(0, 3)
    .reverse();
  return (
    <>
      <Suspense fallback={cover ? <img data-sv-media src={cover} alt="" draggable={false} /> : null}>
        <LiveFeedPreview eager urls={live.urls} streamId={live.streamId} creatorId={author.address}
          live={{ title: play.title, host: author.username }} coverVariant="art"
          thumbnail={cover ?? undefined} muted={muted} className="absolute inset-0 w-full h-full" />
      </Suspense>
      <div data-sv-live-badges>
        <span data-sv-live-pill>{t('stories.play.live', { defaultValue: 'LIVE' })}</span>
        {play.crowd && <span data-sv-live-count>{play.crowd}</span>}
      </div>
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
      {picture && <img data-sv-activity-blur src={picture} alt="" aria-hidden draggable={false} />}
      <div data-sv-activity-body>
        {picture ? (
          <img data-sv-activity-cover src={picture} alt={play.title ?? ''} onLoad={onReady} onError={() => setBroken(true)} draggable={false} />
        ) : (
          <div data-sv-activity-face>{face ? <img src={face} alt="" draggable={false} /> : <span />}</div>
        )}
        <Words play={play} />
      </div>
    </>
  );
}

function Words({ play, detail }: { play: ActivityPlay; detail?: React.ReactNode }) {
  if (!play.title && !play.detail && !detail) return null;
  return (
    <div data-sv-activity-text>
      {play.title && <b>{play.title}</b>}
      {(detail ?? play.detail) && <span>{detail ?? play.detail}</span>}
    </div>
  );
}

function ShowSlide({ show, play, cover, author, face, muted, onReady, onVideo }: {
  show: ActivityShow; play: ActivityPlay; cover: string | null; author: StoryAuthor; face?: string | null; muted: boolean; onReady: () => void; onVideo?: (video: HTMLVideoElement | null) => void;
}) {
  switch (show.type) {
    case 'stage': return <StageSlide spaceId={show.spaceId} play={play} onReady={onReady} />;
    case 'lobby': return <LobbySlide show={show} play={play} onReady={onReady} />;
    case 'countdown': return <CountdownSlide at={show.at} spaceId={show.spaceId} play={play} cover={cover} onReady={onReady} />;
    case 'replay': return <ReplaySlide url={show.url} cover={cover} muted={muted} onReady={onReady} onVideo={onVideo} />;
    case 'mint': return <MintSlide postId={show.postId} price={show.price} play={play} cover={cover} onReady={onReady} />;
    case 'event': return <EventSlide eventId={show.eventId} place={show.place} going={show.going} play={play} cover={cover} onReady={onReady} />;
    case 'jackpot': return <Suspense fallback={null}><JackpotSlide onReady={onReady} /></Suspense>;
    case 'post': return <PostSlide text={show.text} video={show.video} play={play} cover={cover} author={author} face={face} muted={muted} onReady={onReady} />;
  }
}

/** Who is on stage, the host first, in a grid like the room itself. */
function StageSlide({ spaceId, play, onReady }: { spaceId: string; play: ActivityPlay; onReady: () => void }) {
  const { t } = useTranslation();
  useEffect(() => { onReady(); }, [onReady]);
  const speakers = useQuery({
    queryKey: ['story-stage-speakers', spaceId],
    queryFn: async () => {
      const { data } = await supabase.from('space_participants')
        .select('wallet_address, username, avatar, role')
        .eq('space_id', spaceId).in('role', ['host', 'co_host', 'speaker']).is('left_at', null).limit(9);
      return (data ?? []).sort((a, b) => Number(b.role === 'host') - Number(a.role === 'host'));
    },
    refetchInterval: 10_000,
    retry: false,
  });
  return (
    <div data-sv-stage>
      {play.title && <b data-sv-stage-title>{play.title}</b>}
      <ul data-sv-stage-grid>
        {(speakers.data ?? []).slice(0, 6).map(p => {
          const pic = faceOf(p.wallet_address, p.avatar);
          return (
            <li key={p.wallet_address} data-host={p.role === 'host' ? 'true' : undefined}>
              <span>{pic && <img src={pic} alt="" draggable={false} />}</span>
              <small>{p.username || p.wallet_address.slice(0, 6)}</small>
            </li>
          );
        })}
      </ul>
      <span data-sv-stage-note><i aria-hidden />{t('stories.play.liveNow', { defaultValue: 'Live now' })}{play.detail ? ` · ${play.detail}` : ''}</span>
    </div>
  );
}

function LobbySlide({ show, play, onReady }: { show: Extract<ActivityShow, { type: 'lobby' }>; play: ActivityPlay; onReady: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <img data-sv-activity-full src={show.cover} alt="" draggable={false} onLoad={onReady} onError={onReady} />
      <div data-sv-lobby>
        <b>{show.game}</b>
        {play.title && <span>{play.title}</span>}
        <small>{show.enter ? `${t('hq.hereNow', 'In HQ now')} ${formatCount(show.players)}` : t('stories.play.lobbyPlayers', { players: show.players, max: show.max, defaultValue: '{{players}} of {{max}} players · starts when full' })}</small>
      </div>
    </>
  );
}

function untilParts(at: string, now: number) {
  const ms = Math.max(0, Date.parse(at) - now);
  const m = Math.floor(ms / 60000);
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60, s: Math.floor(ms / 1000) % 60 };
}

/** Something coming up: a big countdown, and how many asked to be reminded. */
function CountdownSlide({ at, spaceId, play, cover, onReady }: { at: string; spaceId?: string; play: ActivityPlay; cover: string | null; onReady: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { onReady(); const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [onReady]);
  const { total } = useStageReminderFaces(spaceId);
  const p = untilParts(at, now);
  const big = p.d > 0 ? `${p.d}d ${p.h}h` : p.h > 0 ? `${p.h}h ${p.m}m` : `${p.m}m ${String(p.s).padStart(2, '0')}s`;
  return (
    <>
      {cover && <img data-sv-activity-blur src={cover} alt="" aria-hidden draggable={false} />}
      <div data-sv-countdown>
        <small>{t('stories.play.startsIn', { defaultValue: 'Starts in' })}</small>
        <b data-sv-countdown-clock>{big}</b>
        {play.title && <span>{play.title}</span>}
        {spaceId && total > 0 && <small>{t('stories.play.reminded', { n: formatCount(total), defaultValue: '{{n}} reminded' })}</small>}
      </div>
    </>
  );
}

/** The replay itself plays; its timeline is at the foot of the page. */
function ReplaySlide({ url, cover, muted, onReady, onVideo }: { url: string; cover: string | null; muted: boolean; onReady: () => void; onVideo?: (video: HTMLVideoElement | null) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const id = window.setTimeout(onReady, 4000);
    return () => window.clearTimeout(id);
  }, [onReady]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: { destroy: () => void } | null = null;
    if (/\.m3u8(\?|$)/.test(url) && !video.canPlayType('application/vnd.apple.mpegurl')) {
      void import('hls.js').then(({ default: Hls }) => {
        if (!Hls.isSupported() || !ref.current) return;
        const h = new Hls({ startLevel: 0 });
        h.loadSource(url);
        h.attachMedia(ref.current);
        hls = h;
      });
    } else {
      video.src = url;
    }
    return () => { hls?.destroy(); };
  }, [url]);
  useEffect(() => {
    onVideo?.(ref.current);
    return () => onVideo?.(null);
  }, [onVideo]);
  return (
    <video ref={ref} data-sv-media poster={cover ?? undefined} muted={muted} autoPlay playsInline onPlaying={onReady} />
  );
}

function MintSlide({ postId, price, play, cover, onReady }: { postId: string; price?: string | null; play: ActivityPlay; cover: string | null; onReady: () => void }) {
  useEffect(() => { const id = window.setTimeout(onReady, 2500); return () => window.clearTimeout(id); }, [onReady]);
  return (
    <div data-sv-mint>
      <div data-sv-mint-art>
        <NftArt src={cover} postTokenId={postId} alt={play.title ?? ''} className="h-full w-full object-cover" />
      </div>
      <Words play={play} detail={price ? [price, play.detail].filter(Boolean).join(' · ') : undefined} />
    </div>
  );
}

function EventSlide({ eventId, place, going, play, cover, onReady }: { eventId: string; place?: string | null; going?: number; play: ActivityPlay; cover: string | null; onReady: () => void }) {
  const { t } = useTranslation();
  const rsvps = useEventRsvps(eventId);
  const goingList = (rsvps.data ?? []).filter(r => r.status === 'going' || r.status === 'approved');
  const count = Math.max(going ?? 0, goingList.length);
  useEffect(() => { if (!cover) onReady(); }, [cover, onReady]);
  return (
    <>
      {cover ? (
        <img data-sv-activity-full src={cover} alt="" draggable={false} onLoad={onReady} onError={onReady} />
      ) : (
        <div data-sv-activity-full><GeneratedEventCover event={{ id: eventId, title: play.title }} variant="art" /></div>
      )}
      <div data-sv-event>
        {play.title && <b>{play.title}</b>}
        <span>{[play.detail, place].filter(Boolean).join(' · ')}</span>
        {count > 0 && (
          <span data-sv-going>
            {goingList.length > 0 && (
              <span data-sv-going-faces>
                {goingList.slice(0, 4).map(r => {
                  const pic = faceOf(r.wallet_address);
                  return <i key={r.id}>{pic && <img src={pic} alt="" draggable={false} />}</i>;
                })}
              </span>
            )}
            {t('stories.play.going', { n: formatCount(count), defaultValue: '{{n}} going' })}
          </span>
        )}
      </div>
    </>
  );
}

/** The post as a card: picture (video plays muted) and its words. */
function PostSlide({ text, video, play, cover, author, face, muted, onReady }: {
  text?: string | null; video?: string | null; play: ActivityPlay; cover: string | null; author: StoryAuthor; face?: string | null; muted: boolean; onReady: () => void;
}) {
  useEffect(() => { const id = window.setTimeout(onReady, 2500); return () => window.clearTimeout(id); }, [onReady]);
  const [broken, setBroken] = useState(false);
  const [videoBroken, setVideoBroken] = useState(false);
  return (
    <div data-sv-post>
      <article data-sv-post-card>
        {video && !videoBroken ? (
          <video src={video} poster={cover ?? undefined} muted={muted} autoPlay loop playsInline onPlaying={onReady} onError={() => setVideoBroken(true)} />
        ) : cover && !broken ? (
          <img src={cover} alt="" draggable={false} onLoad={onReady} onError={() => setBroken(true)} />
        ) : (
          <div data-sv-post-face>{face ? <img src={face} alt="" draggable={false} /> : null}<span>{author.displayName || author.username}</span></div>
        )}
        {(play.title || text) && (
          <div>
            {play.title && <b>{play.title}</b>}
            {text && text !== play.title && <p>{text}</p>}
          </div>
        )}
      </article>
    </div>
  );
}
