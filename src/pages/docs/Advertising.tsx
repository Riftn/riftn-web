import { useTranslation as _useCopy } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Card, CardContent,  CardHeader, CardTitle } from '@/components/docs/DocsCard';

import AdvertisingPricing from '@/components/AdvertisingPricing';
import { useLanguage } from '@/contexts/LanguageContext';

const Advertising = () => {
  const { t: _copy } = _useCopy();
  const { t } = useLanguage();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-bold text-foreground mb-4">{t('advertising.title')}</h1>
        <p className="text-lg text-muted-foreground leading-relaxed">{t('advertising.subtitle')}</p>
      </div>

      {/* Live product CTA — the self-serve POVR Ads Manager */}
      <Card>
        <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-semibold text-foreground">{_copy("copy.bd22e7a24198", { defaultValue: "POVR Ads Manager is live" })}</h3>
            <p className="text-sm text-muted-foreground">
              {t('advertising.adsManagerLiveDesc')}
            </p>
          </div>
          <Link
            to="/app/ads"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-sm font-medium bg-foreground/10 hover:bg-foreground/15 text-foreground border border-foreground/10 transition-colors shrink-0"
          >{_copy("copy.f6c44bbdae3a", { defaultValue: "Open Ads Manager" })}</Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('advertising.povrTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">{t('advertising.povrDesc1')}</p>
          <p className="text-muted-foreground">{t('advertising.povrDesc2')}</p>
          <p className="text-muted-foreground">{t('advertising.povrDesc3')}</p>
          <p className="text-muted-foreground">{t('advertising.povrDesc4')}</p>
          <p className="text-muted-foreground font-semibold">{t('advertising.povrDesc5')}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('advertising.problemTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="text-muted-foreground">
            {t('advertising.problemDesc')} <span className="font-semibold text-foreground">{t('advertising.problemAmount')}</span>{t('advertising.problemDesc2')}
          </p>
          
          <div>
            <h4 className="font-semibold text-foreground mb-3">
              {t('advertising.keyFigures')}
            </h4>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li><span className="font-medium text-foreground">{t('advertising.costs2023')}</span> {t('advertising.costs2023Desc')}</li>
              <li><span className="font-medium text-foreground">{t('advertising.projections2024')}</span> {t('advertising.projections2024Desc')}</li>
              <li><span className="font-medium text-foreground">{t('advertising.futureGrowth')}</span> {t('advertising.futureGrowthDesc')}</li>
              <li><span className="font-medium text-foreground">{t('advertising.spendLost')}</span> {t('advertising.spendLostDesc')}</li>
              <li><span className="font-medium text-foreground">{t('advertising.impact')}</span> {t('advertising.impactDesc')}</li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-foreground mb-3">
              {t('advertising.whyCostly')}
            </h4>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li><span className="font-medium">{t('advertising.sophisticatedBots')}</span> {t('advertising.sophisticatedBotsDesc')}</li>
              <li><span className="font-medium">{t('advertising.incentives')}</span> {t('advertising.incentivesDesc')}</li>
              <li><span className="font-medium">{t('advertising.followMoney')}</span> {t('advertising.followMoneyDesc')}</li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-foreground mb-3">
              {t('advertising.consequences')}
            </h4>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li><span className="font-medium">{t('advertising.wastedBudget')}</span> {t('advertising.wastedBudgetDesc')}</li>
              <li><span className="font-medium">{t('advertising.skewedData')}</span> {t('advertising.skewedDataDesc')}</li>
              <li><span className="font-medium">{t('advertising.lostRoi')}</span> {t('advertising.lostRoiDesc')}</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('advertising.howItWorks')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">{_copy('ads.priceBody', { defaultValue: 'The price is the same whoever sees your ad, with or without a badge.' })}</p>
          <p className="text-muted-foreground">{t('advertising.howItWorksDesc2')}</p>
          <p className="text-muted-foreground">{t('advertising.howItWorksDesc3')}</p>
          <p className="text-muted-foreground">{t('advertising.howItWorksDesc4')}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('advertising.preventFraud')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">{t('advertising.preventFraudDesc1')}</p>
          <p className="text-muted-foreground">{t('advertising.preventFraudDesc2')}</p>
        </CardContent>
      </Card>

      <AdvertisingPricing />
    </div>
  );
};

export default Advertising;
