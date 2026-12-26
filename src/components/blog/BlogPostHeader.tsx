import React from 'react';
import { Link } from 'react-router-dom';

import { BlogPost } from '@/types/blog';
import { ShareButtons } from './ShareButtons';
import { useLanguage } from '@/contexts/LanguageContext';

interface BlogPostHeaderProps {
  post: BlogPost;
  displayDate: string;
  revisedDate?: string;
  shareUrl: string;
  imageUrl?: string;
}

export const BlogPostHeader: React.FC<BlogPostHeaderProps> = ({ post, displayDate, revisedDate, shareUrl, imageUrl }) => {
  const { t } = useLanguage();

  return (
    <header className="mb-8">
      <h1 className="text-4xl lg:text-5xl font-bold text-royal-blue mb-6 leading-tight font-exo">
        {post.title}
      </h1>
      
      <p className="mb-6 text-royal-blue/70 font-exo">
        {post.author?.name ? <><Link to="/docs/team" rel="author" className="hover:underline">{post.author.name}</Link> · </> : null}
        {/* bdi keeps each Arabic or Hebrew date whole beside a Latin author name. */}
        <bdi>{displayDate}</bdi> · {revisedDate ? <><bdi>{t('blog.updated').replace('{{date}}', revisedDate)}</bdi> · </> : null}<bdi>{post.readingTime} {t('blog.minRead')}</bdi>
      </p>

      <div className="flex flex-wrap gap-2 mb-6">
        {post.tags.map(tag => (
          <Link
            key={tag}
            to={`/docs/blog?tag=${encodeURIComponent(tag)}`}
            className="bg-sky-blue/10 text-royal-blue px-3 py-1 rounded-full text-sm font-medium hover:bg-sky-blue/20 transition-colors duration-200 cursor-pointer"
          >
            {tag}
          </Link>
        ))}
      </div>

      <div className="mb-8">
        <ShareButtons shareUrl={shareUrl} postTitle={post.title} imageUrl={imageUrl} />
      </div>
    </header>
  );
};
