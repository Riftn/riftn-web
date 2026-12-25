import { lines, news, type Moment } from './lines';
import { reactions, type Mood } from './reactions';

type News = (typeof news)[number];
/** The long lists start with the lines that come with the page, in the same order, so a number means the same line in both. */
let every: Partial<Record<string, string[]>>[] = [], stories: News[] = news;
let coming: Promise<void> | undefined;

const read = async (file: string) => { const answer = await fetch('/hq/' + file + '.json'); if (!answer.ok) throw new Error('missing'); return answer.json(); };

/** Fetches the thousands of other ways to say things. Until they are here the ones that come with the page do. */
export function fetchMore() {
  return coming ??= Promise.all([
    read('reactions').then(all => { if (Array.isArray(all)) every = all; }),
    read('scenes/news').then(all => { if (Array.isArray(all) && all.length >= news.length) stories = all; }),
  ]).then(() => undefined).catch(() => { coming = undefined; });
}

const longest = (own: string[], more?: string[]) => (more && more.length > own.length ? more : own);
/** All the ways one of them takes something. */
export const waysOf = (who: number, mood: Mood) => longest(reactions[who][mood], every[who]?.[mood]);
/** All the lines one of them has for a moment. The first few are recordings that come with the page. */
export const linesOf = (who: number, moment: Moment) => longest(lines[who][moment], every[who]?.[moment]);
export const allNews = () => stories;
