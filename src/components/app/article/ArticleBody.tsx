import '@/styles/article.css';
import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import type { Components } from 'react-markdown';
import { articleBlocks } from '@/lib/article-blocks';
import { articleHeadings, articleImageSize, articleLinkBlocks, articleSlug } from '@/lib/article';
import { FeedLinkPreviews } from '@/components/app/cards/FeedLinkPreviews';
import { parseDehubLink } from '@/lib/dehub-links';

// Lazy: the feed never renders an article body, so the parser stays out of
// the startup bundle.
const ReactMarkdown = lazy(() => import('react-markdown'));

type HastNode = { type: string; tagName?: string; value?: string; properties?: { href?: unknown; src?: unknown; alt?: unknown; title?: unknown }; children?: HastNode[] };

/** The picture a paragraph holds when the paragraph is only that picture. */
function solePicture(node: HastNode | undefined): { src: string; caption: string } | null {
  const kids = (node?.children ?? []).filter(k => !(k.type === 'text' && !k.value?.trim()));
  const only = kids.length === 1 ? kids[0] : null;
  if (only?.tagName !== 'img' || typeof only.properties?.src !== 'string') return null;
  const caption = String(only.properties?.title || only.properties?.alt || '').trim();
  return { src: only.properties.src, caption };
}

/**
 * A picture set for reading. Its address carries its size when the writer's
 * app knew it, so the page holds the space before it loads and 40 pictures
 * never shove the text about while scrolling. Off-screen ones wait to load.
 */
function ArticlePicture({ src, alt }: { src?: string; alt?: string }) {
  const size = articleImageSize(src);
  return (
    <img
      src={src}
      alt={alt || ''}
      loading="lazy"
      decoding="async"
      width={size?.w}
      height={size?.h}
      style={size ? { aspectRatio: `${size.w} / ${size.h}` } : undefined}
    />
  );
}

/** The outside address a paragraph holds when the paragraph is only that link. */
function soleOutsideLink(node: HastNode | undefined): string | null {
  const kids = (node?.children ?? []).filter(k => !(k.type === 'text' && !k.value?.trim()));
  const only = kids.length === 1 ? kids[0] : null;
  const href = only?.tagName === 'a' ? only.properties?.href : null;
  return typeof href === 'string' && /^https?:\/\//.test(href) && !parseDehubLink(href) ? href : null;
}

interface ArticleBodyProps {
  body: string;
  className?: string;
}

/**
 * An article's markdown, set for reading. Colours, type and the accent come
 * from the `[data-article]` tokens in styles/article.css, so every theme
 * (paper included) reads without its own overrides. Headings carry the same
 * ids the contents list links to.
 */
export function ArticleBody({ body, className }: ArticleBodyProps) {
  const source = useMemo(() => articleLinkBlocks(body), [body]);
  const components = useMemo<Components>(() => {
    // Same ids as the contents list: ids come from heading text and order,
    // which the link pass never changes, only the line numbers.
    const byLine = new Map(articleHeadings(source).map(h => [h.line, h.id]));
    const tables = new Map(articleBlocks(source).filter(block => block.kind === 'table').map(block => [block.start, block]));
    const heading = (Tag: 'h2' | 'h3' | 'h4') => ({ node, children }: { node?: { position?: { start: { line: number } } }; children?: ReactNode }) => {
      const line = node?.position?.start.line;
      const id = (line && byLine.get(line)) || articleSlug(String(children ?? ''));
      return <Tag id={id} className="article-heading">{children}</Tag>;
    };
    return {
      // One h1 per page belongs to the title, so the body's levels step down one.
      h1: heading('h2'),
      h2: heading('h3'),
      h3: heading('h4'),
      a: ({ href, children }) => (
        <a href={href} target={href?.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer nofollow">{children}</a>
      ),
      // A link on its own line gets the same preview card a post shows.
      p: ({ node, children }) => {
        const table = tables.get(node?.position?.start.line ?? 0);
        if (table?.kind === 'table' && table.end === node?.position?.end.line) {
          return (
            <div className="max-w-full overflow-x-auto rounded-lg border border-[var(--art-line)]" tabIndex={0}>
              <table className="w-full border-collapse text-[0.94em] leading-normal">
                <thead className="bg-[var(--art-wash)] text-[var(--art-ink)]">
                  <tr>{table.rows[0].map((cell, i) => (
                    <th key={i} scope="col" className="min-w-32 break-words px-4 py-3 [overflow-wrap:anywhere]"
                      style={{ textAlign: table.align[i] }}>{cell}</th>
                  ))}</tr>
                </thead>
                <tbody>{table.rows.slice(1).map((row, r) => (
                  <tr key={r} className="border-t border-[var(--art-line)]">
                    {row.map((cell, i) => (
                      <td key={i} className="min-w-32 px-4 py-3 align-top [overflow-wrap:anywhere]"
                        style={{ textAlign: table.align[i] }}>{cell}</td>
                    ))}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          );
        }
        const picture = solePicture(node as HastNode | undefined);
        if (picture) {
          return (
            <figure className="article-figure">
              <ArticlePicture src={picture.src} alt={picture.caption} />
              {picture.caption && <figcaption>{picture.caption}</figcaption>}
            </figure>
          );
        }
        const href = soleOutsideLink(node as HastNode | undefined);
        if (!href) return <p>{children}</p>;
        return (
          <div className="article-link-block">
            <p>{children}</p>
            <div className="article-link-card"><FeedLinkPreviews text={href} /></div>
          </div>
        );
      },
      img: ({ src, alt }) => <ArticlePicture src={typeof src === 'string' ? src : undefined} alt={alt} />,
    };
  }, [source]);

  return (
    <div className={['article-body', className].filter(Boolean).join(' ')}>
      <Suspense fallback={<p className="whitespace-pre-wrap">{body}</p>}>
        <ReactMarkdown components={components}>{source}</ReactMarkdown>
      </Suspense>
    </div>
  );
}
