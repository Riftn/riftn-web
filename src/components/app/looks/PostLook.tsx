/**
 * Post looks
 * ==========
 * How each kind of post looks in Immersive: a strip of photos, big words, a
 * song's cover with its wave, a Short in a tall window, the people on a stage,
 * a poll as one big question, an article cover, a link's whole picture, a
 * shared post as a card and an event as a poster with its date.
 *
 * Every size is a share of the look's own width (container units), so the same
 * look works in a profile tile, a desktop Home tile and a full post. Inside a
 * tile it fills the tile; inside a post (`card`) it has a shape of its own.
 */
import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { generateBars } from '@/components/app/audio/StaticWaveform';
import { useStageSpeakers } from '@/components/app/stories/useStageSpeakers';
import { LiveDot } from '@/components/app/live/LiveDot';
import Mic from '@/components/ui/cut-icons/mic';
import Link2 from '@/components/ui/cut-icons/link';
import { buildAvatarUrl, cdnImage, deviceWidth } from '@/lib/media-url';
import { getStreamActivities } from '@/lib/api/dehub/livestream';
import { initialOf } from '@/lib/person-name';
import { formatCount } from '@/lib/format-count';
import { dayAt } from '@/lib/day-time';
import type { AudioSpace } from '@/types/audio-spaces.types';
import { usePostLooks } from './post-looks';
import './post-look.css';

const picture = (url: string | undefined, width: number) => (url ? cdnImage(url, { width: deviceWidth(width) }) : undefined);

function Look({ kind, children }: { kind: string; children: ReactNode }) {
  const looks = usePostLooks();
  return (
    <span className="look" data-look={kind} data-look-card={looks?.card || undefined} data-look-small={looks?.small || undefined} data-on-media>
      <span className="look-in">{children}</span>
    </span>
  );
}

/** The post's own picture, blurred, behind whatever stands in front of it. */
function Glow({ src }: { src?: string }) {
  return <span className="look-glow" aria-hidden>{src && <img src={src} alt="" loading="lazy" decoding="async" />}</span>;
}

/** A song's shape: the same bars for the same post every time. */
export function SongWave({ seed, bars = 44 }: { seed: string; bars?: number }) {
  const heights = useMemo(() => generateBars(seed, bars), [seed, bars]);
  return <span className="look-wave" aria-hidden>{heights.map((h, i) => <i key={i} style={{ height: `${Math.max(12, Math.round(h * 100))}%` }} />)}</span>;
}

/** Fewer words, bigger letters. */
const sizeOf = (text: string) => (text.length <= 40 ? 'xl' : text.length <= 110 ? 'l' : text.length <= 220 ? 'm' : 's');

export function WordsLook({ words }: { words: string }) {
  return <Look kind="words"><span className="look-words" data-size={sizeOf(words)}>{words}</span></Look>;
}

export function PhotosLook({ images, eager }: { images: string[]; eager?: boolean }) {
  return (
    <Look kind="photos">
      {images.slice(0, 4).map((src, i) => (
        <img key={src + i} src={picture(src, 360)} alt="" loading={eager && i < 2 ? 'eager' : 'lazy'} decoding="async" />
      ))}
    </Look>
  );
}

export function SongLook({ id, title, cover, play }: { id: string; title: string; cover?: string; play?: ReactNode }) {
  return (
    <Look kind="song">
      {cover && <img className="look-fill" src={picture(cover, 480)} alt="" loading="lazy" decoding="async" />}
      <span className="look-fade" />
      <span className="look-foot">
        <span className="look-main">
          <b className="look-title">{title}</b>
          <SongWave seed={id} />
        </span>
        {play}
      </span>
    </Look>
  );
}

/** A tall video in the middle of its own glow. */
export function TallLook({ cover, eager }: { cover?: string; eager?: boolean }) {
  const src = picture(cover, 480);
  return (
    <Look kind="tall">
      <Glow src={src} />
      {src && <img className="look-window" src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" />}
    </Look>
  );
}

const Face = ({ src, name, lead }: { src?: string; name: string; lead?: boolean }) => (
  <span className="look-face" data-lead={lead || undefined}>
    <i>{initialOf(name || '?')}</i>
    {src && <img src={src} alt="" loading="lazy" decoding="async" onError={(e) => { e.currentTarget.hidden = true; }} />}
  </span>
);

export function StageLook({ stage, action }: { stage: AudioSpace; action?: ReactNode }) {
  const { t } = useTranslation();
  const live = stage.status === 'live';
  const { data: talking = [] } = useStageSpeakers(live ? stage.id : undefined);
  const host = { wallet_address: stage.host_wallet_address, username: stage.host_username, avatar: stage.host_avatar };
  const people = talking.length ? talking.slice(0, 4) : [host];
  const here = Math.max(1, (stage.speaker_count || 1) + (stage.listener_count || 0));
  const when = live ? null : stage.status === 'ended' ? t('stages.ended', 'Ended') : stage.scheduled_at ? dayAt(new Date(stage.scheduled_at)) : null;
  return (
    <Look kind="stage">
      <Glow src={stage.cover_image_url ? picture(stage.cover_image_url, 200) : buildAvatarUrl(host.wallet_address || '', host.avatar)} />
      <span className="look-people" data-count={people.length}>
        {people.map((person, i) => (
          <Face key={person.wallet_address || i} lead={i === 0 && live} name={person.username || ''} src={buildAvatarUrl(person.wallet_address || '', person.avatar)} />
        ))}
      </span>
      {live && <span className="look-live"><LiveDot className="size-[0.5em]" />{t('feedView.live', 'LIVE')}</span>}
      <span className="look-foot">
        <span className="look-main"><b className="look-title">{stage.title}</b>{when && <span className="look-sub">{when}</span>}</span>
        {live && <span className="look-sub look-count"><Mic />{formatCount(here)}</span>}
        {action}
      </span>
    </Look>
  );
}

interface EventLike { title: string; starts_at: string; location?: string | null }

export function EventLook({ event, cover, action }: { event: EventLike; cover: ReactNode; action?: ReactNode }) {
  const { i18n } = useTranslation();
  const start = new Date(event.starts_at);
  const valid = !isNaN(start.getTime());
  return (
    <Look kind="event">
      <span className="look-cover">{cover}</span>
      <span className="look-fade" />
      {valid && (
        <span className="look-date">
          <small>{start.toLocaleDateString(i18n.language, { month: 'short' })}</small>
          <b>{start.getDate()}</b>
        </span>
      )}
      <span className="look-foot">
        <span className="look-main">
          <b className="look-title">{event.title}</b>
          <span className="look-sub">{[valid ? start.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' }) : '', /^https?:/i.test(event.location ?? '') ? '' : event.location].filter(Boolean).join(' · ')}</span>
        </span>
        {action}
      </span>
    </Look>
  );
}

export function PollLook({ question, votes }: { question: string; votes: number }) {
  const { t } = useTranslation();
  const looks = usePostLooks();
  return (
    <Look kind="poll">
      <Glow src={looks?.avatar} />
      <span className="look-ask">
        <b data-size={sizeOf(question)}>{question}</b>
        {votes > 0 && <span className="look-sub">{t('profile.gridCard.votes', { count: votes, value: formatCount(votes), defaultValue: '{{value}} votes' })}</span>}
      </span>
    </Look>
  );
}

export function ArticleLook({ title, cover, minutes, eager }: { title: string; cover?: string; minutes: number; eager?: boolean }) {
  const { t } = useTranslation();
  return (
    <Look kind="article">
      {cover && <img className="look-fill" src={picture(cover, 480)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" />}
      {cover && <span className="look-fade" />}
      <span className="look-foot">
        <span className="look-main">
          <b className="look-title">{title}</b>
          <span className="look-sub">{t('profile.articleMinRead', '{{count}} min read', { count: minutes })}</span>
        </span>
      </span>
    </Look>
  );
}

/** A link's whole picture and its site. The page's name is only added where the post has no words of its own. */
export function LinkLook({ image, host, title, onError }: { image: string; host: string; title?: string; onError: () => void }) {
  return (
    <Look kind="link">
      <img className="look-fill" src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={onError} />
      <span className="look-fade" />
      <span className="look-foot"><span className="look-main">
        {title && <b className="look-title">{title}</b>}
        <span className="look-sub look-site"><Link2 />{host}</span>
      </span></span>
    </Look>
  );
}

export function SharedLook({ words, image, name, avatar, text }: { words: string; image?: string; name: string; avatar?: string; text: string }) {
  const src = picture(image, 480);
  return (
    <Look kind="shared">
      {words && <span className="look-own">{words}</span>}
      <span className="look-inside">
        {src ? <><Glow src={src} /><img className="look-whole" src={src} alt="" loading="lazy" decoding="async" /><span className="look-fade" /></> : <span className="look-inside-words">{text}</span>}
        {name && <span className="look-by"><Face src={avatar} name={name} />{name}</span>}
      </span>
    </Look>
  );
}

/** Anything else that is a picture with a name: a shop item, a community, a profile. */
export function CoverLook({ cover, title, sub }: { cover: ReactNode; title: string; sub?: string }) {
  return (
    <Look kind="cover">
      <span className="look-cover">{cover}</span>
      <span className="look-fade" />
      <span className="look-foot"><span className="look-main"><b className="look-title">{title}</b>{sub && <span className="look-sub">{sub}</span>}</span></span>
    </Look>
  );
}

const CHAT_KINDS = ['LIKE', 'REACTION', 'JOINED', 'LEFT', 'TIP'];

/** The last lines of a live's chat, floating over its picture. */
export function LiveChatLines({ streamId, lines = 3, enabled = true }: { streamId?: string; lines?: number; enabled?: boolean }) {
  const valid = !!streamId && /^[a-f\d]{24}$/i.test(streamId);
  const { data = [] } = useQuery({
    queryKey: ['live-chat-lines', streamId],
    enabled: enabled && valid,
    queryFn: async () => (await getStreamActivities(streamId!, { unit: 20, exclude: CHAT_KINDS })).result
      .filter((line) => (line.type === 'comment' || line.type === 'message') && line.message?.trim()),
    refetchInterval: 8_000,
    retry: false,
  });
  // Newest first from the server; the newest reads last, like the room's own chat.
  const last = data.slice(0, lines).reverse();
  if (!last.length) return null;
  return (
    <span className="look-chat" data-on-media aria-hidden>
      {last.map((line) => (
        <span key={line.id}>
          <Face src={buildAvatarUrl(line.address, line.avatarUrl)} name={line.displayName || line.username || ''} />
          <span><b>{line.displayName || line.username}</b> {line.message}</span>
        </span>
      ))}
    </span>
  );
}
