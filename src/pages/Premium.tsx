import { useTranslation as _useCopy } from 'react-i18next';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PremiumTick } from "@/components/premium/PremiumMark";
import { Crown, Zap, Shield, Rocket, Heart } from "lucide-react";
import Sparkles from "@/components/ui/cut-icons/assistant";
import Users from "@/components/ui/cut-icons/communities";
import Eye from "@/components/ui/cut-icons/visibility";

import { SEOHead } from '@/components/SEOHead';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { PremiumMembership } from '@/components/premium/PremiumMembership';
import { PremiumPlanDrawer } from '@/components/premium/PremiumPlanDrawer';
import { TokenAmount } from '@/components/app/subscriptions/TokenAmount';
import { useAuth } from '@/contexts/AuthContext';
import { usePremium } from '@/hooks/use-premium';
import type { PremiumPlanId } from '@/lib/api/dehub/premium';
import { planFromLink, PREMIUM_PLANS } from '@/lib/premium-plans';

const PremiumInsights = lazy(() => import('@/components/premium/PremiumInsights'));

/**
 * Each perk, deep-dive and question is one key stem: `…Label`/`…Detail` for a
 * perk, `…Title`/`…Body` for a deep-dive, `…Q`/`…A` for a question. Keeping the
 * pair together means a translator sees the heading and the sentence under it
 * as one unit rather than two entries that happen to sit next to each other.
 */
const EXTRA_PERKS = [
  { icon: Shield, key: 'adFree' },
  { icon: PremiumTick, key: 'mark' },
  { icon: Eye, key: 'visitors' },
  { icon: Heart, key: 'engagers' },
  { icon: Rocket, key: 'boost2w' },
  { icon: Sparkles, key: 'aiExtra' },
];

const FAMILY_PERKS = [
  { icon: Users, key: 'fiveSeats' },
  { icon: Zap, key: 'eachSeat' },
  { icon: Sparkles, key: 'aiFamily' },
  { icon: Shield, key: 'onePayment' },
];

const XL_PERKS = [
  { icon: Users, key: 'twentySeats' },
  { icon: Rocket, key: 'boostXl' },
  { icon: Eye, key: 'insightsXl' },
  { icon: Sparkles, key: 'aiXl' },
];

const DEEP_DIVES = [
  { icon: Shield, key: 'adFree' },
  { icon: Eye, key: 'people' },
  { icon: Sparkles, key: 'aiTokens' },
];

const FAQ_KEYS = ['whatIsAnAd', 'howToPay', 'changePlan', 'sharing', 'badgeHolder'];

/** `adFree` → `premium.diveAdFreeTitle` — one helper so the stems stay short. */
function stem(prefix: string, key: string, suffix: string) {
  return `premium.${prefix}${key[0].toUpperCase()}${key.slice(1)}${suffix}`;
}

function GlassCard({ children, highlight = false }: { children: React.ReactNode; highlight?: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      className={[
        'relative rounded-2xl bg-black/60 backdrop-blur-[24px] border p-6 sm:p-8',
        highlight ? 'border-white/30 shadow-[0_0_60px_-20px_rgba(255,255,255,0.25)]' : 'border-white/10',
      ].join(' ')}
    >
      {highlight && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white text-black text-[11px] font-semibold tracking-wide uppercase">
          {t('premium.bestValue')}
        </div>
      )}
      {children}
    </div>
  );
}

function PlanPrice({ plan }: { plan: PremiumPlanId }) {
  const { t } = useTranslation();
  return (
    <div className="mt-5">
      <div className="flex items-baseline gap-1.5">
        <TokenAmount value={PREMIUM_PLANS[plan].tokens} className="text-4xl font-bold [&_img]:h-7 [&_img]:w-7" />
        <span className="text-zinc-400 text-sm">{t('premium.perMonth')}</span>
      </div>
      <p className="mt-1 text-sm text-zinc-400">{t('premiumPlan.about', { defaultValue: 'About {{price}}', price: PREMIUM_PLANS[plan].usd })}</p>
    </div>
  );
}

function PerkRow({ icon: Icon, perkKey }: { icon: React.ElementType; perkKey: string }) {
  const { t } = useTranslation();
  return (
    <li className="flex items-start gap-3">
      <div className="shrink-0 w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
        <Icon className="w-4 h-4 text-white" />
      </div>
      <div className="min-w-0">
        <div className="text-sm font-medium text-white">{t(`premium.${perkKey}Label`)}</div>
        <div className="text-xs text-zinc-400">{t(`premium.${perkKey}Detail`)}</div>
      </div>
    </li>
  );
}

export default function Premium() {
  const { t: _copy } = _useCopy();
  const { t } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const { me, onSale } = usePremium();
  const [searchParams, setSearchParams] = useSearchParams();
  const [wanted, setWanted] = useState<PremiumPlanId | null>(null);

  // `?plan=` opens that plan, the link the app and older posts use.
  const linked = planFromLink(searchParams.get('plan'));
  useEffect(() => {
    if (!searchParams.has('plan') && !searchParams.has('gpt')) return;
    if (linked) setWanted(linked);
    const next = new URLSearchParams(searchParams);
    next.delete('plan');
    next.delete('gpt');
    setSearchParams(next, { replace: true });
  }, [linked, searchParams, setSearchParams]);

  const choose = (plan: PremiumPlanId) => {
    setWanted(plan);
    if (!isAuthenticated) openLoginModal();
  };

  const planButton = (plan: PremiumPlanId, label: string, className: string) => {
    const current = me?.paid?.plan === plan && !me.paid.nextPlan;
    return (
      <button type="button" disabled={!onSale || current} onClick={() => choose(plan)} className={`${className} disabled:opacity-60`}>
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
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-24 pb-12 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-zinc-300 mb-6">
          <Sparkles className="w-3.5 h-3.5" /> {t('premium.introducing')}
        </div>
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
          {planButton('extra', t('premium.getDehubExtra'), 'px-6 py-3 rounded-2xl bg-white text-black text-sm font-semibold hover:bg-white/90 transition-colors')}
          <a
            href="#tiers"
            className="px-6 py-3 rounded-2xl bg-white/5 border border-white/10 text-sm font-semibold hover:bg-white/10 transition-colors"
          >
            {t('premium.comparePlans')}
          </a>
        </div>

        <p className="mt-5 text-xs text-zinc-500">
          {t('premium.alreadyTopStaker')}{' '}
          <Link to="/app/stake" className="underline underline-offset-2 hover:text-white">{t('premium.itsOnUs')}</Link>
        </p>
      </section>

      {me?.plan && (
        <>
          <PremiumMembership me={{ ...me, plan: me.plan }} />
          <Suspense fallback={null}><PremiumInsights /></Suspense>
        </>
      )}

      {/* Tiers */}
      <section id="tiers" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid md:grid-cols-3 gap-5">
        {/* Extra */}
        <GlassCard>
          <div className="flex items-center gap-2 mb-2">
            <Crown className="w-4 h-4 text-white" />
            <h2 className="text-lg font-semibold">{_copy("copy.71320997a469", { defaultValue: "Riftn Extra" })}</h2>
          </div>
          <p className="text-sm text-zinc-400">{t('premium.extraTagline')}</p>
          <PlanPrice plan="extra" />
          <p className="mt-1 text-xs text-zinc-500">{t('premium.freeForTop7')}</p>
          <ul className="mt-6 space-y-3">
            {EXTRA_PERKS.map((p) => <PerkRow key={p.key} icon={p.icon} perkKey={p.key} />)}
          </ul>
          {planButton('extra', t('premium.getExtra'), 'mt-7 w-full text-center px-5 py-3 rounded-2xl bg-white/10 border border-white/15 text-sm font-semibold hover:bg-white/15 transition-colors')}
        </GlassCard>


        {/* Family */}
        <GlassCard highlight>
          <div className="flex items-center gap-2 mb-2">
            <Users className="w-4 h-4 text-white" />
            <h2 className="text-lg font-semibold">{_copy("copy.08f72fb72234", { defaultValue: "Riftn Family" })}</h2>
          </div>
          <p className="text-sm text-zinc-400">{t('premium.familyTagline')}</p>
          <PlanPrice plan="family" />
          <p className="mt-1 text-xs text-zinc-500">{t('premium.freeForTop4')}</p>

          <div className="mt-6 rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-zinc-300">
            {t('premium.familyHas')}
          </div>

          <ul className="mt-5 space-y-3">
            {FAMILY_PERKS.map((p) => <PerkRow key={p.key} icon={p.icon} perkKey={p.key} />)}
          </ul>
          {planButton('family', t('premium.getFamily'), 'mt-7 w-full text-center px-5 py-3 rounded-2xl bg-white text-black text-sm font-semibold hover:bg-white/90 transition-colors')}
        </GlassCard>


        {/* Extra Large */}
        <GlassCard>
          <div className="flex items-center gap-2 mb-2">
            <Rocket className="w-4 h-4 text-white" />
            <h2 className="text-lg font-semibold">{_copy("copy.a74a0480b56d", { defaultValue: "Riftn Extra Large" })}</h2>
          </div>
          <p className="text-sm text-zinc-400">{t('premium.xlFor')}</p>
          <PlanPrice plan="xl" />
          <p className="mt-1 text-xs text-zinc-500">{t('premium.freeForTop2')}</p>

          <div className="mt-3 rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-zinc-300">
            {t('premium.xlHas')}
          </div>


          <ul className="mt-5 space-y-3">
            {XL_PERKS.map((p) => <PerkRow key={p.key} icon={p.icon} perkKey={p.key} />)}
          </ul>
          {planButton('xl', t('premium.getExtraLarge'), 'mt-7 w-full text-center px-5 py-3 rounded-2xl bg-white/10 border border-white/15 text-sm font-semibold hover:bg-white/15 transition-colors')}

        </GlassCard>
      </section>


      {/* Deep-dive perks */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-16 space-y-12">
        {DEEP_DIVES.map((b, i) => (
          <div
            key={b.key}
            className={[
              'grid md:grid-cols-[80px_1fr] gap-5 items-start',
              i % 2 === 1 ? 'md:[direction:rtl]' : '',
            ].join(' ')}
          >
            <div className="md:[direction:ltr] w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
              <b.icon className="w-7 h-7 text-white" />
            </div>
            <div className="md:[direction:ltr]">
              <h3 className="text-2xl font-semibold tracking-tight">{t(stem('dive', b.key, 'Title'))}</h3>
              <p className="mt-2 text-zinc-400 leading-relaxed max-w-xl">{t(stem('dive', b.key, 'Body'))}</p>
            </div>
          </div>
        ))}
      </section>

      {/* Staker reward */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-2xl bg-black/60 backdrop-blur-[24px] border border-white/10 p-6 sm:p-10 text-center">
          <div className="inline-flex items-center gap-2 text-xs text-zinc-400 mb-3">
            <Crown className="w-3.5 h-3.5" /> {t('premium.stakerThankYou')}
          </div>
          <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {t('premium.stakeGetPremium')}
          </h3>
          <p className="mt-3 text-zinc-400 max-w-lg mx-auto text-sm sm:text-base">
            {t('premium.stakeText')}
          </p>
          <Link
            to="/app/stake"
            className="inline-block mt-6 px-5 py-3 rounded-2xl bg-white/10 border border-white/15 text-sm font-semibold hover:bg-white/15 transition-colors"
          >
            {t('premium.viewStakingTiers')}
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <h3 className="text-2xl font-semibold tracking-tight text-center mb-8">{t('premium.questions')}</h3>
        <Accordion type="single" collapsible className="space-y-2">
          {FAQ_KEYS.map((k, i) => (
            <AccordionItem
              key={k}
              value={`faq-${i}`}
              className="rounded-xl bg-white/[0.03] border border-white/10 px-4"
            >
              <AccordionTrigger className="text-left text-sm font-medium hover:no-underline">
                {t(stem('faq', k, 'Q'))}
              </AccordionTrigger>
              <AccordionContent className="text-sm text-zinc-400 leading-relaxed">
                {t(stem('faq', k, 'A'))}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* Footer CTA */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 p-8 sm:p-12 text-center">
          <h3 className="text-3xl sm:text-4xl font-semibold tracking-tight">
            {t('premium.readyWhenYouAre')}
          </h3>
          <p className="mt-3 text-zinc-400 text-sm sm:text-base">
            {t('premium.readyText')}
          </p>
          <div className="mt-7 flex items-center justify-center gap-3 flex-wrap">
            {planButton('extra', t('premium.tryDehubExtra'), 'px-6 py-3 rounded-2xl bg-white text-black text-sm font-semibold hover:bg-white/90 transition-colors')}
            <a
              href="#tiers"
              className="px-6 py-3 rounded-2xl bg-white/5 border border-white/10 text-sm font-semibold hover:bg-white/10 transition-colors"
            >
              {t('premium.comparePlans')}
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/5 py-8 text-center text-xs text-zinc-500">
        <p>{t('premium.footerNote')}</p>
        {/* /premium (Extra membership) vs /pricing (Tokens for AI) are
            different products — disambiguate for both users and search. */}
        <p className="mt-2">
          {t('premium.lookingForTokens')}{' '}
          <Link to="/pricing" className="text-zinc-300 underline underline-offset-4 hover:text-white">
            {t('premium.seeTokens')}
          </Link>
        </p>
      </footer>

      <PremiumPlanDrawer plan={onSale && isAuthenticated ? wanted : null} onClose={() => setWanted(null)} />
    </div>
  );
}
