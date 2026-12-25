import { useTranslation as _useCopy } from 'react-i18next';

import React from 'react';
import { BlogTag } from '@/types/blog';

interface BlogPopularTagsProps {
  allTags: BlogTag[];
  setSelectedTag: (tag: string) => void;
  shouldShow: boolean;
}

export const BlogPopularTags: React.FC<BlogPopularTagsProps> = ({
  allTags,
  setSelectedTag,
  shouldShow
}) => {
  const { t: _copy } = _useCopy();
  if (!shouldShow) return null;

  return (
    <section>
      <h2 className="text-lg font-semibold text-foreground mb-3 font-exo">{_copy("copy.1a8835e75e15", { defaultValue: "Popular tags" })}</h2>
      <div className="flex flex-wrap gap-2">
        {allTags.slice(0, 10).map(tag => (
          <button
            key={tag.name}
            onClick={() => setSelectedTag(tag.name)}
            className="bg-muted text-foreground px-3 py-2 rounded-lg text-sm font-medium hover:bg-muted/80 transition-colors duration-200 font-exo"
          >
            {tag.name} ({tag.count})
          </button>
        ))}
      </div>
    </section>
  );
};
