import type { TFunction } from 'i18next';
import type { ShelfEntry, StoryAuthor } from '@/lib/api/dehub/stories';
import type { YearData } from '@/lib/api/dehub/your-year';
import { formatProgress } from '@/lib/api/arcade-leaderboard';
import { buildAvatarCdnFallbackUrl, buildAvatarUrl, buildFeedImageUrls, buildImageUrl } from '@/lib/media-url';
import { personName } from '@/lib/person-name';
import { earnedTier, tierIndex } from '@/lib/staking-badges';
import { activeBadgeScale } from '@/lib/staking-badge-rules';
import { activityItem, type ActivityAction } from '../activity-play';

/** One person in the year: their face, name and how long you watched. */
export interface YearPerson { name: string; avatar: string | null; minutes: number }

/** One number on the card you share. */
export interface YearStat { kind: 'hours' | 'lives' | 'ideas' | 'posts' | 'views'; value: number }

/** The pages of someone's year. Numbers only: the words are written where they are drawn. */
export type YearSlide =
  | { type: 'cover'; pictures: string[] }
  | { type: 'hours'; total: number; months: number[] }
  | { type: 'clock'; peak: number; share: number; hours: number[] }
  | { type: 'people'; people: YearPerson[] }
  | { type: 'night'; picture: string | null; host: string; title: string; minutes: number; at: string }
  | { type: 'post'; picture: string | null; text: string; views: number; likes: number; comments: number; reposts: number }
  | { type: 'builds'; posted: number; live: number; ideas: { title: string; at: string; live: boolean }[] }
  | { type: 'badge'; steps: { tier: string; at: string | null }[] }
  | { type: 'games'; played: number; games: { name: string; cover: string; best: string }[] }
  | { type: 'tips'; sent: number; earned: number; people: number; months: number[] }
  | { type: 'card'; picture: string | null; stats: YearStat[]; tier: string | null; invite: string };

export interface YearActions {
  share: () => void;
  open: (path: string) => void;
}

/** Someone's year as one entry for the story viewer, a page per slide. */
export function yearEntry(author: StoryAuthor, year: number, slides: YearSlide[], actions: YearActions, t: TFunction): ShelfEntry {
  const share: ActivityAction = { label: t('year.shareCard', { defaultValue: 'Share my year' }), icon: 'share', run: actions.share };
  const main = (slide: YearSlide): ActivityAction => {
    switch (slide.type) {
      case 'builds': return { label: t('year.openBuild', { defaultValue: 'Open Build' }), icon: 'go', run: () => actions.open('/app/features') };
      case 'games': return { label: t('year.openArcade', { defaultValue: 'Play again' }), icon: 'game', run: () => actions.open('/app/arcade') };
      default: return share;
    }
  };
  return {
    author, own: true, following: false, seen: false, latestAt: null,
    items: slides.map((slide, i) => activityItem(author, `year:${year}:${i}`, null, null, {
      kind: 'year',
      hideIds: [],
      detail: String(year),
      year: slide,
      main: main(slide),
    })),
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

/** A year with nothing in a part of it skips that page. */
export function yearSlides(data: YearData, me: { tier: string | null; hideBadge: boolean; invite: string }): YearSlide[] {
  const src = (p: { tokenId: number; imageUrl: string | null; imageUrls: string[] } | null, width?: number) =>
    (p && (buildFeedImageUrls(p.imageUrls, width)?.[0] || buildImageUrl(p.tokenId, p.imageUrl, width))) || null;
  const slides: YearSlide[] = [];
  slides.push({ type: 'cover', pictures: data.pictures.map(p => src(p, 400)).filter((u): u is string => !!u) });

  const hours = data.watched.hours;
  if (hours >= 1) slides.push({ type: 'hours', total: Math.round(hours), months: data.watched.months });

  const plays = data.clock.hours.reduce((a, b) => a + b, 0);
  if (plays >= 10) slides.push({ type: 'clock', peak: data.clock.hours.indexOf(Math.max(...data.clock.hours)), share: data.clock.nightShare, hours: data.clock.hours });

  const people = data.people.filter(p => p.minutes > 0);
  if (people.length) {
    slides.push({ type: 'people', people: people.map(p => ({
      name: personName(p),
      avatar: (p.avatarImageUrl ? buildAvatarUrl(p.address, p.avatarImageUrl) : buildAvatarCdnFallbackUrl(p.address)) ?? null,
      minutes: p.minutes,
    })) });
  }
  if (data.longestLive && data.longestLive.minutes >= 5) {
    const { host, title, minutes, at, picture } = data.longestLive;
    slides.push({ type: 'night', picture: src(picture), host: personName(host), title, minutes, at });
  }
  if (data.bestPost) {
    const { text, views, likes, comments, reposts, picture } = data.bestPost;
    slides.push({ type: 'post', picture: picture ? src(data.bestPost) : null, text, views, likes, comments, reposts });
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

  const all: YearStat[] = [
    { kind: 'hours', value: Math.round(hours) },
    { kind: 'lives', value: data.lives },
    { kind: 'ideas', value: live.length },
    { kind: 'posts', value: data.posts },
    { kind: 'views', value: data.bestPost?.views ?? 0 },
  ];
  slides.push({
    type: 'card',
    picture: src(data.pictures[0] ?? null),
    stats: all.filter(s => s.value > 0).slice(0, 3),
    tier: me.hideBadge ? null : me.tier,
    invite: me.invite,
  });
  return slides;
}
