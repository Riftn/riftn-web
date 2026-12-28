import React from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/docs/DocsCard';
import {   ArrowRight } from "lucide-react";

import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';

const TokenStake = () => {
  const { t } = useLanguage();
  const { t: appCopy } = useTranslation();

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center space-x-4 mb-4">
          <h1 className="text-4xl font-bold text-foreground">{t('tokenStake.title')}</h1>
          <Link to="/stake" className="flex items-center space-x-1 text-primary hover:text-primary/80 transition-colors text-sm font-medium bg-primary/10 px-3 py-1 rounded-lg hover:bg-primary/20">
            <span>{t('tokenStake.stakeNow')}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <p className="text-lg text-muted-foreground leading-relaxed mb-4">{appCopy('staking.inAppDescription', 'Stake from your Riftn wallet. Unstake at any time to make your tokens available again.')}</p>
        <p className="text-muted-foreground leading-relaxed mb-4">{t('faq.a6Current')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('tokenStake.technicals')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">{t('tokenStake.technicalsDesc1')}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('tokenStake.disclaimer')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground leading-relaxed">{t('tokenStake.disclaimerText')}</p>
        </CardContent>
      </Card>
    </div>
  );
};

export default TokenStake;
