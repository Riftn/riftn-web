import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { startFirstArticle } from '@/boot/first-article';
import { DocsContentSkeleton } from '@/components/DocsLoadingSkeleton';
import { blogPostsMetadata, newPostsMetadata } from '@/data/blog-metadata.generated';
import { frontGuide, rewrittenGuides } from '@/build/rewritten-guides';
import { useBlogData } from '@/hooks/useBlogData';
import { en } from '@/i18n/en';
import english from '@/i18n/locales/en.json';
import { articleDates } from '@/lib/article-top';
import { getLatestPost, getNewPostBySlug, getPostBySlug } from '@/utils/blogUtils';
import { drawnArticle, firstPictureDecoding } from '@/lib/first-picture';

const PATH = '/guides/how-to-stream';
const COVER = 'https://pictures.test/480.jpg 480w, https://pictures.test/736.jpg 736w';
const root = document.documentElement;

/** The document the edge sends for a guide, as far as its top is concerned. */
function open(facts: Record<string, unknown> = {}, { path = PATH, theme = 'system', rewritten = {} as Record<string, string> } = {}) {
  window.history.replaceState(null, '', path);
  root.dataset.bootDocs = 'article';
  root.dataset.theme = theme;
  const graph = [
    { '@type': 'BlogPosting', headline: 'How to stream', datePublished: '2026-12-01T10:00:00.000Z', dateModified: '2026-12-16T02:49:04.000Z', author: { name: 'Mal Jan' }, keywords: 'Live, How to', timeRequired: 'PT7M', ...facts },
    { '@type': 'BreadcrumbList', itemListElement: [{ name: 'Riftn' }, { name: 'Blog' }, { name: 'How to stream & get paid' }] },
  ];
  document.head.innerHTML = `<link rel="preload" as="image" imagesrcset="${COVER}" imagesizes="100vw"><script id="seo-jsonld" type="application/ld+json">${JSON.stringify({ '@graph': graph })}</script>`;
  document.body.innerHTML = '<div id="root"><div class="bskel-docs"><div class="docs-loading-content"><span class="docs-loading-title"></span></div></div></div>';
  startFirstArticle(rewritten);
  return document.querySelector('.bart');
}
const words = (part: string) => [...document.querySelectorAll('.bart-' + part)].map(el => el.textContent);

beforeEach(() => { vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB'); });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  delete (window as unknown as { __firstArticle__?: unknown }).__firstArticle__;
  delete root.dataset.bootDocs;
  delete root.dataset.theme;
  delete root.dataset.systemTone;
  window.history.replaceState(null, '', '/');
});

describe('a guide before the app is there', () => {
  it('shows its whole title, byline, tags and cover in place of the grey bars', () => {
    expect(open()).toBeTruthy();
    expect(document.querySelector('.docs-loading-title')).toBeNull();
    expect(words('crumb')).toEqual(['HomeBlog']);
    expect(words('title')).toEqual(['How to stream & get paid']);
    expect(words('by')).toEqual(['Mal Jan · December 1, 2026 · 7 min read']);
    expect(words('tag')).toEqual(['Live', 'How to']);
    expect(document.querySelector<HTMLImageElement>('.bart-cover img')?.srcset).toBe(COVER);
  });

  it('names a rewrite on a later day', () => {
    open({}, { rewritten: { 'how-to-stream': '2026-12-05T10:00:00.000Z' } });
    expect(words('by')).toEqual(['Mal Jan · December 1, 2026 · Updated December 5, 2026 · 7 min read']);
  });

  it('shows a cover of another shape whole, over a blurred copy', () => {
    open();
    const cover = document.querySelector<HTMLImageElement>('.bart-cover img')!;
    Object.defineProperties(cover, { naturalWidth: { value: 900 }, naturalHeight: { value: 900 } });
    cover.dispatchEvent(new Event('load'));
    expect(cover.style.objectFit).toBe('contain');
    expect(document.querySelectorAll('.bart-cover img')).toHaveLength(2);
  });

  it.each([
    ['another saved language', () => localStorage.setItem('user-preferred-language', 'tr'), {}, {}],
    ['a link in another language', () => {}, {}, { path: PATH + '?hl=de' }],
    ['a phone in another language', () => vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE'), {}, {}],
    ['War', () => {}, {}, { theme: 'war' }],
    ['a light Immersive', () => { root.dataset.systemTone = 'light'; }, {}, { theme: 'immersive' }],
    ['a page without its facts', () => {}, { timeRequired: undefined }, {}],
  ])('keeps the grey bars for %s', (_, before, facts, options) => {
    before();
    expect(open(facts, options)).toBeNull();
    expect(document.querySelector('.docs-loading-title')).toBeTruthy();
  });

  it('stays up while the page loads, and only there', () => {
    const top = open();
    expect(drawnArticle()).toBe(top);
    expect(firstPictureDecoding()).toBe('sync');
    const { container, rerender } = render(<DocsContentSkeleton key="guide" article />);
    expect(container.querySelector('.bart')).toBe(top);
    act(() => window.history.replaceState(null, '', '/guides/another'));
    rerender(<DocsContentSkeleton key="another" article />);
    expect(container.querySelector('.bart')).toBeNull();
    expect(container.querySelector('.docs-loading-cover')).toBeTruthy();
  });
});

describe('the blog before the app is there', () => {
  const front = frontGuide(process.cwd())!;
  function openBlog(address = '/docs/blog', { wide = false } = {}) {
    vi.stubGlobal('matchMedia', () => ({ matches: wide }));
    window.history.replaceState(null, '', address);
    root.dataset.bootDocs = 'page';
    root.dataset.theme = 'system';
    document.body.innerHTML = '<div id="root"><div class="bskel-docs"><div class="docs-loading-content"><span class="docs-loading-title"></span></div></div></div>';
    startFirstArticle({}, front);
    return document.querySelector('.bart');
  }
  afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); });

  it('opens on its heading and first card, and the app keeps them until its page is there', () => {
    const top = openBlog();
    expect(words('title')).toEqual([`Riftn ${en.blog.communityBlog}`, front.title]);
    expect(words('head')).toEqual([english.copy['07041d8592a7']]);
    expect(words('by')).toEqual([`${front.date} · ${front.minutes} min read`]);
    expect(words('text')).toEqual([front.text]);
    expect(document.querySelector<HTMLImageElement>('.bart-cover img')?.srcset).toContain(front.cover.split('/').pop());
    expect(render(<DocsContentSkeleton />).container.querySelector('.bart')).toBe(top);
  });

  it('draws the docs\' first page too: its list and the newest article', () => {
    openBlog('/docs/');
    expect(words('title')).toEqual([en.home.ourDocs, getLatestPost()!.title]);
    expect(words('head')).toEqual([en.home.latestFromBlog]);
    expect(words('row')).toEqual([en.common.getStarted, en.common.startBuilding, english.tokenLaunch.title, english.copy['2b9910127168'], en.common.downloadApp, en.common.visitOurBlog]);
    expect(document.querySelector<HTMLImageElement>('.bart-cover img')?.srcset).toContain(getLatestPost()!.bannerImage!.split('/').pop());
    expect(openBlog('/docs', { wide: true })).toBeNull();
  });

  it('is the card the page puts first', () => {
    const { result } = renderHook(useBlogData, { wrapper: ({ children }) => <QueryClientProvider client={new QueryClient()}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider> });
    const [first] = result.current.featuredPosts;
    expect(front).toMatchObject({ title: first.title, minutes: first.readingTime, text: first.excerpt, cover: first.bannerImage });
  });

  it.each([
    ['a tag', () => openBlog('/docs/blog?tag=riftn')],
    ['another docs page', () => openBlog('/docs/overview')],
    ['a computer', () => openBlog('/docs/blog', { wide: true })],
    ['somebody coming back further down', () => { sessionStorage.setItem('blogScrollPosition', '900'); return openBlog(); }],
  ])('keeps the grey bars for %s', (_, opened) => {
    expect(opened()).toBeNull();
  });
});

it('gets every guide\'s tags back from the one line the document has them in', () => {
  for (const { tags } of blogPostsMetadata) expect(tags.join(', ').split(', ')).toEqual(tags);
});

it('knows every guide whose byline names a rewrite', () => {
  const rewritten = rewrittenGuides(process.cwd());
  expect(Object.keys(rewritten).length).toBeGreaterThan(0);
  for (const { slug } of [...blogPostsMetadata, ...newPostsMetadata]) {
    const post = getNewPostBySlug(slug) || getPostBySlug(slug)!;
    expect(articleDates({ ...post, updatedAt: rewritten[slug] })).toEqual(articleDates(post));
  }
});
