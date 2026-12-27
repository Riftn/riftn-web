import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/docs/DocsCard';
import { useLanguage } from '@/contexts/LanguageContext';

const TokenUtility = () => {
  const { t } = useLanguage();

  const benefits = [
    t('tokenOverview.useTippingDesc'),
    t('tokenOverview.useContentDesc'),
    t('tokenOverview.useRewardsDesc'),
    t('tokenOverview.useAiDesc'),
    t('tokenGovernance.subtitleCurrent'),
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-4xl font-bold text-foreground mb-4">{t('tokenUtility.title')}</h1>
        <p className="text-muted-foreground leading-relaxed">{t('tokenOverview.introCurrent')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('tokenUtility.benefitsTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-2 pl-5 text-muted-foreground leading-relaxed">
            {benefits.map((benefit, index) => <li key={index}>{benefit}</li>)}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('tokenUtility.disclaimer')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground leading-relaxed text-sm">{t('faq.a20')}</p>
        </CardContent>
      </Card>
    </div>
  );
};

export default TokenUtility;
