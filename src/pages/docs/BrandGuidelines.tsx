import React from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

const BrandGuidelines = () => {
  const { t } = useLanguage();

  return (
    <div className="space-y-8">
      <h1 className="text-4xl font-bold text-foreground">{t('brandGuidelines.title')}</h1>

      {/* The deck is 16:9 with Google's 29px control strip under it: any other
          height puts black bars above and below the slides. */}
      <div className="relative w-full overflow-hidden rounded-xl pb-[calc(56.25%+29px)]">
        <iframe 
          src="https://docs.google.com/presentation/d/e/2PACX-1vQgLJgskx5DzNQhbHmteH7CR9QqzsboG8RaVYZ7IwSW-PfoXRic3K9SX2gyrydR-7qwlL5UkvlLTObH/pubembed?start=false&loop=false&delayms=30000" 
          frameBorder="0" 
          title={t('brandGuidelines.title')}
          allowFullScreen={true}
          className="absolute inset-0 h-full w-full"
        />
      </div>
    </div>
  );
};

export default BrandGuidelines;
