import React from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

export const BlogHeader: React.FC = () => {
  const { t } = useLanguage();
  return <h1 className="text-4xl font-bold leading-tight text-foreground font-exo">Riftn {t('blog.communityBlog')}</h1>;
};
