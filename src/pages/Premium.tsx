import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Shield } from "lucide-react";
import Sparkles from "@/components/ui/cut-icons/assistant";
import Eye from "@/components/ui/cut-icons/visibility";

import { SEOHead } from '@/components/SEOHead';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { PremiumMembership } from '@/components/premium/PremiumMembership';
import PremiumSheet, { PremiumPicker } from '@/components/premium/PremiumPicker';
import { usePremium } from '@/hooks/use-premium';
import type { PremiumPlanId } from '@/lib/api/dehub/premium';
import { planFromLink } from '@/lib/premium-plans';

const PremiumInsights = lazy(() => import('@/components/premium/PremiumInsights'));

// Whole keys: the build puts their English next to this page's code.
const DEEP_DIVES = [
  { icon: Shield, title: 'premium.diveAdFreeTitle', body: 'premium.diveAdFreeBody' },
  { icon: Eye, title: 'premium.divePeopleTitle', body: 'premium.divePeopleBody' },
  { icon: Sparkles, title: 'premium.diveAiTokensTitle', body: 'premium.diveAiTokensBody' },
];

const QUESTIONS = [
  ['premium.faqWhatIsAnAdQ', 'premium.faqWhatIsAnAdA'],
  ['premium.faqHowToPayQ', 'premium.faqHowToPayA'],
  ['premium.faqChangePlanQ', 'premium.faqChangePlanA'],
  ['premium.faqSharingQ', 'premium.faqSharingA'],
  ['premium.faqBadgeHolderQ', 'premium.faqBadgeHolderA'],
];

export default function Premium() {
  const { t } = useTranslation();
  const { me, onSale } = usePremium();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sheet, setSheet] = useState<{ open: boolean; plan?: PremiumPlanId }>({ open: false });

  // `?plan=` opens that plan, the link the app and older posts use.
  const linked = planFromLink(searchParams.get('plan'));
  useEffect(() => {
    if (!searchParams.has('plan') && !searchParams.has('gpt')) return;
    if (linked) setSheet({ open: true, plan: linked });
    const next = new URLSearchParams(searchParams);
    next.delete('plan');
    next.delete('gpt');
    setSearchParams(next, { replace: true });
  }, [linked, searchParams, setSearchParams]);

  const planButton = (plan: PremiumPlanId, label: string) => {
    const current = me?.paid?.plan === plan && !me.paid.nextPlan;
    return (
      <button type="button" disabled={!onSale || current} onClick={() => setSheet({ open: true, plan })} data-kit-button="primary">
        {current ? t('premiumPlan.current', 'Your plan') : onSale ? label : t('premiumPlan.soon', 'Opening soon')}
      </button>
    );
  };

  return (
    <div data-glass-page className="min-h-screen bg-[#0a0a0a] text-white">
      <SEOHead
        title={t('premium.seoTitle')}
        description={t('premium.metaDescription')}
        url="https://riftn.com/premium"
      />

      {/* Ambient backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[1200px] h-[1200px] rounded-full bg-white/[0.04] blur-3xl" />
        <div className="absolute bottom-[-30%] right-[-10%] w-[800px] h-[800px] rounded-full bg-white/[0.03] blur-3xl" />
      </div>

      {/* Top nav */}
      <header data-clear-top-bar className="sticky top-0 z-20 backdrop-blur-xl bg-black/40 border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <Link to="/" className="text-sm font-semibold tracking-tight text-white">Riftn</Link>
          <Link
            to="/app"
            className="text-xs text-zinc-300 hover:text-white transition-colors"
          >
            {t('premium.openApp')}
          </Link>
        </div>
      </header>


      {/* Hero */}
      <section data-scene-band className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-12 text-center">
        <div data-scene-pane="roomy">
        <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
          {t('premium.heroLineOne')}<br />
          <span className="bg-[linear-gradient(90deg,currentColor,color-mix(in_srgb,currentColor_40%,transparent))] bg-clip-text [-webkit-text-fill-color:transparent]">
            {t('premium.heroLineTwo')}
          </span>
        </h1>
        <p className="mt-5 text-zinc-400 max-w-xl mx-auto text-base sm:text-lg">
          {t('premium.heroText')}
        </p>
        <div className="mt-8 flex items-center justify-center gap-3 flex-wrap">
          {planButton('extra', t('premium.getDehubExtra'))}
          <a
            href="#tiers"
            data-kit-button="quiet"
          >
            {t('premium.comparePlans')}
          </a>
        </div>

        <p className="mt-5 text-xs text-zinc-500">
          {t('premium.alreadyTopStaker')}{' '}
          <Link to="/app/stake" className="underline underline-offset-2 hover:text-white">{t('premium.itsOnUs')}</Link>
        </p>
        </div>
      </section>

      {me?.plan && (
        <>
          <PremiumMembership me={{ ...me, plan: me.plan }} />
          <Suspense fallback={null}><PremiumInsights /></Suspense>
        </>
      )}

      {/* Plans, side by side */}
      <section id="tiers" data-scene-band className="mx-auto max-w-2xl scroll-mt-16 px-4 py-12 sm:px-6">
        <div data-scene-pane="roomy">
          <h2 className="mb-4 text-2xl font-bold tracking-tight">{t('premiumPlan.pick', { defaultValue: 'Pick your Premium' })}</h2>
          <PremiumPicker />
        </div>
      </section>

      {/* Deep-dive perks */}
      <section data-scene-band className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
        <div data-scene-pane="roomy" className="space-y-10">
          {DEEP_DIVES.map((b) => (
            <div key={b.title} className="grid items-start gap-3 md:grid-cols-[40px_1fr]">
              <b.icon className="h-7 w-7 text-white" />
              <div>
                <h3 className="text-2xl font-semibold tracking-tight">{t(b.title)}</h3>
                <p className="mt-2 text-zinc-400 leading-relaxed max-w-xl">{t(b.body)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Staker reward */}
      <section data-scene-band className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div data-scene-pane="roomy" className="text-center">
          <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {t('premium.stakeGetPremium')}
          </h3>
          <p className="mt-3 text-zinc-400 max-w-lg mx-auto text-sm sm:text-base">
            {t('premium.stakeText')}
          </p>
          <Link
            to="/app/stake"
            data-kit-button="quiet"
            className="mt-6"
          >
            {t('premium.viewStakingTiers')}
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section data-scene-band className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div data-scene-pane="roomy">
        <h3 className="text-2xl font-semibold tracking-tight mb-4">{t('premium.questions')}</h3>
        <Accordion type="single" collapsible className="divide-y divide-white/10">
          {QUESTIONS.map(([question, answer], i) => (
            <AccordionItem
              key={question}
              value={`faq-${i}`}
              className="border-0"
            >
              <AccordionTrigger className="text-left text-sm font-medium hover:no-underline">
                {t(question)}
              </AccordionTrigger>
              <AccordionContent className="text-sm text-zinc-400 leading-relaxed">
                {t(answer)}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        </div>
      </section>

      {/* Footer CTA */}
      <section data-scene-band className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
        <div data-scene-pane="roomy" className="text-center">
          <h3 className="text-3xl sm:text-4xl font-semibold tracking-tight">
            {t('premium.readyWhenYouAre')}
          </h3>
          <p className="mt-3 text-zinc-400 text-sm sm:text-base">
            {t('premium.readyText')}
          </p>
          <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
            {planButton('extra', t('premium.tryDehubExtra'))}
            <a
              href="#tiers"
              data-kit-button="quiet"
            >
              {t('premium.comparePlans')}
            </a>
          </div>
        </div>
      </section>

      <footer data-scene-band className="border-t border-white/5 px-4 py-8 text-center text-xs text-zinc-500">
        <div data-scene-pane>
        <p>{t('premium.footerNote')}</p>
        {/* /premium (Extra membership) vs /pricing (Tokens for AI) are
            different products — disambiguate for both users and search. */}
        <p className="mt-2">
          {t('premium.lookingForTokens')}{' '}
          <Link to="/pricing" className="text-zinc-300 underline underline-offset-4 hover:text-white">
            {t('premium.seeTokens')}
          </Link>
        </p>
        </div>
      </footer>

      <PremiumSheet open={sheet.open} initial={sheet.plan} onClose={() => setSheet((now) => ({ ...now, open: false }))} />
    </div>
  );
}
