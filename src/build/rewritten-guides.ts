import fs from 'fs';
import path from 'path';
import type { BlogPost } from '../types/blog';
import { articleDates, FRONT_GUIDE, type FrontGuide } from '../lib/article-top';

const source = (root: string) => fs.readFileSync(path.join(root, 'src/data/blog-metadata.generated.ts'), 'utf8');

/** Every guide, without its text. The second list wins, as on the page (getNewPostBySlug). */
function guides(root: string): BlogPost[] {
  const posts = [...source(root).matchAll(/: BlogPost\[\] = (\[[\s\S]*?\n\]);/g)].flatMap(list => JSON.parse(list[1]) as BlogPost[]);
  return [...new Map(posts.map(post => [post.slug, post])).values()];
}

/** What the blog's first card says, and the newest article on the docs' first page. */
export function frontGuide(root: string): FrontGuide | undefined {
  const post = guides(root).find(({ slug }) => slug === FRONT_GUIDE);
  const newest = JSON.parse(source(root).match(/latestPostMetadata: BlogPost \| undefined = (\{[\s\S]*?\n\});/)?.[1] ?? 'null') as BlogPost | null;
  return post && {
    title: post.title, date: articleDates(post, 'en').displayDate, minutes: post.readingTime, text: post.excerpt, cover: post.bannerImage,
    newest: newest ? { title: newest.title, cover: newest.bannerImage } : undefined,
  };
}

/**
 * The few guides whose byline names a later rewrite, and when. The date in the
 * document itself moves with every batch edit, which the byline doesn't count.
 */
export function rewrittenGuides(root: string): Record<string, string> {
  return Object.fromEntries(guides(root).filter(post => articleDates(post).revisedDate).map(post => [post.slug, post.updatedAt!]));
}
