import { useTranslation as _useCopy } from 'react-i18next';
import React from 'react';
import { Link } from 'react-router-dom';

import { BlogPost } from '@/types/blog';
import { CARD_COVER } from '@/lib/article-top';
import { formatDate } from '@/utils/blogUtils';
import { getDocumentScrollTop } from '@/lib/document-scroll';
import { BlogBanner } from '@/components/blog/BlogBanner';
import { usePublicPageLocale } from '@/hooks/usePublicPageLocale';
import { localizedPageUrl } from '@/lib/seo/public-locales';

interface BlogCardProps {
  post: BlogPost;
  featured?: boolean;
  /** On the first screen: its cover doesn't wait. */
  first?: boolean;
}

const generateExcerpt = (content: string, fallback: string) => {
    if (!content) return fallback;
    const lines = content.split('\n');
    for (const line of lines) {
        const trimmedLine = line.trim();
        if (
            trimmedLine === '' ||
            trimmedLine.startsWith('#') ||
            trimmedLine.toLowerCase().startsWith('<h') || // Skip HTML headings
            trimmedLine.startsWith('- ') ||
            trimmedLine.startsWith('• ') ||
            /^\d+\./.test(trimmedLine) ||
            trimmedLine.startsWith('![')
        ) {
            continue;
        }
        
        // Strip HTML tags and markdown
        const plainText = trimmedLine
            .replace(/<[^>]+>/g, '') 
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
            .trim();

        if (plainText === '') {
            continue; // Skip if line becomes empty after stripping tags
        }
            
        const maxLength = 150;
        if (plainText.length > maxLength) {
            const truncated = plainText.substring(0, maxLength);
            const lastSpace = truncated.lastIndexOf(' ');
            if (lastSpace > 0) {
                return truncated.substring(0, lastSpace) + '...';
            }
            return truncated + '...';
        }
        return plainText;
    }
    return fallback;
};

const BlogCard: React.FC<BlogCardProps> = ({ post, featured = false, first = false }) => {
  const { t: _copy } = _useCopy();
  const translatedPage = usePublicPageLocale(`/guides/${post.slug}`);
  const title = translatedPage.data?.h1 || post.title;
  const excerpt = translatedPage.data?.description || generateExcerpt(post.content, post.excerpt);
  const url = new URL(localizedPageUrl(`/guides/${post.slug}`, translatedPage.language));
  const href = url.pathname + url.search;

  const displayDate =
    post.title === 'Dream Big: The $1M Home Crypto Raffle by DeHub'
      ? formatDate('2022-07-11T12:00:00Z', translatedPage.language)
      : formatDate(post.publishedAt, translatedPage.language);

  
  const isCoinbasePost = post.slug === 'dhb-tradable-on-coinbase-soon';
  const coinbaseBanner = '/media/c238e114-80c3-42ac-9e7a-d4617111466c.png';

  const isLivepeerPost = post.slug === 'scaling-new-heights-livepeer-integration-for-50k-concurrent-viewers';
  const livepeerBanner = '/media/6ad34788-b3fe-4094-bf1b-e930af8eaf62.png';

  const isAgencyPost = post.title === 'Leading the Way: DeHub founder\'s agency Becomes UK #1 with 1,000 Streamers';
  const agencyBanner = '/media/dca94998-40bc-49d9-bfea-370c55c587fd.png';

  const handleLinkClick = () => {
    // Save current scroll position when clicking on a blog card
    sessionStorage.setItem('blogScrollPosition', getDocumentScrollTop().toString());
  };

  const getBannerImage = () => {
    if (isCoinbasePost) return coinbaseBanner;
    if (isLivepeerPost) return livepeerBanner;
    if (isAgencyPost) return agencyBanner;
    return post.bannerImage;
  };

  return (
    <article className={`group min-w-0 ${featured ? 'lg:col-span-2' : ''}`}>
      <Link to={href} className="block" onClick={handleLinkClick}>
        <div className="relative overflow-hidden rounded-xl">
          <BlogBanner
            src={getBannerImage()}
            width={736}
            {...CARD_COVER}
            loading={first ? 'eager' : 'lazy'}
            fetchPriority={first ? 'high' : undefined}
            alt={translatedPage.data?.h1 || post.bannerImageAlt}
            imgClassName="transition-transform duration-200 group-hover:scale-105"
          />
        </div>

        <div className="pt-3">
          <p className="text-sm text-muted-foreground mb-1">
            {displayDate} · {_copy("copy.77aed61df729", { defaultValue: "{{value1}} min read", value1: post.readingTime })}
          </p>

          <h2 className={`font-bold text-foreground mb-1 group-hover:text-muted-foreground transition-colors duration-200 font-exo ${featured ? 'text-2xl lg:text-3xl' : 'text-xl'}`}>
            {title}
          </h2>

          <p className={`text-muted-foreground font-exo ${featured ? 'text-lg' : 'text-base'}`}>
            {excerpt}
          </p>
        </div>

      </Link>
    </article>
  );
};

export default BlogCard;
