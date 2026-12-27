import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { TokenAmount } from '@/components/app/subscriptions/TokenAmount';
import { useAppTheme } from '@/contexts/ThemeContext';
import { tokenExamples } from '@/lib/ai-plan-offers';
import { isLightChoice } from '@/lib/theme-light';
import { cn } from '@/lib/utils';
import { planKey } from './plan-key';

/** Examples only: any amount can be bought on the Buy page. 1,000 Tokens = $1. */
const AMOUNTS_USD = [5, 20, 50, 100];
const FEATURED_USD = 20;

/** Creator Studio is pay as you go: what an amount of Tokens costs and makes. */
export function PricingSection() {
  const { t } = useTranslation();
  const { theme, themeChoice } = useAppTheme();
  const light = isLightChoice(themeChoice);

  return (
    <section data-plan-options className="w-full px-3 py-6 sm:px-6 sm:py-14">
      <div data-scene-pane className="mx-auto mb-4 max-w-3xl text-center sm:mb-8">
        <h2 className="text-3xl font-black tracking-tight text-white sm:text-5xl">{t('pricing.payAsYouGo', 'Pay for what you make')}</h2>
        <p className="mt-3 text-sm text-white/60 sm:text-base">{t('pricing.payAsYouGoText', 'Buy Tokens once and use them on any AI tool. No subscription, and they never expire.')}</p>
      </div>
      <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2 xl:grid-cols-4">
        {AMOUNTS_USD.map((usd) => {
          const featured = usd === FEATURED_USD;
          return (
            <div key={usd} data-token-pack={usd} data-scene-pane="roomy" className={cn('flex flex-col rounded-2xl border p-6 backdrop-blur-2xl', featured ? 'border-white/20 bg-white/[0.06]' : 'border-white/10 bg-black/40')}>
              <h3 className="text-4xl font-black text-white">${usd}</h3>
              <TokenAmount value={usd * 1000} className="mt-2 text-lg font-semibold text-white" />
              <p className="mt-3 flex-1 text-sm text-white/70">{t('pricing.equivalence', tokenExamples(usd * 1000))}</p>
              <Link
                to="/app/buy"
                data-keep-white={featured && light ? '' : undefined}
                className={cn('mt-5 w-full rounded-[10px] py-3 text-center text-sm font-bold transition', featured ? (light ? '' : 'text-black') : 'border border-white/15 bg-white/5 text-white hover:bg-white/10')}
                style={featured ? planKey(theme, light) : undefined}
              >
                {t('badgeShowcase.buyTokens')}
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
