import type { TFunction } from 'i18next';
import { formatCount } from '@/lib/format-count';
import type { YearKind, YearSlide } from './year';

/** The words on a page. `big` is a number that counts up, or a short word drawn as large. */
export interface YearWords { big?: number | string; title: string; detail?: string }
export interface YearVoice { t: TFunction; locale: string; year: string; name: string; tier: (tier: string) => string }

/** Where a badge goes in a line that names someone: after the name, or after the line when the name runs on ("Kai's"). */
export function badgeSpot(text: string, name: string): [before: string, after: string] | null {
  const at = name ? text.indexOf(name) : -1;
  if (at < 0) return null;
  const next = text.slice(at + name.length);
  return /^[\p{L}'’]/u.test(next) ? [text, ''] : [text.slice(0, at + name.length), next];
}

export const hourName = (h: number, locale: string) => new Date(2026, 0, 1, h).toLocaleTimeString(locale, { hour: 'numeric' });
const topIndex = (values: number[]) => values.indexOf(Math.max(...values));
const onDay = (at: string, locale: string, options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleDateString(locale, options);

export function spent(minutes: number, t: TFunction): string {
  if (minutes < 60) return t('year.minutesShort', { minutes, defaultValue: '{{minutes}}m' });
  const h = Math.floor(minutes / 60);
  return h >= 10 || !(minutes % 60)
    ? t('year.hoursShort', { hours: formatCount(Math.round(minutes / 60)), defaultValue: '{{hours}}h' })
    : t('year.hoursMinutes', { h, m: minutes % 60, defaultValue: '{{h}}h {{m}}m' });
}

/** The names of the small numbers. */
export const yearLabels = (t: TFunction) => ({
  likes: t('year.likes', { defaultValue: 'Likes' }), comments: t('year.comments', { defaultValue: 'Comments' }),
  tips: t('year.tips', { defaultValue: 'Tips' }), lives: t('year.lives', { defaultValue: 'Lives' }),
  followers: t('year.newFollowers', { defaultValue: 'New followers' }), onAir: t('year.onAir', { defaultValue: 'On air' }), longest: t('year.longest', { defaultValue: 'Longest' }),
});

export function kindName(kind: YearKind, t: TFunction): string {
  switch (kind) {
    case 'owl': return t('year.kindOwl', { defaultValue: 'Night owl' });
    case 'builder': return t('year.kindBuilder', { defaultValue: 'Builder' });
    case 'host': return t('year.kindHost', { defaultValue: 'Host' });
    case 'creator': return t('year.kindCreator', { defaultValue: 'Creator' });
    case 'regular': return t('year.kindRegular', { defaultValue: 'Live regular' });
    case 'supporter': return t('year.kindSupporter', { defaultValue: 'Supporter' });
    case 'explorer': return t('year.kindExplorer', { defaultValue: 'Explorer' });
  }
}

function kindReason(kind: YearKind, value: number, t: TFunction): string {
  const n = { count: value, n: formatCount(value) };
  switch (kind) {
    case 'owl': return t('year.whyOwl', { ...n, defaultValue: '{{n}}% of your watching was after 8 PM' });
    case 'builder': return t('year.whyBuilder', { ...n, defaultValue_one: '{{n}} idea of yours went live', defaultValue_other: '{{n}} ideas of yours went live' });
    case 'host': return t('year.whyHost', { ...n, defaultValue_one: 'You were on air for {{n}} hour', defaultValue_other: 'You were on air for {{n}} hours' });
    case 'creator': return t('year.whyCreator', { ...n, defaultValue_one: 'You shared {{n}} post', defaultValue_other: 'You shared {{n}} posts' });
    case 'regular': return t('year.whyRegular', { ...n, defaultValue_one: 'You turned up to {{n}} live', defaultValue_other: 'You turned up to {{n}} lives' });
    case 'supporter': return t('year.whySupporter', { ...n, defaultValue_one: 'You tipped {{n}} person', defaultValue_other: 'You tipped {{n}} people' });
    case 'explorer': return value > 0
      ? t('year.whyExplorer', { ...n, defaultValue_one: 'You came by on {{n}} day', defaultValue_other: 'You came by on {{n}} days' })
      : t('year.coverDetail', { defaultValue: 'What you watched, made and played on Riftn' });
  }
}

/** One greeting in two parts, each as one line and as the two evenest halves of it. */
export function yearWishes(t: TFunction): string[][] {
  return [t('year.christmas', { defaultValue: 'Merry Christmas' }), t('year.newYear', { defaultValue: 'And A Happy New Year' })].map(text => {
    const words = text.split(' ');
    const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
    const longest = (lines: string[]) => Math.max(...lines.map(l => [...l].length));
    return halves.sort((a, b) => longest(a) - longest(b))[0] ?? [text];
  });
}

export function yearWords(slide: YearSlide, { t, locale, year, name, tier }: YearVoice): YearWords {
  const month = (m: number) => new Date(2026, m, 1).toLocaleDateString(locale, { month: 'long' });
  switch (slide.type) {
    case 'cover': return { big: year, title: t('year.coverTitle', { name, defaultValue: '{{name}}, this was your year' }), detail: t('year.coverDetail', { defaultValue: 'What you watched, made and played on Riftn' }) };
    case 'hours': return {
      big: slide.total,
      title: t('year.hoursTitle', { count: slide.total, defaultValue_one: 'hour watched', defaultValue_other: 'hours watched' }),
      detail: slide.moreThan
        ? t('year.moreThan', { share: slide.moreThan, defaultValue: 'More than {{share}}% of people on Riftn' })
        : t('year.hoursDetail', { month: month(topIndex(slide.months)), defaultValue: '{{month}} was your biggest month' }),
    };
    case 'clock': return { big: hourName(slide.peak, locale), title: t('year.clockTitle', { defaultValue: 'is when you show up' }), detail: t('year.clockDetail', { share: slide.share, defaultValue: '{{share}}% of your watching was after 8 PM' }) };
    case 'streak': return {
      big: slide.days,
      title: t('year.streakTitle', { count: slide.days, defaultValue_one: 'day in a row', defaultValue_other: 'days in a row' }),
      detail: slide.busiest ? t('year.streakDetail', { day: onDay(slide.busiest, locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }), defaultValue: 'Your busiest day was {{day}}' }) : undefined,
    };
    case 'people': return { title: t('year.peopleTitle', { defaultValue: 'The people you watched most' }) };
    case 'stayed': return { big: spent(slide.minutes, t), title: t('year.stayedTitle', { name: slide.host, defaultValue: "in {{name}}'s live" }), detail: [t('year.stayedDetail', { defaultValue: 'The live you stayed in longest' }), onDay(slide.at, locale, { day: 'numeric', month: 'short' })].join(' · ') };
    case 'hosted': {
      const longest = t('year.hostedDetail', { time: spent(slide.longest, t), defaultValue: 'Your longest live ran {{time}}' });
      return slide.crowd > 1
        ? { big: slide.crowd, title: t('year.hostedTitle', { defaultValue: 'people at your biggest live' }), detail: longest }
        : { big: spent(slide.longest, t), title: t('year.hostedLongest', { defaultValue: 'was your longest live' }), detail: slide.title };
    }
    case 'reach': return { big: slide.views || slide.likes, title: slide.views ? t('year.reachTitle', { defaultValue: 'views on your posts' }) : t('year.reachLikes', { defaultValue: 'likes on your posts' }) };
    case 'fan': return { big: slide.name, title: t('year.fanTitle', { defaultValue: 'is your biggest fan' }) };
    case 'likers': return { title: t('year.likersTitle', { defaultValue: 'They like your posts most' }) };
    case 'friends': return { title: t('year.friendsTitle', { defaultValue: 'Your best friends' }), detail: t('year.friendsDetail', { defaultValue: 'Who you chat with most' }) };
    case 'post': return slide.views > 0
      ? { big: slide.views, title: t('year.postViews', { defaultValue: 'views on your biggest post' }), detail: slide.text }
      : { title: t('year.postTitle', { defaultValue: 'Your biggest post' }), detail: slide.text };
    case 'builds': return slide.live
      ? { big: slide.live, title: t('year.buildsTitle', { count: slide.live, defaultValue_one: 'of your ideas went live', defaultValue_other: 'of your ideas went live' }), detail: t('year.buildsPosted', { count: slide.posted, posted: formatCount(slide.posted), defaultValue_one: 'You posted {{posted}} idea', defaultValue_other: 'You posted {{posted}} ideas' }) }
      : { big: slide.posted, title: t('year.buildsIdeas', { count: slide.posted, defaultValue_one: 'idea posted', defaultValue_other: 'ideas posted' }), detail: t('year.buildsNone', { defaultValue: 'Next year they could go live' }) };
    case 'badge': {
      const now = tier(slide.steps[slide.steps.length - 1].tier);
      return slide.steps.length > 1
        ? { big: now, title: t('year.badgeTitle', { defaultValue: 'is how far you climbed' }), detail: t('year.badgeDetail', { first: tier(slide.steps[0].tier), defaultValue: 'You started the year at {{first}}' }) }
        : { big: now, title: t('year.badgeHeld', { defaultValue: 'is the badge you wore' }) };
    }
    case 'games': return { big: slide.played, title: t('year.gamesTitle', { count: slide.played, defaultValue_one: 'arcade run finished', defaultValue_other: 'arcade runs finished' }) };
    case 'tips': return slide.people
      ? { big: slide.people, title: t('year.tipsTitle', { count: slide.people, defaultValue_one: 'person tipped', defaultValue_other: 'people tipped' }) }
      : { title: t('year.tipsEarned', { defaultValue: 'People tipped you' }) };
    case 'kind': return { big: kindName(slide.kind, t), title: t('year.kindTitle', { defaultValue: 'is what you are on Riftn' }), detail: kindReason(slide.kind, slide.value, t) };
    case 'card': return { title: t('year.shareCard', { defaultValue: 'Share my year' }) };
    case 'wishes': return { title: t('year.seeYou', { year: slide.next, name, defaultValue: 'See you in {{year}}, {{name}}' }) };
  }
}
