import { useTranslation as _useCopy } from 'react-i18next';
import React from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/docs/DocsCard';

import { useLanguage } from '@/contexts/LanguageContext';

const TokenWhereToBuy = () => {
  const { t: _t } = _useCopy();
  const { t } = useLanguage();

  // Tokens are bought on /buy. The old token's exchange and contract links are
  // gone, and the on-chain token is not trading yet, so this page says so.
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-4xl font-bold text-foreground mb-4">{t('tokenWhereToBuy.title')}</h1>
      </div>

      <Card data-token-buy>
        <CardContent>
          <h2 className="text-xl font-semibold text-foreground">{_t('upload.buyTokens')}</h2>
          <p className="mt-2 text-muted-foreground leading-relaxed">
            {t('faq.a4LaunchCurrent')}
          </p>
          <Link
            to="/buy"
            className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            {_t('upload.buyTokens')}
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{_t('peerBuy.title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-muted-foreground">{_t('peerBuy.note')}</p>
          <Link to="/buy" className="underline underline-offset-4">{_t('peerBuy.check')}</Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('tokenWhereToBuy.disclaimer')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground leading-relaxed text-sm">{t('faq.a20')}</p>
        </CardContent>
      </Card>
    </div>
  );
};

export default TokenWhereToBuy;
