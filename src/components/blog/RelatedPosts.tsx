import { useTranslation as _useCopy } from 'react-i18next';
import React from 'react';
import { guideCompanions, guidesInTopic } from './guide-companions';
import { Link } from 'react-router-dom';
import { BlogPost } from '@/types/blog';
import { BlogBanner } from '@/components/blog/BlogBanner';
import { formatDate } from '@/utils/blogUtils';
import { usePublicPageLocale } from '@/hooks/usePublicPageLocale';
import { localizedPageUrl } from '@/lib/seo/public-locales';

interface RelatedPostsProps {
  currentPost: BlogPost;
  allPosts: BlogPost[];
}

const RelatedPostCard: React.FC<{ post: BlogPost }> = ({ post }) => {
  const translatedPage = usePublicPageLocale(`/guides/${post.slug}`);
  const url = new URL(localizedPageUrl(`/guides/${post.slug}`, translatedPage.language));
  return (
    <Link
      to={url.pathname + url.search}
      className="group block min-w-0"
    >
      <BlogBanner
        src={post.bannerImage}
        width={480}
        widths={[360, 480, 736]}
        sizes="(min-width: 768px) 300px, 100vw"
        alt={translatedPage.data?.h1 || post.bannerImageAlt}
        imgClassName="group-hover:scale-105 transition-transform duration-200"
      />
      <div className="pt-3">
        <h4 className="font-semibold text-royal-blue group-hover:text-middle-blue transition-colors line-clamp-2 mb-2">
          {translatedPage.data?.h1 || post.title}
        </h4>
        <p className="text-sm text-royal-blue/70 mb-2 line-clamp-2">
          {translatedPage.data?.description || post.excerpt}
        </p>
        <div className="text-xs text-royal-blue/50">
          {formatDate(post.publishedAt, translatedPage.language)}
        </div>
      </div>
    </Link>
  );
};

export const RelatedPosts: React.FC<RelatedPostsProps> = ({ currentPost, allPosts }) => {
  const { t: _copy, i18n } = _useCopy();
  const topicPosts = React.useMemo(
    () => guidesInTopic(currentPost.slug, new Map(allPosts.map(post => [post.slug, post] as const))),
    [allPosts, currentPost.slug],
  );
  const relatedPosts = React.useMemo(() => {
    const posts = allPosts.filter(post => post.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.slug.localeCompare(b.slug));
    const at = posts.findIndex(post => post.slug === currentPost.slug);
    const neighbours = at < 0 ? [] : [posts[at - 1], posts[at + 1]];
    const tags = new Set(currentPost.tags);
    const tagged = posts.filter(post => post.tags.some(tag => tags.has(tag)));
    const published = new Map(posts.map(post => [post.slug, post] as const));
    const curated = guideCompanions(currentPost.slug, published);
    return [...new Set([...curated, ...neighbours, ...tagged, ...posts])]
      .filter((post): post is BlogPost => !!post && post.slug !== currentPost.slug)
      .slice(0, 3);
  }, [allPosts, currentPost]);

  if (relatedPosts.length === 0) return null;

  return (
    <section className="mt-12 pt-8 border-t border-sky-blue/20">
      <h3 className="text-2xl font-bold text-royal-blue mb-6 font-exo">{_copy("copy.bddb629fc59a", { defaultValue: "Related posts" })}</h3>
      <div className="grid gap-6 md:grid-cols-3">
        {relatedPosts.map((post) => <RelatedPostCard key={post.id} post={post} />)}
      </div>
      {topicPosts.length > 0 && (
        <nav className="mt-10" aria-label={_copy("copy.82f406b4beb2", { defaultValue: "More on this topic" })}>
          <h3 className="text-2xl font-bold text-royal-blue mb-4 font-exo">{_copy("copy.82f406b4beb2", { defaultValue: "More on this topic" })}</h3>
          <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            {topicPosts.map((post) => {
              const url = new URL(localizedPageUrl(`/guides/${post.slug}`, i18n.language || 'en'));
              return (
                <li key={post.id}>
                  <Link to={url.pathname + url.search} className="text-royal-blue underline underline-offset-4 decoration-royal-blue/30 hover:decoration-royal-blue">
                    {post.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </section>
  );
};
