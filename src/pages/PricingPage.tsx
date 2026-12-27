import { useTranslation as _useCopy } from 'react-i18next';
import { SEOHead } from '@/components/SEOHead';
import { PricingSection } from '@/components/pricing/PricingSection';
import { Link } from 'react-router-dom';
import riftnWordmark from '@/assets/riftn-wordmark-flat-white.png';

export default function PricingPage() {
  const { t: _copy } = _useCopy();
  return (
    <>
      <SEOHead
        title={_copy("pricing.pageTitle", { defaultValue: "AI prices | Riftn Creator Studio" })}
        description={_copy("pricing.pageDescription", { defaultValue: "Pay as you go for AI images, video, music and posters on Riftn. 1,000 Tokens is $1. No subscription." })}
        url="https://riftn.com/pricing"
      />
      <div data-glass-page data-pricing-page className="min-h-[100dvh] bg-black text-white">
        <header className="flex items-center justify-between px-4 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2">
            <img src={riftnWordmark} alt={_copy("copy.3bb419b67da4", { defaultValue: "Riftn logo white" })} className="h-6 w-auto" />
          </Link>
          <h1 className="sr-only">{_copy("pricing.pageHeading", { defaultValue: "Riftn Creator Studio prices" })}</h1>
          <Link
            to="/creator"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >{_copy("copy.3132d47e432c", { defaultValue: "Open Creator" })}</Link>
        </header>
        <main>
          <div className="px-3 pt-2"><p data-scene-pane className="mx-auto max-w-3xl px-2 text-center text-sm leading-relaxed text-white/70">
            {_copy("pricing.freeToJoin", { defaultValue: "Joining Riftn and publishing a standard post are free. Tokens pay for the optional creative tools. You see the price before anything is made." })}
          </p></div>
          <PricingSection />
          {/* /pricing (Tokens for AI) and /premium (Riftn Extra social
              membership) are different products — disambiguate for both users
              and search. */}
          <div className="px-3 pb-12"><p data-scene-pane className="mx-auto max-w-3xl px-1 text-center text-sm text-white/60">{_copy("copy.0274668420cd", { defaultValue: "Looking for the Riftn Extra social membership instead?" })}{' '}
            <Link to="/premium" className="text-white underline underline-offset-4 hover:text-white/80">{_copy("copy.91adb89491e6", { defaultValue: "See Premium plans" })}</Link>
          </p></div>
        </main>
      </div>
    </>
  );
}
