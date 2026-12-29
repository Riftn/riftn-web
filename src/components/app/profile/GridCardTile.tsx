/**
 * Grid card tiles
 * ===============
 * A profile grid post that carries a card in the feed (a stage, an event, a
 * poll, a quoted or shared post, a link preview, a community, a shop item, a
 * profile) becomes a small copy of that card: the card's picture on top, its
 * name underneath, and a pill top-left saying what it is. A stage that is on
 * right now gets a red "Live stage" pill. A link's picture fills the tile.
 *
 * Every face reads the same query the feed card reads (same cache key), so a
 * card seen in the feed is instant here and the other way round. While a card
 * loads, or if it can't be read (deleted, private), the tile stays the text
 * poster it always was, with the pill added — never an empty box.
 *
 * Pictures and videos that are more than a plain picture or video (a Short, a
 * Comic, a watch-to-earn post) get the same pill: GridKindPill.
 */

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import { dayAt } from '@/lib/day-time';
import { EntityCover } from '@/components/app/covers/EntityCover';
import Mic from '@/components/ui/cut-icons/mic';
import Calendar from '@/components/ui/cut-icons/events';
import Stats from '@/components/ui/cut-icons/stats';
import Quote from '@/components/ui/cut-icons/quote';
import Link2 from '@/components/ui/cut-icons/link';
import Users from '@/components/ui/cut-icons/communities';
import Store from '@/components/ui/cut-icons/store';
import Shorts from '@/components/ui/cut-icons/shorts';
import Packs from '@/components/ui/cut-icons/packs';
import Coins from '@/components/ui/cut-icons/coins';
import Bounties from '@/components/ui/cut-icons/bounties';
import Feedshare from '@/components/ui/cut-icons/feedshare';
import Profile from '@/components/ui/cut-icons/profile';
import LiveTv from '@/components/ui/cut-icons/live-tv';
import Apps from '@/components/ui/cut-icons/apps';
import Governance from '@/components/ui/cut-icons/governance';
import { supabase } from '@/integrations/supabase/client';
import { GeneratedEventCover } from '@/components/app/events/GeneratedEventCover';
import { StageCoverArt } from '@/components/app/stages/StageCoverArt';
import { usePoll } from '@/hooks/use-polls';
import { useCommunity } from '@/hooks/use-communities';
import { useInvitePreview } from '@/hooks/use-community-admin';
import { useStoreById, useStoreListing } from '@/hooks/use-stores';
import { getAccountByUsername } from '@/lib/api/dehub/users';
import { getNFTInfo } from '@/lib/api/dehub';
import type { DeHubNFT } from '@/lib/api/dehub/types';
import { fetchLinkPreview, getLinkPreviewFavicon, peekLinkPreview, type LinkPreviewData } from '@/lib/api/link-preview';
import { xPostParts } from '@/lib/x-preview';
import { outsideImage } from '@/lib/outside-image';
import { buildAvatarUrl, cdnImage, deviceWidth, extractAvatarPath, storageImage } from '@/lib/media-url';
import { useMatureCover } from '@/components/app/cards/MatureTileCover';
import { resolveQuotedPostMedia } from '@/components/app/cards/QuotedPostEmbed';
import { FormatMark } from './FormatMark';
import { linkHost, type GridCardKind, type TextCard } from '@/lib/grid-card';
import { parseSpotifyLink, type SpotifyLink } from '@/lib/spotify';
import { spotifyPositionNow, useSpotifyOnScreen, useSpotifyProgress } from '@/lib/spotify-player';
import {
  PauseGlyph,
  PlayGlyph,
  SpotifyEq,
  SpotifyLogo,
  SpotifySpinner,
  useSpotifyControls,
  useSpotifyItem,
} from '@/components/app/cards/SpotifyCard';
import type { AudioSpace } from '@/types/audio-spaces.types';
import { CoverLook, EventLook, LinkLook, PollLook, SharedLook, SongLook, StageLook, WordsLook } from '@/components/app/looks/PostLook';
import { usePostLooks } from '@/components/app/looks/post-looks';

type IconT = ComponentType<{ className?: string }>;

const SpotifyIcon: IconT = ({ className }) => <SpotifyLogo className={className} />;

const KIND: Record<GridCardKind, { key: string; label: string; Icon: IconT }> = {
  stage: { key: 'stage', label: 'Stage', Icon: Mic },
  event: { key: 'event', label: 'Event', Icon: Calendar },
  poll: { key: 'poll', label: 'Poll', Icon: Stats },
  quote: { key: 'quote', label: 'Quote', Icon: Quote },
  sharedPost: { key: 'shared', label: 'Shared', Icon: Feedshare },
  link: { key: 'link', label: 'Link', Icon: Link2 },
  community: { key: 'community', label: 'Community', Icon: Users },
  shop: { key: 'shop', label: 'Shop', Icon: Store },
  profile: { key: 'profile', label: 'Profile', Icon: Profile },
  film: { key: 'film', label: 'Film', Icon: LiveTv },
  bounty: { key: 'bounty', label: 'Bounty', Icon: Bounties },
  app: { key: 'app', label: 'App', Icon: Apps },
  proposal: { key: 'proposal', label: 'Proposal', Icon: Governance },
  short: { key: 'short', label: 'Short', Icon: Shorts },
  comic: { key: 'comic', label: 'Comic', Icon: Packs },
  earn: { key: 'earn', label: 'Earn', Icon: Coins },
  spotify: { key: 'spotify', label: 'Spotify', Icon: SpotifyIcon },
};

/** What this tile is: its format icon top right (FormatMark). `inline` is kept for callers; the mark always sits in the corner. */
export function GridKindPill({ kind, live }: { kind: GridCardKind; live?: boolean; inline?: boolean }) {
  return <FormatMark kind={kind} live={live} />;
}

/** 1240 -> 1.2K, in the reader's own number style. */
const short = (n: number) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);

const thumb = (url: string | null | undefined) => (url ? cdnImage(url, { width: deviceWidth(260) }) : undefined);

interface FaceProps {
  /** The post's own words, with the card's link taken out. */
  words: string;
  /** Pinned / Repost chip; it takes the pill's place. */
  chip?: ReactNode;
  /** What to draw while the card loads or when it can't be read. */
  fallback: ReactNode;
}

/** The common face: picture on top, name and one line under it. */
function CoverFace({ kind, live, cover, title, sub, chip }: { kind: GridCardKind; live?: boolean; cover: ReactNode; title: string; sub?: string; chip?: ReactNode }) {
  const looks = usePostLooks();
  if (looks) return <><CoverLook cover={cover} title={title} sub={sub} />{chip}</>;
  return (
    <span className={`pmg-mini pmg-mini--${kind}`}>
      <span className="pmg-mini-cover">{cover}</span>
      <span className="pmg-mini-body">
        <span className="pmg-mini-title">{title}</span>
        {sub && <span className="pmg-mini-sub">{sub}</span>}
      </span>
      {chip}<GridKindPill kind={kind} live={live} />
    </span>
  );
}

function StageFace({ stageId, shortId, chip, fallback }: FaceProps & { stageId?: string; shortId?: string }) {
  const { t } = useTranslation();
  const looks = usePostLooks();
  // Same key and query as StageLinkEmbed, so the feed card and this tile share one read.
  const { data: stage } = useQuery({
    queryKey: ['stage-by-id', stageId ?? `short:${shortId}`],
    enabled: !!stageId || !!shortId,
    staleTime: 60_000,
    queryFn: async () => {
      const query = supabase.from('audio_spaces').select('*');
      const { data, error } = await (stageId ? query.eq('id', stageId) : query.eq('short_id', Number(shortId))).single();
      if (error) throw error;
      return data as AudioSpace;
    },
  });
  if (!stage) return <>{fallback}</>;
  if (looks) return <><StageLook stage={stage} />{chip}</>;
  const live = stage.status === 'live';
  const ended = stage.status === 'ended';
  const startsAt = stage.scheduled_at ? new Date(stage.scheduled_at) : null;
  const sub = live
    ? t('profile.gridCard.listening', { count: Math.max(1, (stage.speaker_count || 1) + (stage.listener_count || 0)), value: short(Math.max(1, (stage.speaker_count || 1) + (stage.listener_count || 0))), defaultValue: '{{value}} listening' })
    : ended
      ? (stage.total_listens ? t('profile.gridCard.listens', { count: stage.total_listens, value: short(stage.total_listens), defaultValue: '{{value}} listens' }) : t('stages.ended', 'Ended'))
      : startsAt
        ? dayAt(startsAt)
        : undefined;
  return (
    <CoverFace
      kind="stage"
      live={live}
      chip={chip}
      title={stage.title}
      sub={sub}
      cover={<StageCoverArt src={thumb(stage.cover_image_url)} stage={stage} title={stage.title} />}
    />
  );
}

function EventFace({ eventNumber, chip, fallback }: FaceProps & { eventNumber: string }) {
  const num = parseInt(eventNumber, 10);
  const looks = usePostLooks();
  // Same key and query as EventLinkEmbed.
  const { data: event } = useQuery({
    queryKey: ['event-by-number', num],
    enabled: !isNaN(num),
    queryFn: async () => {
      const { data, error } = await supabase.from('community_events').select('*').eq('event_number', num).single();
      if (error) throw error;
      return data as { id: string; title: string; starts_at: string; location?: string | null; cover_image_url?: string | null };
    },
  });
  if (!event) return <>{fallback}</>;
  const start = new Date(event.starts_at);
  if (looks) {
    return (
      <>
        <EventLook event={event} cover={event.cover_image_url
          ? <img src={cdnImage(event.cover_image_url, { width: deviceWidth(480) })} alt="" loading="lazy" decoding="async" />
          : <GeneratedEventCover event={event} variant="day" />} />
        {chip}
      </>
    );
  }
  return (
    <CoverFace
      kind="event"
      chip={chip}
      title={event.title}
      sub={dayAt(start)}
      cover={event.cover_image_url
        ? <img src={thumb(event.cover_image_url)} alt="" loading="lazy" decoding="async" />
        : <GeneratedEventCover event={event} variant="day" />}
    />
  );
}

function PollFace({ tokenId, words, chip, fallback }: FaceProps & { tokenId: number }) {
  const { t } = useTranslation();
  const looks = usePostLooks();
  const { data: poll } = usePoll(tokenId);
  if (!poll) return <>{fallback}</>;
  const total = poll.totalVotes || poll.options.reduce((n, o) => n + (o.voteCount || 0), 0);
  if (looks) return <><PollLook question={poll.question || words} votes={total} />{chip}</>;
  return (
    <span className="pmg-mini pmg-mini--poll">
      <span className="pmg-mini-poll">
        <span className="pmg-mini-q">{poll.question || words}</span>
        {poll.options.slice(0, 3).map((o) => {
          const share = total ? o.voteCount / total : 0;
          return (
            <span key={o.index} className="pmg-mini-opt">
              <i style={{ width: `${Math.round(share * 100)}%` }} />
              <b>{o.text}</b>
              <small>{Math.round(share * 100)}%</small>
            </span>
          );
        })}
        <span className="pmg-mini-sub">{t('profile.gridCard.votes', { count: total, value: short(total), defaultValue: '{{value}} votes' })}</span>
      </span>
      {chip}<GridKindPill kind="poll" />
    </span>
  );
}

/** A post inside a post: quotes, and links to another Riftn post. */
function PostInPost({ kind, post, words, chip }: { kind: GridCardKind; post: DeHubNFT; words: string; chip?: ReactNode }) {
  const { thumbnailUrl, gated, rating } = resolveQuotedPostMedia(post);
  const covered = useMatureCover()(rating);
  const looks = usePostLooks();
  const picture = gated || covered ? undefined : thumbnailUrl;
  const name = post.minterDisplayName || post.mintername || post.minterUsername || '';
  const text = (post.name || post.description || '').replace(/\s+/g, ' ').trim();
  if (looks) {
    const user = post.minterUser;
    return (
      <>
        <SharedLook words={words} image={picture} text={gated || covered ? '' : text}
          name={user?.displayName || name || user?.username || ''}
          avatar={buildAvatarUrl(post.minter || user?.address || '', extractAvatarPath(user) || extractAvatarPath(post))} />
        {chip}
      </>
    );
  }
  return (
    <span className={`pmg-mini pmg-mini--${kind}`}>
      <span className="pmg-mini-quote">
        {words && <span className="pmg-mini-own">{words}</span>}
        <span className="pmg-mini-quoted" data-pictured={picture ? '' : undefined}>
          {picture && <img src={thumb(picture)} alt="" loading="lazy" decoding="async" />}
          {name && <b>{name}</b>}
          {text && <span>{text}</span>}
        </span>
      </span>
      {chip}<GridKindPill kind={kind} />
    </span>
  );
}

function SharedPostFace({ tokenId, words, chip, fallback }: FaceProps & { tokenId: string }) {
  // Same key as SharedPostEmbed and the post page.
  const { data: post } = useQuery({
    queryKey: ['single-post', tokenId],
    queryFn: () => getNFTInfo(tokenId),
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
  if (!post) return <>{fallback}</>;
  return <PostInPost kind="sharedPost" post={post} words={words} chip={chip} />;
}

function LinkFace({ url, words, chip, fallback }: FaceProps & { url: string }) {
  const { data: preview } = useQuery({
    queryKey: ['grid-link-preview', url],
    queryFn: () => fetchLinkPreview(url),
    initialData: () => peekLinkPreview(url) ?? undefined,
    staleTime: 30 * 60_000,
    retry: false,
  });
  if (!preview?.title) return <>{fallback}</>;
  return <LinkFaceBody key={preview.image ?? ''} url={url} preview={preview} words={words} chip={chip} />;
}

const XLogo = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

/**
 * A link in the grid. Its picture fills the tile with the page's name and site
 * over a dark fade. With no picture (every X post, or one that fails to load)
 * the words take the tile instead.
 */
function LinkFaceBody({ url, preview, words, chip }: { url: string; preview: LinkPreviewData; words: string; chip?: ReactNode }) {
  const looks = usePostLooks();
  const [noPicture, setNoPicture] = useState(false);
  const [noIcon, setNoIcon] = useState(false);
  const image = noPicture ? undefined : outsideImage(preview.image);
  const xPost = xPostParts(preview);
  const icon = getLinkPreviewFavicon(url);
  if (looks) {
    return (
      <>
        {image
          ? <LinkLook image={image} host={linkHost(url)} title={words ? undefined : preview.title} onError={() => setNoPicture(true)} />
          : <WordsLook words={words || (xPost ? xPost.text : preview.title)} />}
        {chip}
      </>
    );
  }
  return (
    <span className="pmg-mini pmg-link" data-picture={image ? '' : undefined} data-chip={chip ? '' : undefined} data-on-media={image ? '' : undefined}>
      {image && (
        <>
          <img className="pmg-link-picture" src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setNoPicture(true)} />
          <span className="pmg-link-fade" />
        </>
      )}
      {!image && xPost && <XLogo className="pmg-link-mark" />}
      <span className="pmg-link-body">
        {xPost && <span className="pmg-link-name">{xPost.name}</span>}
        <span className="pmg-link-title">{xPost ? xPost.text : preview.title}</span>
        <span className="pmg-link-site">
          {xPost
            ? <XLogo />
            : icon && !noIcon && <img src={icon} alt="" loading="lazy" decoding="async" onError={() => setNoIcon(true)} />}
          <span>{xPost ? xPost.handle : linkHost(url)}</span>
        </span>
      </span>
      {chip}<GridKindPill kind="link" />
    </span>
  );
}

/** Thin bar along the tile's foot while its song plays. */
function SpotifyTileBar({ active }: { active: boolean }) {
  const progress = useSpotifyProgress();
  const fillRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const paint = () => {
      const ratio = active && progress.duration ? Math.min(1, spotifyPositionNow(progress) / progress.duration) : 0;
      if (fillRef.current) fillRef.current.style.transform = `scaleX(${ratio})`;
    };
    paint();
    if (!active || !progress.playing) return;
    const timer = window.setInterval(paint, 250);
    return () => window.clearInterval(timer);
  }, [active, progress]);
  return <span className="pmg-spotify-bar" aria-hidden><i ref={fillRef} style={{ transform: 'scaleX(0)' }} /></span>;
}

/**
 * A Spotify post in the grid: the cover over its own blur, like an audio
 * tile, with a green Play that plays it right here. The rest of the tile
 * still opens the post.
 */
function SpotifyFace({ url, link, chip, fallback }: FaceProps & { url: string; link: SpotifyLink }) {
  const { data: preview } = useQuery({
    queryKey: ['grid-link-preview', url],
    queryFn: () => fetchLinkPreview(url),
    initialData: () => peekLinkPreview(url) ?? undefined,
    staleTime: 30 * 60_000,
    retry: false,
  });
  if (!preview?.title) return <>{fallback}</>;
  return <SpotifyFaceBody preview={preview} link={link} chip={chip} />;
}

function SpotifyFaceBody({ preview, link, chip }: { preview: LinkPreviewData; link: SpotifyLink; chip?: ReactNode }) {
  const { t } = useTranslation();
  const item = useSpotifyItem(preview, link);
  const { isCurrent, isPlaying, isLoading, play } = useSpotifyControls(item);
  const ref = useRef<HTMLSpanElement>(null);
  useSpotifyOnScreen(ref, link.uri);
  const looks = usePostLooks();
  const image = outsideImage(preview.image);
  const label = isPlaying ? t('spotify.pause', { defaultValue: 'Pause' }) : t('spotify.play', { defaultValue: 'Play' });
  const playKey = (
    <span
      role="button"
      tabIndex={0}
      aria-label={`${label}: ${item.title}`}
      data-keep-round
      className="pmg-spotify-play"
      onClick={play}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') play(e); }}
    >
      {isLoading ? <SpotifySpinner /> : isPlaying ? <PauseGlyph /> : <PlayGlyph />}
    </span>
  );
  if (looks) return <span ref={ref} className="contents"><SongLook id={link.uri} title={item.title} cover={image} play={playKey} />{chip}</span>;
  return (
    <span ref={ref} data-on-media className="pmg-mini pmg-spotify" data-playing={isPlaying || undefined} data-spotify-tile>
      {image ? <span className="pmg-audio-blur" style={{ backgroundImage: `url(${image})` }} /> : <span className="pmg-audio-blur pmg-audio-blur--empty" />}
      <span className="pmg-audio-cover">
        {image ? <img src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <SpotifyLogo />}
        {playKey}
      </span>
      <span className="pmg-spotify-text">
        <span className="pmg-spotify-title">{isCurrent && <SpotifyEq playing={isPlaying} />}<b>{item.title}</b></span>
        <span className="pmg-spotify-sub">{item.subtitle}</span>
      </span>
      {isCurrent && <SpotifyTileBar active={isCurrent} />}
      {chip}<GridKindPill kind="spotify" />
    </span>
  );
}

function CommunityFace({ slug, chip, fallback }: FaceProps & { slug: string }) {
  const { t } = useTranslation();
  const { data: community } = useCommunity(slug);
  if (!community) return <>{fallback}</>;
  const art = community.banner_url || community.avatar_url;
  return (
    <CoverFace
      kind="community"
      chip={chip}
      title={community.name}
      sub={t('profile.gridCard.members', { count: community.member_count ?? 0, value: short(community.member_count ?? 0), defaultValue: '{{value}} members' })}
      cover={art ? <img src={storageImage(art, deviceWidth(260))} alt="" loading="lazy" decoding="async" /> : <EntityCover kind="community" source={{ id: community.id, title: community.name }} variant="scene" />}
    />
  );
}

function InviteFace({ code, chip, fallback }: FaceProps & { code: string }) {
  const { t } = useTranslation();
  const { data: invite } = useInvitePreview(code);
  if (!invite?.is_valid || !invite.name) return <>{fallback}</>;
  const art = invite.banner_url || invite.avatar_url;
  return (
    <CoverFace
      kind="community"
      chip={chip}
      title={invite.name}
      sub={typeof invite.member_count === 'number' ? t('profile.gridCard.members', { count: invite.member_count, value: short(invite.member_count), defaultValue: '{{value}} members' }) : undefined}
      cover={art ? <img src={storageImage(art, deviceWidth(260))} alt="" loading="lazy" decoding="async" /> : <EntityCover kind="community" source={{ id: code, title: invite.name }} variant="scene" />}
    />
  );
}

function ListingFace({ listingId, chip, fallback }: FaceProps & { listingId: string }) {
  const { data: listing } = useStoreListing(listingId);
  if (!listing) return <>{fallback}</>;
  const image = ((listing.images as string[]) || [])[0];
  const price = Number(listing.price);
  return (
    <CoverFace
      kind="shop"
      chip={chip}
      title={listing.title}
      sub={price > 0 ? `$${price.toLocaleString(undefined, { minimumFractionDigits: price % 1 ? 2 : 0, maximumFractionDigits: 2 })}` : (listing as { stores?: { name?: string } }).stores?.name}
      cover={image ? <img src={thumb(image)} alt="" loading="lazy" decoding="async" /> : null}
    />
  );
}

function StoreFace({ storeId, chip, fallback }: FaceProps & { storeId: string }) {
  const { t } = useTranslation();
  const { data: store } = useStoreById(storeId);
  if (!store) return <>{fallback}</>;
  const art = store.banner_url || store.avatar_url;
  return (
    <CoverFace
      kind="shop"
      chip={chip}
      title={store.name || t('stores.store', 'Store')}
      cover={art ? <img src={storageImage(art, deviceWidth(260))} alt="" loading="lazy" decoding="async" /> : <EntityCover kind="store" source={{ id: store.id, title: store.name }} variant="scene" />}
    />
  );
}

function ProfileFace({ username, chip, fallback }: FaceProps & { username: string }) {
  // Same key as ProfileLinkEmbed.
  const { data: user } = useQuery({
    queryKey: ['profile-link-embed', username.toLowerCase()],
    queryFn: () => getAccountByUsername(username),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    retry: 1,
  });
  // The account payload has grown names over the years; read every spelling ProfileLinkEmbed reads.
  const u = user as (Record<string, string | undefined> & { username?: string }) | undefined;
  const address = u?.address || u?.wallet_address || '';
  if (!u || (!u.username && !address)) return <>{fallback}</>;
  const handle = (u.username || username).replace('@', '');
  const avatar = buildAvatarUrl(address, u.avatarImageUrl || u.avatarUrl || u.avatar_url);
  return (
    <CoverFace
      kind="profile"
      chip={chip}
      title={u.displayName || u.display_name || handle}
      sub={`@${handle}`}
      cover={avatar ? <img src={avatar} alt="" loading="lazy" decoding="async" className="pmg-mini-avatar" /> : null}
    />
  );
}

interface GridCardTileProps extends FaceProps {
  card: TextCard;
  /** On-chain token id of the post: polls hang off it. */
  tokenId: number;
  quotedPost?: DeHubNFT | null;
}

/** The face for a text post that carries a card. Falls back to the poster while loading. */
export function GridCardFace({ card, tokenId, quotedPost, ...face }: GridCardTileProps) {
  const link = card.link;
  switch (card.kind) {
    case 'quote':
      return quotedPost ? <PostInPost kind="quote" post={quotedPost} words={face.words} chip={face.chip} /> : <>{face.fallback}</>;
    case 'stage':
      return <StageFace {...face} stageId={link?.stageId} shortId={link?.stageShortId} />;
    case 'event':
      return link?.eventNumber ? <EventFace {...face} eventNumber={link.eventNumber} /> : <>{face.fallback}</>;
    case 'community':
      if (link?.code) return <InviteFace {...face} code={link.code} />;
      return link?.slug ? <CommunityFace {...face} slug={link.slug} /> : <>{face.fallback}</>;
    case 'shop':
      if (link?.listingId) return <ListingFace {...face} listingId={link.listingId} />;
      return link?.storeId ? <StoreFace {...face} storeId={link.storeId} /> : <>{face.fallback}</>;
    case 'sharedPost':
      return link?.tokenId ? <SharedPostFace {...face} tokenId={link.tokenId} /> : <>{face.fallback}</>;
    case 'profile':
      return link?.username ? <ProfileFace {...face} username={link.username} /> : <>{face.fallback}</>;
    case 'link':
      return card.url ? <LinkFace {...face} url={card.url} /> : <>{face.fallback}</>;
    case 'spotify': {
      const song = parseSpotifyLink(card.url);
      return card.url && song ? <SpotifyFace {...face} url={card.url} link={song} /> : <>{face.fallback}</>;
    }
    case 'poll':
      return <PollFace {...face} tokenId={tokenId} />;
    default:
      // Film, bounty, app and proposal links: the poster with its pill.
      return <>{face.fallback}</>;
  }
}
