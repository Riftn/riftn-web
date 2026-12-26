import fs from 'fs';
import path from 'path';
import type { BlogPost } from '../types/blog';
import { articleDates } from '../lib/article-top';

/**
 * The few guides whose byline names a later rewrite, and when. The date in the
 * document itself moves with every batch edit, which the byline doesn't count.
 */
export function rewrittenGuides(root: string): Record<string, string> {
  const source = fs.readFileSync(path.join(root, 'src/data/blog-metadata.generated.ts'), 'utf8');
  const posts = [...source.matchAll(/: BlogPost\[\] = (\[[\s\S]*?\n\]);/g)].flatMap(list => JSON.parse(list[1]) as BlogPost[]);
  // The second list wins, as on the page (getNewPostBySlug).
  return Object.fromEntries([...new Map(posts.map(post => [post.slug, post])).values()]
    .filter(post => articleDates(post).revisedDate).map(post => [post.slug, post.updatedAt!]));
}
