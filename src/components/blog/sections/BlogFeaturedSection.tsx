import { useTranslation as _useCopy } from 'react-i18next';

import React from 'react';
import { BlogPost } from '@/types/blog';
import BlogCard from '@/components/blog/BlogCard';

interface BlogFeaturedSectionProps {
  featuredPosts: BlogPost[];
  shouldShow: boolean;
}

export const BlogFeaturedSection: React.FC<BlogFeaturedSectionProps> = ({
  featuredPosts,
  shouldShow
}) => {
  const { t: _copy } = _useCopy();
  if (!shouldShow || featuredPosts.length === 0) return null;

  return (
    <section>
      <h2 className="mb-6 text-2xl font-bold text-foreground font-exo">{_copy("copy.07041d8592a7", { defaultValue: "Featured posts" })}</h2>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {featuredPosts.slice(0, 2).map((post, index) => (
          <BlogCard key={post.id} post={post} first={index === 0} />
        ))}
      </div>
    </section>
  );
};
