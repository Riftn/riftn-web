import { usePublicPageLocale } from '@/hooks/usePublicPageLocale';
import { localizedPageUrl } from '@/lib/seo/public-locales';

import React, { useLayoutEffect } from 'react';
import { useParams, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { MILESTONE_REDIRECTS, cleanBlogSlug, localizedGuideRedirect } from '@/lib/blog-redirects.js';

import { useQuery } from '@tanstack/react-query';
import { getPostBySlug, getNewPostBySlug, excludedTitles, formatDate } from '@/utils/blogUtils';
import { articleDates } from '@/lib/article-top';
import { SEOHead } from '@/components/SEOHead';
import { BlogSEOHelper } from '@/components/blog/BlogSEOHelper';
import { BlogPostHeader } from '@/components/blog/BlogPostHeader';
import { BlogPostBody } from '@/components/blog/BlogPostBody';
import { RelatedPosts } from '@/components/blog/RelatedPosts';
import { AppState } from '@/components/app/AppState';
import { LoadFailed } from '@/components/app/LoadFailed';
import { BreadcrumbNavigation } from '@/components/blog/BreadcrumbNavigation';
import { useBlogData } from '@/hooks/useBlogData';
import { useLanguage } from '@/contexts/LanguageContext';
import { getBlogShareImageUrl } from '@/lib/blogShareImage';
import { scrollDocumentTo } from '@/lib/document-scroll';

// Subtle loading placeholder while the article markdown streams in — the docs
// light background is textured, so translucent bg-muted bars (no flat paint).
const BodyShimmer = () => (
  <div className="space-y-8" aria-hidden="true">
    {[0, 1, 2].map(block => (
      <div key={block} className="space-y-3">
        <div className="h-4 w-11/12 rounded-full bg-muted/50 animate-pulse" />
        <div className="h-4 w-full rounded-full bg-muted/50 animate-pulse" />
        <div className="h-4 w-4/5 rounded-full bg-muted/50 animate-pulse" />
      </div>
    ))}
  </div>
);

const BlogPost = () => {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { allPosts } = useBlogData();
  const { t } = useLanguage();
  const translatedPage = usePublicPageLocale(`/guides/${slug || ''}`);

  let post = slug ? getNewPostBySlug(slug) || getPostBySlug(slug) : null;

  if (post && excludedTitles.includes(post.title)) {
    post = null;
  }

  if (post && translatedPage.data) {
    post = { ...post, title: translatedPage.data.h1, seoTitle: translatedPage.data.title, seoDescription: translatedPage.data.description, bannerImageAlt: translatedPage.data.h1 };
  }

  useLayoutEffect(() => {
    scrollDocumentTo(0);
  }, [slug]);


  // Article bodies are no longer bundled — post metadata renders instantly
  // from src/data/blog-metadata.generated.ts while the RAW MARKDOWN (`md`
  // field — BlogContent parses markdown + [TEAM_SECTION_*] markers, never
  // feed it the SEO `html` field) is fetched from the same per-slug JSON the
  // SEO pipelines consume.
  const {
    data: fetchedBody,
    isError: englishBodyFailed,
    refetch: refetchEnglishBody,
  } = useQuery({
    queryKey: ['blog-body', slug],
    enabled: !!post && !translatedPage.localized,
    staleTime: Infinity,
    queryFn: async () => {
      const res = await fetch(`/blog-content/${encodeURIComponent(post!.slug)}.json`);
      if (!res.ok) throw new Error(`blog body fetch failed: ${res.status}`);
      const json = await res.json();
      if (typeof json?.md !== 'string') throw new Error('blog body payload missing md');
      return json.md as string;
    },
  });

  const bodyFailed = translatedPage.localized ? translatedPage.isError : englishBodyFailed;
  const refetchBody = translatedPage.localized ? translatedPage.refetch : refetchEnglishBody;

  if (!post) {
    return (
      <AppState
        size="page"
        icon="books"
        title={t('blog.postNotFound')}
        primaryAction={{ label: t('blog.backToBlog'), onClick: () => navigate('/docs/blog') }}
      />
    );
  }

  const bannerImage = post.bannerImage;
  const content = translatedPage.localized ? translatedPage.data?.md : fetchedBody;

  // Canonical URL for a blog post is now `/guides/<slug>`. The legacy
  // `/docs/blog/<slug>` route still resolves the same content for
  // backward-compat, but share links + og:url + canonical all point at
  // the new top-level URL so SEO consolidates there.
  const shareUrl = localizedPageUrl(`/guides/${post.slug}`, translatedPage.language);
  const fullImageUrl = bannerImage ? (bannerImage.startsWith('http') ? bannerImage : `${window.location.origin}${bannerImage}`) : null;
  const shareImage = getBlogShareImageUrl({
    slug: post.slug,
    title: post.title,
    author: post.author.name,
    date: formatDate(post.publishedAt),
    banner: fullImageUrl,
  });

  const { displayDate, revisedDate } = articleDates(post, translatedPage.language);

  return (
    <>
      {/* SEOHead writes the head imperatively, so the post's real seoTitle/
          seoDescription overwrite DocsSEO's slug-derived fallback once the post
          loads. The old <SEO> here rode react-helmet-async, which renders
          nothing in this app — every post kept the generic docs title. */}
      <SEOHead
        title={post.seoTitle || post.title}
        description={post.seoDescription || post.excerpt}
        image={shareImage}
        url={shareUrl}
        type="article"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: post.seoTitle || post.title,
          description: post.seoDescription || post.excerpt,
          image: shareImage,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt || post.publishedAt,
          author: {
            '@type': 'Person',
            name: post.author.name,
            url: 'https://riftn.com/docs/team',
            ...(post.author.name === 'Mal Jan'
              ? { jobTitle: 'Co-Founder', sameAs: ['https://riftn.com/maldoteth', 'https://x.com/maldoteth'] }
              : {}),
          },
          publisher: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' },
          mainEntityOfPage: { '@type': 'WebPage', '@id': shareUrl },
        }}
      />
      <BlogSEOHelper />
      <div className="max-w-4xl mx-auto">
        <BreadcrumbNavigation currentPost={post} />
        {/* data-docs-reading-panel: on the canvas themes this whole article
            becomes ONE liquid-glass reading sheet (see docs-glass.css) — the raw
            prose body has no card wrapper, so this keeps it legible over the
            animated background while staying a single backdrop-filter layer. */}
        <article data-docs-reading-panel>
          <BlogPostHeader 
            post={post} 
            displayDate={displayDate} 
            revisedDate={revisedDate}
            shareUrl={shareUrl} 
          />
          <BlogPostBody
            bannerImage={bannerImage}
            bannerImageAlt={post.bannerImageAlt}
            content={content}
            fallback={bodyFailed ? <LoadFailed onRetry={refetchBody} size="section" /> : <BodyShimmer />}
          />
          {post.slug === 'is-riftn-the-same-as-dehub' && (
            <Link className="underline" to="/app/governance/1">{t('docsSearchIndex.governanceTitle')}</Link>
          )}
          <RelatedPosts currentPost={post} allPosts={allPosts} />
        </article>
      </div>
    </>
  );
};

// Old long milestone slugs and superseded posts land on the address the post
// lives at now, the same 301 the edge worker answers crawlers with.
const BlogPostRoute = () => {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const localizedGuide = slug ? localizedGuideRedirect(slug, location.search) : null;
  useLayoutEffect(() => {
    if (localizedGuide) window.location.replace(localizedGuide + location.hash);
  }, [localizedGuide, location.hash]);
  if (localizedGuide) return null;
  if (slug) {
    const target = (MILESTONE_REDIRECTS as Record<string, string>)[slug] || cleanBlogSlug(slug);
    if (target && target !== slug) {
      return <Navigate to={`/guides/${target}${location.search}${location.hash}`} replace />;
    }
    // A guide address that doesn't exist (an old or made-up link) opens the
    // guides list instead of a dead end.
    if (!getNewPostBySlug(slug) && !getPostBySlug(slug)) {
      return <Navigate to={`/docs/blog${location.search}`} replace />;
    }
  }
  return <BlogPost />;
};

export default BlogPostRoute;
