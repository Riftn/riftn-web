import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowRight, Cpu, HardDrive } from "lucide-react";
import Plus from "@/components/ui/cut-icons/add";
import Radio from "@/components/ui/cut-icons/live";

import { Link } from 'react-router-dom';
import { SEOHead } from '@/components/SEOHead';
import { useAuth } from '@/contexts/AuthContext';
import { useDepinNode } from '@/lib/depin-node';
import { getDepinStats, getDepinMe, type DepinStatsResponse, type DepinMeResponse } from '@/lib/api/dehub/depin';
import riftnWordmark from '@/assets/riftn-wordmark-flat-white.png';
import edgeNetworkImage from '@/assets/depin-edge-network.webp';

/** Token amounts are money: exact, never shortened. Tiny daily rewards keep their decimals. */
function formatTokens(tokens: number): string {
  return Number(tokens || 0).toLocaleString(undefined, { maximumFractionDigits: tokens >= 1 ? 2 : 6 });
}

/** A UTC day (YYYY-MM-DD) in the reader's own date format. */
function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value >= 100 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`;
}

function isUnavailable(payload: unknown): payload is { ok: false; reason: string } {
  return !!payload && typeof payload === 'object' && (payload as { ok?: unknown }).ok === false;
}

/** Public network stats strip — shown to everyone, wallet or not. */
function DepinStatsStrip() {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery<DepinStatsResponse>({
    queryKey: ['depin-stats'],
    queryFn: getDepinStats,
    refetchInterval: 60_000,
    staleTime: 45_000,
    retry: 1,
  });

  const stats = data && !isUnavailable(data) ? data : null;
  const unavailable = data && isUnavailable(data) ? data : null;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {[
        ['statNodesOnline', stats ? String(stats.onlineNodes) : null],
        ['statStored', stats ? formatBytes(stats.totalStoredBytes) : null],
        ['statVerified', stats ? formatBytes(stats.totalVerifiedBytes) : null],
      ].map(([labelKey, value]) => (
        <div key={labelKey} className="border-t border-white/10 pt-4">
          <p className="text-xs font-semibold text-zinc-500">{t(`depin.${labelKey}`)}</p>
          <p className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-white">
            {isLoading ? <span aria-hidden className="theme-skeleton inline-block h-6 w-20 rounded align-middle" /> : value ?? '—'}
          </p>
          {unavailable && (
            <p className="mt-1 text-xs text-zinc-500">
              {unavailable.reason === 'unconfigured' ? t('depin.statNotTracked') : t('depin.statUnavailable')}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/** The functional "Become a node" panel: wallet-connect → opt-in → live status. */
function BecomeANodePanel() {
  const { t } = useTranslation();
  const { walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const node = useDepinNode(walletAddress);
  const [meResponse, setMeResponse] = useState<DepinMeResponse | null>(null);

  const { data: meData } = useQuery<DepinMeResponse>({
    queryKey: ['depin-me', walletAddress],
    queryFn: getDepinMe,
    enabled: isAuthenticated && node.optedIn,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (meData) setMeResponse(meData);
  }, [meData]);

  const me = meResponse && !isUnavailable(meResponse) ? meResponse : null;
  const meUnavailable = meResponse && isUnavailable(meResponse) ? meResponse : null;

  /** Every ledger figure falls back the same way, so the shape lives in one place. */
  const ledger = (value: string | number | null) =>
    me ? value : meUnavailable ? t('depin.notTrackedYet') : '';

  return (
    <div className="border-t border-white/10 pt-6 lg:border-t-0 lg:pt-0">
      {!isAuthenticated && (
        <div>
          <h3 className="text-xl font-semibold text-white">{t('depin.becomeANode')}</h3>
          <p className="mt-3 text-sm leading-6 text-zinc-400">
            {t('depin.signInBlurb')}
          </p>
          <button type="button" data-kit-button="primary" className="mt-6" onClick={() => openLoginModal()}>
            {t('depin.signIn')}
          </button>
        </div>
      )}

      {isAuthenticated && !node.optedIn && node.status !== 'unsupported' && (
        <div>
          <h3 className="text-xl font-semibold text-white">{t('depin.becomeANode')}</h3>
          <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
            {t('depin.optInBlurb')}
          </p>
          <button type="button" data-kit-button="primary" className="mt-6" onClick={() => void node.optIn()}>
            {t('depin.optIn')}
          </button>
        </div>
      )}

      {isAuthenticated && node.status === 'unsupported' && (
        <div>
          <h3 className="text-xl font-semibold text-white">{t('depin.unsupportedTitle')}</h3>
          <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
            {t('depin.unsupportedBlurb')}
          </p>
          <button type="button" data-kit-button="quiet" className="mt-6" onClick={() => node.optOut()}>
            {t('depin.dismiss')}
          </button>
        </div>
      )}

      {isAuthenticated && node.status === 'rejected' && (
        <div>
          <h3 className="text-xl font-semibold text-white">{t('depin.rejectedTitle')}</h3>
          <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
            {t('depin.rejectedBlurb')}
          </p>
          <div className="mt-6 flex gap-3">
            <button type="button" data-kit-button="primary" onClick={() => openLoginModal()}>{t('depin.signInAgain')}</button>
            <button type="button" data-kit-button="quiet" onClick={() => node.optOut()}>
              {t('depin.dismiss')}
            </button>
          </div>
        </div>
      )}

      {isAuthenticated && node.optedIn && node.status !== 'unsupported' && node.status !== 'rejected' && (
        <div>
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-xl font-semibold text-white">{t('depin.yourNode')}</h3>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  node.status === 'online' ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
              {node.status === 'online' ? t('depin.online') : t('depin.connecting')}
            </span>
          </div>

          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="border-t border-white/10 pt-3">
              <dt className="text-xs font-semibold text-zinc-500">
                {t('depin.storedThisSession')}
              </dt>
              <dd className="mt-1 text-lg font-semibold text-white">{formatBytes(node.storedBytes)}</dd>
            </div>
            <div className="border-t border-white/10 pt-3">
              <dt className="text-xs font-semibold text-zinc-500">{t('depin.verifiedBytes')}</dt>
              <dd className="mt-1 text-lg font-semibold text-white">
                {ledger(me ? formatBytes(me.verifiedBytes) : null)}
              </dd>
            </div>
            <div className="border-t border-white/10 pt-3">
              <dt className="text-xs font-semibold text-zinc-500">
                {t('depin.totalStoredLedger')}
              </dt>
              <dd className="mt-1 text-lg font-semibold text-white">
                {ledger(me ? formatBytes(me.storedBytes) : null)}
              </dd>
            </div>
            {(
              [
                ['earnedToday', me ? formatTokens(me.dhbEarnedThisPeriod) : null],
                ['tokensPaid', me ? formatTokens(me.tokensPaid ?? 0) : null],
                ['tokensWaiting', me ? formatTokens(me.tokensWaiting ?? 0) : null],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="border-t border-white/10 pt-3">
                <dt className="text-xs font-semibold text-zinc-500">{t(`depin.${key}`)}</dt>
                <dd className="mt-1 text-lg font-semibold text-white">{ledger(value)}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-6">
            <h4 className="text-sm font-semibold text-white">{t('depin.payoutsTitle')}</h4>
            <p className="mt-1 text-xs leading-5 text-zinc-400">{t('depin.payoutsNote')}</p>
            {me?.payouts && me.payouts.length > 0 && (
              <ul className="mt-3 divide-y divide-white/10">
                {me.payouts.map((p) => (
                  <li key={p.day} className="flex items-center justify-between gap-3 py-3 text-sm">
                    <span className="text-zinc-300">{formatDay(p.day)}</span>
                    <span className="font-semibold text-emerald-400">+{formatTokens(p.tokens)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="button" data-kit-button="quiet" className="mt-6" onClick={() => node.optOut()}>
            {t('depin.optOut')}
          </button>
        </div>
      )}
    </div>
  );
}

function Block({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

function SectionHeading({
  title,
  body,
}: {
  title: string;
  body?: string;
}) {
  return (
    <div className="max-w-3xl">
      <h2 className="text-3xl font-semibold tracking-[-0.04em] text-white sm:text-4xl lg:text-5xl">
        {title}
      </h2>
      {body && (
        <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">
          {body}
        </p>
      )}
    </div>
  );
}

const JOBS = [
  [HardDrive, 'host'],
  [Radio, 'deliver'],
  [Cpu, 'transcode'],
] as const;

const FAQ_KEYS = ['offline', 'canOperatorSee', 'howMuch', 'softwareAvailable', 'installNeeded'];

/**
 * Structured data describes the page to crawlers, which are served English.
 * It is deliberately a literal rather than a lookup: locale bundles load
 * lazily, so reading the English catalogue at render time would emit raw keys
 * whenever a visitor arrives in another language.
 */
const pageDescription =
  'Riftn DePin lets people contribute storage, bandwidth and compute to help host, transcode and deliver media through a resilient network.';

const faqSchema = [
  {
    question: 'What happens when a node goes offline?',
    answer:
      'Another node or Riftn itself serves the file, and a new copy is made.',
  },
  {
    question: 'Can I see the files my node holds?',
    answer:
      'Protected files are encrypted and the host never gets the keys. Public posts stay public, as they are on Riftn.',
  },
  {
    question: 'How much will I receive?',
    answer:
      'There is no fixed rate or forecast. Verified contribution may receive a share of a revenue-funded reward pool after an epoch closes. Rewards are not guaranteed, and electricity, bandwidth and hardware costs may exceed any reward.',
  },
  {
    question: 'Can I run a node now?',
    answer:
      'Yes, in the browser: sign in and opt in on this page, and the open tab is your node. There is no desktop version yet.',
  },
  {
    question: 'Do I need to install anything?',
    answer:
      'No. It runs in the tab and stops when you close it.',
  },
];

export default function DePinPage() {
  const { t } = useTranslation();

  return (
    <>
      <SEOHead
        title={t('depin.seoTitle')}
        description={t('depin.seoDescription')}
        image="https://riftn.com/og/depin.jpg"
        url="https://riftn.com/depin"
        jsonLd={{
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebPage',
              name: 'Riftn DePin',
              url: 'https://riftn.com/depin',
              description: pageDescription,
              isPartOf: {
                '@type': 'WebSite',
                name: 'Riftn',
                url: 'https://riftn.com',
              },
            },
            {
              '@type': 'FAQPage',
              mainEntity: faqSchema.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: item.answer,
                },
              })),
            },
          ],
        }}
      />

      <div data-glass-page className="min-h-[100dvh] overflow-x-clip bg-zinc-950 text-white">
        <header data-clear-top-bar className="relative z-30">
          <nav
            aria-label={t('depin.navAria')}
            className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
          >
            <Link to="/" aria-label={t('depin.dehubHome')} className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <img src={riftnWordmark} alt="Riftn" className="h-7 w-auto" />
            </Link>

            <div className="hidden items-center gap-7 text-sm font-medium text-zinc-400 md:flex">
              <a href="#how-it-works" className="transition-colors hover:text-white focus-visible:text-white">
                {t('depin.navHowItWorks')}
              </a>
              <a href="#faq" className="transition-colors hover:text-white focus-visible:text-white">
                {t('depin.navFaq')}
              </a>
            </div>

            <Link
              to="/"
              className="whitespace-nowrap rounded-[10px] border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xl transition hover:border-white/40 hover:bg-white/20 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {t('depin.openDehub')}
            </Link>
          </nav>
        </header>

        <main>
          <section className="relative isolate overflow-hidden border-b border-white/10">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.08),transparent_35%)]" />
            <div className="relative mx-auto grid min-h-[calc(100dvh-72px)] max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8 lg:py-16">
              <div
                data-scene-pane="roomy"
                className="relative z-10 max-w-2xl"
              >
                <h1 className="max-w-3xl text-5xl font-semibold leading-[0.96] tracking-[-0.055em] text-white sm:text-6xl lg:text-7xl">
                  {t('depin.heroTitle')}
                </h1>
                <p className="mt-6 max-w-xl text-base leading-7 text-zinc-300 sm:text-lg">
                  {t('depin.heroBlurb')}
                </p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <a
                    href="#node"
                    data-kit-button="primary" className="gap-2"
                  >
                    {t('depin.becomeANode')}
                    <ArrowDown aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
                  </a>
                  <Link
                    to="/docs/dapps#depin"
                    data-kit-button="quiet" className="gap-2"
                  >
                    {t('depin.readTheDocs')}
                    <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
                  </Link>
                </div>
              </div>

              <figure
                data-keep-dark
                className="relative min-h-[360px] overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 shadow-[0_24px_80px_rgba(0,0,0,0.45)] sm:min-h-[480px] lg:min-h-[620px]"
              >
                <img
                  src={edgeNetworkImage}
                  alt={t('depin.heroImageAlt')}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                  width={1440}
                  height={960}
                  fetchPriority="high"
                />
              </figure>
            </div>
          </section>

          <section id="node" data-scene-band className="scroll-mt-24 border-t border-white/10 py-12 sm:py-20">
            <div data-scene-pane="roomy" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <Block className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-start">
                <div>
                  <SectionHeading
                    title={t('depin.runFromTabTitle')}
                    body={t('depin.runFromTabBody')}
                  />
                  <p className="mt-4 max-w-2xl text-sm leading-6 text-zinc-400">{t('depin.runningCosts')}</p>
                  <div className="mt-8">
                    <DepinStatsStrip />
                  </div>
                </div>
                <BecomeANodePanel />
              </Block>
            </div>
          </section>

          <section id="how-it-works" data-scene-band className="scroll-mt-24 border-t border-white/10 py-16 sm:py-24">
            <div data-scene-pane="roomy" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <Block>
                <SectionHeading
                  title={t('depin.threeJobsTitle')}
                />
              </Block>

              <div className="mt-10 grid gap-x-10 gap-y-8 lg:grid-cols-3">
                {JOBS.map(([JobIcon, key]) => (
                  <Block key={key} className="border-t border-white/10 pt-6">
                    <JobIcon aria-hidden="true" className="h-6 w-6 text-white" strokeWidth={1.6} />
                    <h3 className="mt-5 text-xl font-semibold tracking-[-0.03em]">{t(`depin.${key}`)}</h3>
                    <p className="mt-2 text-sm leading-6 text-zinc-400 sm:text-base">{t(`depin.${key}Body`)}</p>
                  </Block>
                ))}
              </div>
            </div>
          </section>

          <section id="faq" data-scene-band className="scroll-mt-24 border-t border-white/10 py-16 sm:py-24">
            <div data-scene-pane="roomy" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <Block>
                <h2 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl lg:text-5xl">{t('depin.faqHeading')}</h2>
              </Block>

              <div className="mt-12 divide-y divide-white/10 border-y border-white/10">
                {FAQ_KEYS.map((key) => {
                  const stem = `depin.faq${key[0].toUpperCase()}${key.slice(1)}`;
                  return (
                    <Block key={key}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 font-semibold marker:content-none">
                          {t(`${stem}Q`)}
                          <Plus aria-hidden="true" className="h-5 w-5 shrink-0 text-zinc-500 transition-transform group-open:rotate-45" />
                        </summary>
                        <p className="max-w-3xl pb-5 text-sm leading-6 text-zinc-400 sm:text-base">
                          {t(`${stem}A`)}
                        </p>
                      </details>
                    </Block>
                  );
                })}
              </div>
            </div>
          </section>
        </main>

        <footer data-scene-band className="border-t border-white/10">
          <div data-scene-pane className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 text-sm text-zinc-500 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
            <img src={riftnWordmark} alt="Riftn" className="h-6 w-auto self-start opacity-80" loading="lazy" />
            <div className="max-w-3xl space-y-2">
              <p>{t('depin.noFixedRate')}</p>
              <p>{t('depin.footerNote')}</p>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
