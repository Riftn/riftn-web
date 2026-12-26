/**
 * /podcasters: the podcast partner kit.
 *
 * One page to send any podcast that gets in touch: what Riftn gives a show,
 * three steps to start, the signed-in visitor's own invite link, a way into
 * the Requests board, and a ready thank-you note for outreach replies.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageIsland, PageSection } from '@/components/app/page-kit/PageKit';
import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import Check from '@/components/ui/cut-icons/check';
import Copy from '@/components/ui/cut-icons/copy';
import Share from '@/components/ui/cut-icons/share';
import { useAuth } from '@/contexts/AuthContext';
import { AFFILIATE_L1_COMMISSION_PCT, getOrCreateAffiliateCode } from '@/lib/affiliate';
import { buildInviteUrl } from '@/lib/inviteLink';
import { trackEvent } from '@/lib/analytics';
import { PODCASTERS_COPY, type PodcastersCopyKey } from '@/lib/podcasters-copy';

const PAGE_URL = 'https://riftn.com/podcasters';
const OG_IMAGE = 'https://riftn.com/og/podcasters.jpg';
const FEEDBACK_PATH = '/build?compose=request';

const CHIP_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };

type InviteState = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; url: string };

function StepNumber({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
      style={CHIP_STYLE}
    >
      {n}
    </span>
  );
}

/** The signed-in visitor's own invite link, made on first visit if they have none yet. */
function useOwnInviteLink(wallet: string | null, name: string | null): InviteState {
  const [state, setState] = useState<InviteState>({ status: 'idle' });
  useEffect(() => {
    if (!wallet) {
      setState({ status: 'idle' });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading' });
    getOrCreateAffiliateCode(wallet, name)
      .then(row => {
        if (cancelled) return;
        if (!row?.code) {
          setState({ status: 'error' });
          return;
        }
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://riftn.com';
        setState({ status: 'ready', url: buildInviteUrl(origin, row.code, name || row.share_name) });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [wallet, name]);
  return state;
}

function useCopied() {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(id);
  }, [copied]);
  const copy = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => setCopied(id),
      () => undefined,
    );
  };
  return { copied, copy };
}

export default function PodcastersPage() {
  const { t } = useTranslation();
  const tx = (key: PodcastersCopyKey, opts?: Record<string, unknown>) =>
    t(`podcastersPage.${key}`, { defaultValue: PODCASTERS_COPY[key], ...opts });
  const { user, walletAddress, isAuthenticated, openLoginModal } = useAuth();
  const wallet = isAuthenticated ? walletAddress || user?.address || user?.wallet_address || null : null;
  const profile = user as { username?: string | null; displayName?: string | null } | null;
  const username = profile?.username ?? null;
  const inviteName = profile?.displayName ?? username ?? null;
  const invite = useOwnInviteLink(wallet, inviteName);
  const { copied, copy } = useCopied();
  const stepsRef = useRef<HTMLOListElement>(null);

  const share = () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      void nav.share({ url: PAGE_URL, title: tx('metaTitle'), text: tx('shareText') }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(PAGE_URL).then(() => toast.success(tx('copied')));
  };

  const signUp = () => openLoginModal({ intent: 'signup', path: '/podcasters' });
  const signIn = () => openLoginModal({ intent: 'login', path: '/podcasters' });

  const features: { icon: ThemeIconKey; title: string; body: string }[] = [
    { icon: 'audio', title: tx('fEpisodesT'), body: tx('fEpisodes') },
    { icon: 'videos', title: tx('fClipsT'), body: tx('fClips') },
    { icon: 'stages', title: tx('fLiveT'), body: tx('fLive') },
    { icon: 'buy', title: tx('fPaidT'), body: tx('fPaid') },
    { icon: 'subscriptions', title: tx('fAudienceT'), body: tx('fAudience') },
    { icon: 'features', title: tx('fVoiceT'), body: tx('fVoice') },
  ];

  const steps = [
    { title: tx('step1Title'), body: tx('step1') },
    { title: tx('step2Title'), body: tx('step2') },
    { title: tx('step3Title'), body: tx('step3', { pct: AFFILIATE_L1_COMMISSION_PCT }) },
  ];

  const note = tx('note');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Riftn for podcasters',
    description: tx('metaDescription'),
    url: PAGE_URL,
    image: OG_IMAGE,
    about: { '@type': 'Thing', name: 'Podcast hosting and audience growth on Riftn' },
    publisher: { '@type': 'Organization', name: 'Riftn', url: 'https://riftn.com' },
  };

  return (
    <div className="min-h-screen">
      <SEOHead
        title={tx('metaTitle')}
        description={tx('metaDescription')}
        url={PAGE_URL}
        image={OG_IMAGE}
        jsonLd={jsonLd}
      />
      <PageIsland
        className="max-w-2xl mx-auto"
        back
        backFallback="/app"
        icon="podcasters"
        title={tx('title')}
        actions={
          <IslandAction label={tx('share')} onClick={share}>
            <Share className="h-4 w-4" />
          </IslandAction>
        }
      />
      <PageBody measure className="mx-auto">
        <PageSection>
          <div className="flex items-start gap-3">
            <ThemedIcon icon="podcasters" alt="" className="h-14 w-14 shrink-0 object-contain" />
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold leading-tight text-white">{tx('heading')}</h1>
              <p className="mt-1.5 text-[14px] leading-snug opacity-80">{tx('intro')}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {wallet ? (
              <Link
                data-kit-button="primary"
                to={username ? `/@${username}` : '/app/profile'}
                className="inline-flex items-center"
              >
                {tx('openProfile')}
              </Link>
            ) : (
              <button type="button" data-kit-button="primary" onClick={signUp}>
                {tx('signUp')}
              </button>
            )}
            <button
              type="button"
              data-kit-button="quiet"
              onClick={() => stepsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              {tx('howItWorks')}
            </button>
          </div>
        </PageSection>

        <PageSection title={tx('whatTitle')}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {features.map(f => (
              <li key={f.icon} className="flex gap-3">
                <ThemedIcon icon={f.icon} alt="" className="h-6 w-6 shrink-0 object-contain" />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold leading-snug text-white">{f.title}</p>
                  <p className="mt-0.5 text-[13px] leading-snug opacity-80">{f.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </PageSection>

        <PageSection title={tx('stepsTitle')}>
          {/* Scroll target for "How it works"; the margin keeps the section title in view. */}
          <ol ref={stepsRef} className="scroll-mt-40 space-y-3">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <StepNumber n={i + 1} />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold leading-snug text-white">{s.title}</p>
                  <p className="mt-0.5 text-[13px] leading-snug opacity-80">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </PageSection>

        <PageSection title={tx('inviteTitle')}>
          {invite.status === 'ready' ? (
            <>
              <div className="flex items-center gap-3 rounded-[10px] px-3 py-2.5" style={CHIP_STYLE}>
                <code
                  data-podcasters-invite-link
                  className="min-w-0 flex-1 truncate font-mono text-[14px] font-semibold tracking-tight"
                >
                  {invite.url.replace(/^https?:\/\//, '')}
                </code>
                <button
                  type="button"
                  data-kit-chip
                  data-size="sm"
                  onClick={() => {
                    copy('invite', invite.url);
                    trackEvent('invite_link_copied', { method: 'copy', source: 'podcasters' });
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5"
                  aria-label={copied === 'invite' ? tx('copied') : tx('copy')}
                >
                  {copied === 'invite' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'invite' ? tx('copied') : tx('copy')}
                </button>
              </div>
              <p className="mt-2 text-[13px] leading-snug opacity-80">{tx('inviteBody')}</p>
              <Link to="/affiliate" data-kit-button="quiet" className="mt-3 inline-flex items-center">
                {tx('inviteStats')}
              </Link>
            </>
          ) : invite.status === 'loading' ? (
            <div
              className="flex h-[42px] items-center rounded-[10px] px-3 text-[13px] opacity-70"
              style={CHIP_STYLE}
              aria-busy="true"
            >
              {tx('inviteLoading')}
            </div>
          ) : invite.status === 'error' ? (
            <>
              <p className="text-[13px] leading-snug opacity-80">{tx('inviteError')}</p>
              <Link to="/affiliate" data-kit-button="quiet" className="mt-3 inline-flex items-center">
                {tx('inviteStats')}
              </Link>
            </>
          ) : (
            <>
              <p className="text-[13px] leading-snug opacity-80">{tx('inviteSignedOut')}</p>
              <button type="button" data-kit-button="quiet" onClick={signIn} className="mt-3">
                {tx('signIn')}
              </button>
            </>
          )}
        </PageSection>

        <PageSection title={tx('feedbackTitle')}>
          <p className="text-[13px] leading-snug opacity-80">{tx('feedbackBody')}</p>
          <Link to={FEEDBACK_PATH} data-kit-button="quiet" className="mt-3 inline-flex items-center">
            {tx('feedbackButton')}
          </Link>
        </PageSection>

        <PageSection
          title={tx('noteTitle')}
          action={
            <button
              type="button"
              data-kit-chip
              data-size="sm"
              onClick={() => copy('note', note)}
              className="inline-flex shrink-0 items-center gap-1.5"
              aria-label={copied === 'note' ? tx('copied') : tx('copyNote')}
            >
              {copied === 'note' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'note' ? tx('copied') : tx('copyNote')}
            </button>
          }
        >
          <p className="text-[13px] leading-snug opacity-80">{tx('noteBody')}</p>
          <blockquote
            data-podcasters-note
            className="mt-3 whitespace-pre-line rounded-[10px] px-3 py-2.5 text-[13px] leading-relaxed"
            style={CHIP_STYLE}
          >
            {note}
          </blockquote>
        </PageSection>
      </PageBody>
    </div>
  );
}
