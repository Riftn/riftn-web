import { useTranslation } from 'react-i18next';
import { DollarSign, ImageIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { AdSizes } from '@/components/app/ads/AdSizes';
import { AD_CPM_USD } from '@/lib/ads/povr';

/** What an ad costs and what sizes it takes, for the docs page. */
const AdvertisingPricing = () => {
  const { t } = useTranslation();
  const amount = `$${AD_CPM_USD}`;
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="w-5 h-5" />
            <span>{t('ads.priceTitle', { defaultValue: '{{amount}} for every 1,000 views', amount })}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <p>{t('ads.priceBody', 'The price is the same whoever sees your ad, with or without a badge.')}</p>
          <p>{t('ads.priceCounts', 'A view counts when at least half of your ad has been on screen for one second. You only pay for views, and what is left stays in your ads balance.')}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="w-5 h-5" />
            <span>{t('ads.sizesTitle', 'Picture and video sizes')}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-muted-foreground">
          <AdSizes />
          <p>{t('ads.sizesHint', 'Any size works and is never cut. Square fits best everywhere. Videos up to 100 MB. Keep words and logos away from the edges.')}</p>
        </CardContent>
      </Card>
    </div>
  );
};

export default AdvertisingPricing;
