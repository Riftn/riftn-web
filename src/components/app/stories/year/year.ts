import type { TFunction } from 'i18next';
import type { ShelfEntry, StoryAuthor } from '@/lib/api/dehub/stories';
import type { YearData, YearNumbers } from '@/lib/api/dehub/your-year';
import { formatProgress } from '@/lib/api/arcade-leaderboard';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, buildFeedImageUrls, buildImageUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { earnedTier, tierIndex } from '@/lib/staking-badges';
import { activeBadgeScale } from '@/lib/staking-badge-rules';
import { activityItem, type ActivityAction } from '../activity-play';

/** One person in the year: their face, name and how long you watched. */
export interface YearPerson { name: string; avatar: string | null; badge?: string | null; minutes: number }

/** How someone used Riftn most this year. */
export type YearKind = 'owl' | 'builder' | 'host' | 'creator' | 'regular' | 'supporter' | 'explorer';

/** One number on the card you share. */
export interface YearStat { kind: 'hours' | 'lives' | 'ideas' | 'posts' | 'views'; value: number }

/** The pages of someone's year. Numbers only: the words are written where they are drawn. */
export type YearSlide =
  | { type: 'cover' }
  | { type: 'hours'; total: number; months: number[]; moreThan: number | null }
  | { type: 'clock'; peak: number; share: number; hours: number[] }
  | { type: 'people'; people: YearPerson[] }
  | { type: 'streak'; days: number; active: number; busiest: string | null }
  | { type: 'stayed'; host: string; avatar: string | null; badge?: string | null; title: string; minutes: number; at: string }
  | { type: 'hosted'; title: string; at: string; crowd: number; lives: number; minutes: number; longest: number }
  | { type: 'reach'; views: number; likes: number; comments: number; followers: number }
  | { type: 'fan'; name: string; avatar: string | null; badge?: string | null; likes: number; comments: number; tips: number; lives: number }
  | { type: 'likers'; people: { name: string; avatar: string | null; badge?: string | null; likes: number }[] }
  | { type: 'friends'; people: { name: string; avatar: string | null; badge?: string | null; messages: number }[] }
  | { type: 'kind'; kind: YearKind; value: number }
  | { type: 'post'; picture: string | null; text: string; views: number; likes: number; comments: number; reposts: number }
  | { type: 'builds'; posted: number; live: number; ideas: { title: string; at: string; live: boolean }[] }
  | { type: 'badge'; steps: { tier: string; at: string | null }[] }
  | { type: 'games'; played: number; games: { name: string; cover: string; best: string }[] }
  | { type: 'tips'; sent: number; earned: number; people: number; months: number[] }
  | { type: 'card'; stats: YearStat[]; tier: string | null; invite: string }
  | { type: 'wishes'; next: number };

export interface YearActions {
  /** The page as the file that would go out. */
  picture: (slide: YearSlide) => Promise<File | null>;
  /** Open the composer, or the story maker, with that file in it. Nothing is sent from here. */
  post: (file: File, page: number, seconds?: number) => void;
  story: (file: File, page: number, seconds?: number) => void;
  /** Missing where no video can be made. */
  film?: YearFilm;
  save: (slide: YearSlide) => void;
  open: (path: string) => void;
  /** Set in the phone app, where the web's own share sheet and clipboard are missing. */
  elsewhere?: (file: File) => Promise<void>;
  copy?: (text: string) => Promise<void>;
  /** Their own link. Only they can open it. */
  link: string;
  /** Whether that link may show their name and picture. Off until they turn it on. */
  linkShown: () => boolean;
  showLink: (shown: boolean) => Promise<boolean>;
}

/** Pages of the year as a video. */
export interface YearFilm {
  /** A small picture of a page to choose it by. */
  thumb: (slide: YearSlide) => Promise<string | null>;
  /** The pages in this order as one file. Null when it was called off. */
  make: (slides: YearSlide[], options: { music: boolean; onProgress: (done: number) => void; signal: AbortSignal }) => Promise<File | null>;
  save: (file: File) => void | Promise<void>;
}

/** What the share sheet of one page works with. */
export interface YearShare { slide: YearSlide; slides: YearSlide[]; page: number; year: number; actions: YearActions }

/** Someone's year as one entry for the story viewer, a page per slide. */
export function yearEntry(author: StoryAuthor, year: number, slides: YearSlide[], actions: YearActions, t: TFunction, badge?: string | null): ShelfEntry {
  const extra = (slide: YearSlide): ActivityAction | undefined => {
    switch (slide.type) {
      case 'builds': return { label: t('year.openBuild', { defaultValue: 'Open Build' }), icon: 'go', run: () => actions.open('/app/features') };
      case 'games': return { label: t('year.openArcade', { defaultValue: 'Play again' }), icon: 'game', run: () => actions.open('/app/arcade') };
      default: return undefined;
    }
  };
  return {
    author, own: true, following: false, seen: false, latestAt: null,
    items: slides.map((slide, i) => ({ ...activityItem(author, `year:${year}:${i}`, null, null, {
      kind: 'year',
      hideIds: [],
      detail: String(year),
      badge,
      year: slide,
      main: {
        label: slide.type === 'card' ? t('year.shareCard', { defaultValue: 'Share my year' }) : t('year.shareSlide', { defaultValue: 'Share this' }),
        icon: 'share',
        run: () => {},
      },
      yearShare: { slide, slides, page: i, year, actions },
      save: { label: t('common.download', { defaultValue: 'Download' }), icon: 'save', run: () => actions.save(slide) },
      second: extra(slide),
    }), ...(slide.type === 'wishes' && { durationMs: 16_000 }) })),
  };
}

const GAMES: Record<string, { name: string; cover: string }> = {
  'street-slayer': { name: 'Street Slayer', cover: '/arcade/street-slayer.webp' },
};

/** The first day each higher badge was reached, lowest first. */
export function badgeSteps(balances: { balance: number; snapshot_date: string }[], scale: number) {
  const steps: { tier: string; at: string | null }[] = [];
  for (const row of balances) {
    const tier = earnedTier(Number(row.balance) || 0, scale);
    if (!tier) continue;
    if (!steps.length || tierIndex(tier) > tierIndex(steps[steps.length - 1].tier)) steps.push({ tier, at: row.snapshot_date });
  }
  return steps;
}

/** What someone did most, each measured against a busy year of it. Everyone who came along is an explorer. */
export function yearKind(data: YearData): { kind: YearKind; value: number } {
  const plays = data.clock.hours.reduce((a, b) => a + b, 0);
  const live = data.ideas.filter(i => i.status === 'shipped').length;
  const all: { kind: YearKind; value: number; busy: number }[] = [
    { kind: 'owl', value: plays >= 20 ? data.clock.nightShare : 0, busy: 60 },
    { kind: 'builder', value: live, busy: 5 },
    { kind: 'host', value: Math.round((data.hosted?.minutes ?? 0) / 60), busy: 10 },
    { kind: 'creator', value: data.posts, busy: 40 },
    { kind: 'regular', value: data.lives, busy: 25 },
    { kind: 'supporter', value: data.tips.people, busy: 8 },
  ];
  const top = all.sort((a, b) => b.value / b.busy - a.value / a.busy)[0];
  return top.value / top.busy >= 0.5 ? { kind: top.kind, value: top.value } : { kind: 'explorer', value: data.streak?.active ?? 0 };
}

/** Everyone a year names. */
export const yearFaces = (data: YearNumbers): string[] => [...new Set(
  [...data.people, data.stayed?.host, data.fan, ...(data.likers ?? []), ...(data.friends ?? [])].flatMap(p => (p?.address ? [p.address.toLowerCase()] : [])),
)];

/** A year with nothing in a part of it skips that page. `badges` holds the badge picture of the people in it, by address. */
export function yearSlides(data: YearData, me: { tier: string | null; hideBadge: boolean; invite: string }, badges: Record<string, string | null> = {}): YearSlide[] {
  const badge = (p: { address: string }) => badges[p.address.toLowerCase()] ?? undefined;
  const src = (p: { tokenId: number; imageUrl: string | null; imageUrls: string[] } | null | undefined, width?: number) =>
    (p && (buildFeedImageUrls(p.imageUrls, width)?.[0] || buildImageUrl(p.tokenId, p.imageUrl, width))) || null;
  const face = (p: { address: string; avatarImageUrl: string | null }, width?: number) =>
    (p.avatarImageUrl ? buildAvatarUrl(p.address, p.avatarImageUrl, width) : buildAvatarCdnFallbackUrl(p.address)) ?? null;
  const slides: YearSlide[] = [];
  slides.push({ type: 'cover' });

  const hours = data.watched.hours;
  if (hours >= 1) {
    const { months, moreThan } = data.watched;
    slides.push({ type: 'hours', total: Math.round(hours), months, moreThan: moreThan && moreThan >= 50 ? moreThan : null });
  }
  const plays = data.clock.hours.reduce((a, b) => a + b, 0);
  if (plays >= 10) slides.push({ type: 'clock', peak: data.clock.hours.indexOf(Math.max(...data.clock.hours)), share: data.clock.nightShare, hours: data.clock.hours });
  if (data.streak && data.streak.days >= 2) {
    slides.push({ type: 'streak', days: data.streak.days, active: data.streak.active, busiest: data.streak.busiest?.day ?? null });
  }

  const people = data.people.filter(p => p.minutes > 0);
  if (people.length) {
    slides.push({ type: 'people', people: people.map((p, i) => ({ name: personName(p), avatar: face(p, i ? undefined : 1080), badge: badge(p), minutes: p.minutes })) });
  }
  if (data.stayed && data.stayed.minutes >= 5) {
    const { host, title, minutes, at } = data.stayed;
    slides.push({ type: 'stayed', host: personName(host), avatar: face(host, 480), badge: badge(host), title, minutes, at });
  }

  if (data.hosted) {
    const { lives, minutes, crowd, longest } = data.hosted;
    slides.push({ type: 'hosted', title: longest.title, at: longest.at, crowd, lives, minutes, longest: longest.minutes });
  }
  if (data.reach && (data.reach.views > 0 || data.reach.likes > 0)) slides.push({ type: 'reach', ...data.reach });
  if (data.fan) {
    const { likes, comments, tips, lives } = data.fan;
    slides.push({ type: 'fan', name: personName(data.fan), avatar: face(data.fan, 1080), badge: badge(data.fan), likes, comments, tips, lives });
  }
  if (data.likers && data.likers.length > 1) {
    slides.push({ type: 'likers', people: data.likers.map(p => ({ name: personName(p), avatar: face(p), badge: badge(p), likes: p.likes })) });
  }
  if (data.friends?.length) {
    slides.push({ type: 'friends', people: data.friends.map((p, i) => ({ name: personName(p), avatar: face(p, i ? undefined : 480), badge: badge(p), messages: p.messages })) });
  }
  if (data.bestPost) {
    const { text, views, likes, comments, reposts, picture } = data.bestPost;
    slides.push({ type: 'post', picture: picture ? src(data.bestPost, 1080) : null, text, views, likes, comments, reposts });
  }
  const live = data.ideas.filter(i => i.status === 'shipped');
  if (data.ideas.length) {
    slides.push({ type: 'builds', posted: data.ideas.length, live: live.length,
      ideas: (live.length ? live : data.ideas).slice(0, 4).map(i => ({ title: i.title, at: i.created_at, live: i.status === 'shipped' })) });
  }

  const steps = badgeSteps(data.balances, activeBadgeScale());
  const now = me.tier && tierIndex(me.tier) > tierIndex(steps[steps.length - 1]?.tier ?? null) ? me.tier : null;
  if (now) steps.push({ tier: now, at: null });
  if (steps.length) slides.push({ type: 'badge', steps: steps.length > 4 ? [steps[0], ...steps.slice(-3)] : steps });

  const games = data.runs.filter(r => GAMES[r.game]);
  if (games.length) {
    slides.push({ type: 'games', played: games.reduce((n, r) => n + r.runs, 0),
      games: games.map(r => ({ ...GAMES[r.game], best: formatProgress(r.detail?.progress) })) });
  }
  if (data.tips.sent > 0 || data.tips.earned > 0) slides.push({ type: 'tips', ...data.tips });
  if (slides.length > 1) slides.push({ type: 'kind', ...yearKind(data) });

  const all: YearStat[] = [
    { kind: 'hours', value: Math.round(hours) },
    { kind: 'lives', value: data.lives },
    { kind: 'ideas', value: live.length },
    { kind: 'posts', value: data.posts },
    { kind: 'views', value: data.bestPost?.views ?? 0 },
  ];
  slides.push({
    type: 'card',
    stats: all.filter(s => s.value > 0).slice(0, 3),
    tier: me.hideBadge ? null : me.tier,
    invite: me.invite,
  });
  slides.push({ type: 'wishes', next: data.year + 1 });
  return slides;
}
