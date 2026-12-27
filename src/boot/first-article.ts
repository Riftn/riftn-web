import { articleDates, CARD_COVER, DOCS_HOME, fillsFrame, PRISM_BANNER, type FrontGuide } from '@/lib/article-top';
import { mediaImageSrcSet } from '@/lib/media-url';

/** What the edge says about a guide for search engines (#seo-jsonld, `BlogPosting`). */
interface ArticleFacts {
  '@type': string;
  datePublished?: string;
  author?: { name?: string };
  keywords?: string;
  timeRequired?: string;
  itemListElement?: { name: string }[];
}

type ArticleWindow = Window & { __firstArticle__?: { path: string; top: Element } };

const el = (part: string, ...inside: (Element | string)[]) => {
  const box = document.createElement('div');
  box.className = 'bart-' + part;
  // Light and Minimal square everything off, except in the docs.
  box.setAttribute('data-keep-round', '');
  box.append(...inside);
  return box;
};

const HOME = '<svg viewBox="0 0 32 32"><path d="M4.9 13.4L16 4.9L27.1 13.4V24Q27.1 27.1 24 27.1H20V18.8H12V27.1H8Q4.9 27.1 4.9 24Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>';
const NEXT = '<svg class="bart-next" viewBox="0 0 32 32"><path d="M12.1358 7.8328L20.3029 16.0000L11.1515 25.1515L11.8642 25.8642Q12.8485 26.8485 13.8328 25.8642L23.6971 16.0000L12.8485 5.1515L12.1358 5.8642Q11.1515 6.8485 12.1358 7.8328Z" fill="currentColor"/></svg>';

/** A cover, in the frame BlogBanner gives it. */
function cover(files: string, sizes: string): Element {
  const frame = el('cover');
  const picture = () => {
    const img = new Image();
    img.alt = '';
    img.sizes = sizes;
    img.srcset = files;
    return img;
  };
  const img = picture();
  img.setAttribute('fetchpriority', 'high');
  if (files.includes(PRISM_BANNER)) img.style.objectPosition = '36%';
  else img.onload = () => {
    if (fillsFrame(img.naturalWidth, img.naturalHeight)) return;
    img.style.objectFit = 'contain';
    const back = picture();
    back.className = 'bart-back';
    frame.prepend(back);
  };
  frame.append(img);
  return frame;
}

function show(top: Element, page: Element, bones: Element): void {
  // Without it the docs put a panel of their own around the article (docs-glass.css).
  page.setAttribute('data-docs-reading-panel', '');
  bones.replaceWith(top);
  (window as ArticleWindow).__firstArticle__ = { path: location.pathname, top };
}

/** The blog's heading and first card (Blog, BlogCard), on a phone or tablet: a computer has two cards beside each other. */
function drawBlog(bones: Element, { title, date, minutes, text, cover: art }: FrontGuide): void {
  // A tag shows other cards, and somebody coming back opens where they were.
  if (!/^\/docs\/blog\/?$/.test(location.pathname) || /[?&]tag=/.test(location.search) || sessionStorage.getItem('blogScrollPosition') || matchMedia('(min-width: 1024px)').matches) return;
  const top = document.createElement('div');
  top.className = 'docs-loading-content bart bart-front';
  const page = el('page',
    el('title', 'Riftn Community blog'),
    el('head', 'Featured posts'),
    el('card', cover(mediaImageSrcSet(art, CARD_COVER.widths) ?? art, CARD_COVER.sizes), el('by', `${date} · ${minutes} min read`), el('title', title), el('text', text)),
  );
  top.append(page);
  show(top, page, bones);
}

/** The docs' first page (DocsHome). */
function drawDocs(bones: Element, { title, cover: art }: NonNullable<FrontGuide['newest']>): void {
  if (!/^\/docs\/?$/.test(location.pathname) || matchMedia('(min-width: 1024px)').matches) return;
  const top = document.createElement('div');
  top.className = 'docs-loading-content bart bart-front bart-docs';
  const page = el('page',
    el('title', 'Our docs'),
    ...DOCS_HOME.links.map(words => el('row', words)),
    el('head', 'Latest from the blog'),
    cover(mediaImageSrcSet(art, DOCS_HOME.widths) ?? art, DOCS_HOME.sizes),
    el('title', title),
    el('row', 'Visit our blog'),
  );
  top.append(page);
  show(top, page, bones);
}

/**
 * A guide's title, byline, tags and cover in place of its grey bars. Everything
 * is in the document already, so a reader from a search has the article's top
 * seconds before the app is there. The app keeps this copy up until the page
 * itself is ready (DocsContentSkeleton).
 *
 * English only: in other languages the page may open translated.
 *
 * `rewritten`: when a guide was rewritten, for those whose byline says so.
 * `front`: the blog itself opens on this one.
 */
export function startFirstArticle(rewritten: Record<string, string> = {}, front?: FrontGuide): void {
  const look = document.documentElement.dataset;
  const bones = document.querySelector('.bskel-docs .docs-loading-content');
  if (!look.bootDocs || !bones) return;
  // War sets its titles in its own type; the docs of a light Immersive are dark.
  if (look.theme === 'war' || (look.theme === 'immersive' && look.systemTone === 'light')) return;
  const language = new URLSearchParams(location.search).get('hl') || localStorage.getItem('user-preferred-language') || navigator.language;
  if (!/^en\b/i.test(language)) return;
  if (look.bootDocs !== 'article') {
    if (front) drawBlog(bones, front);
    if (front?.newest) drawDocs(bones, front.newest);
    return;
  }

  const preload = document.querySelector<HTMLLinkElement>('link[rel="preload"][as="image"][imagesrcset]');
  const facts: ArticleFacts[] = JSON.parse(document.getElementById('seo-jsonld')?.textContent || '{}')['@graph'] || [];
  const post = facts.find(fact => fact['@type'] === 'BlogPosting');
  // The headline is cut at 110 characters there; the breadcrumb ends in the whole title.
  const title = facts.find(fact => fact['@type'] === 'BreadcrumbList')?.itemListElement?.at(-1)?.name;
  const minutes = post?.timeRequired?.match(/^PT(\d+)M$/)?.[1];
  if (!preload || !title || !post?.datePublished || !post.author?.name || !minutes) return;

  const slug = location.pathname.replace(/\/$/, '').split('/').pop()!;
  const { displayDate, revisedDate } = articleDates({ slug, publishedAt: post.datePublished, updatedAt: rewritten[slug] }, 'en');
  const crumb = el('crumb');
  crumb.innerHTML = HOME + 'Home' + NEXT + 'Blog';
  const top = document.createElement('div');
  top.className = 'docs-loading-content bart';
  const page = el('page',
    el('title', title),
    el('by', [post.author.name, displayDate, ...(revisedDate ? ['Updated ' + revisedDate] : []), minutes + ' min read'].join(' · ')),
    el('tags', ...(post.keywords ? post.keywords.split(', ').map(tag => el('tag', tag)) : [])),
    el('share', 'Share:', ...[0, 1, 2, 3, 4].map(() => el('button'))),
    cover(preload.getAttribute('imagesrcset')!, preload.getAttribute('imagesizes') || '100vw'),
  );
  top.append(crumb, page);
  show(top, page, bones);
}
