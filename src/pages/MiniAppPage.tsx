import { tokenLabel } from '@/lib/token-label';
import { lockBodyScroll } from '@/lib/body-scroll-lock';
/**
 * Mini app player
 * ===============
 * `/apps/:slug`       a registered app
 * `/apps/dev/run`     any URL, in developer mode (`?url=`)
 *
 * Standalone, outside AppLayout, like the arcade player: the app owns the
 * viewport. dehub always draws the header — the app's name, its REAL domain
 * and its review state — and the app cannot draw over it, because it lives in
 * the frame underneath. That header is the anti-phishing half of the design;
 * the SDK bridge (lib/miniapp/host-bridge) is the other half.
 *
 * On a wide screen the app runs in a phone-width column: mini apps are built
 * mobile-first, and stretching one to 1400px is how they look broken.
 */
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, ShieldAlert, Wrench } from "lucide-react";
import Blocks from "@/components/ui/cut-icons/apps";
import X from "@/components/ui/cut-icons/close";

import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { KitButton } from '@/components/app/page-kit/PageKit';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AppState } from '@/components/app/AppState';
import { onAccent } from '@/lib/scroller-colors';
import { useAuth } from '@/contexts/AuthContext';
import { useMiniAppHost, type PaymentResult } from '@/lib/miniapp/host-bridge';
import { payDhb } from '@/lib/dhb-payment';
import { LoadFailed } from '@/components/app/LoadFailed';
import { launchUrl, parseAppUrl, type LaunchSource, type MiniAppContext } from '@/lib/miniapp/protocol';
import { useFarcasterHost } from '@/lib/miniapp/farcaster-host';
import { addApp, fetchAddedApps, fetchAppBySlug, recordOpen, recordPayment, recordTestPayment, type MiniAppListing } from '@/lib/miniapp/registry';

const PostModal = React.lazy(() =>
  import('@/features/post/PostModal').then((m) => ({ default: m.PostModal })),
);

/** How long the splash waits for ready() before stepping aside anyway. */
const READY_CAP_MS = 8000;

/**
 * allow-same-origin gives the app its OWN origin, never ours: parseAppUrl
 * refuses every dehub host. Top navigation and downloads are withheld — an
 * app cannot take over the tab or hand somebody an installer.
 */
const MINIAPP_SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals';

type Badge = 'verified' | 'unreviewed' | 'dev' | null;

interface HostedApp {
  url: URL;
  /** Registered apps only; a developer preview has none, so it cannot be added or paid. */
  slug?: string;
  /** Where payments go, when the domain's owner is verified. */
  ownerWallet?: string | null;
  name: string;
  iconUrl: string | null;
  splashBackground: string;
  badge: Badge;
  description: string | null;
}

function launchSource(value: string | null, dev: boolean): LaunchSource {
  if (value === 'store' || value === 'feed' || value === 'share' || value === 'notification') return value;
  return dev ? 'dev' : 'direct';
}

function MiniAppFrame({ app, dev }: { app: HostedApp; dev: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, walletAddress } = useAuth();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [composerMounted, setComposerMounted] = useState(false);
  const [signInAsk, setSignInAsk] = useState<{ domain: string; resolve: (ok: boolean) => void } | null>(null);
  const [addAsk, setAddAsk] = useState<{ resolve: (ok: boolean) => void } | null>(null);
  const [payAsk, setPayAsk] = useState<{ amount: number; memo: string | null; resolve: (ok: boolean) => void } | null>(null);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    let live = true;
    if (!app.slug || !walletAddress) return;
    fetchAddedApps(walletAddress).then((rows) => {
      if (live) setAdded(rows.some((r) => r.miniapp_apps?.slug === app.slug));
    });
    return () => {
      live = false;
    };
  }, [app.slug, walletAddress]);

  const answer = (sheet: { resolve: (ok: boolean) => void } | null, clear: () => void, ok: boolean) => {
    sheet?.resolve(ok);
    clear();
  };

  useEffect(() => {
    const releaseScroll = lockBodyScroll('MiniAppPage');
    return () => {
      releaseScroll();
    };
  }, []);

  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => {
      setReady(true);
      if (dev) toast.warning(t('miniApps.host.readyTimeout'));
    }, READY_CAP_MS);
    return () => window.clearTimeout(timer);
  }, [ready, dev, t]);

  const context = useMemo<MiniAppContext>(() => {
    const wallet = walletAddress?.toLowerCase() ?? null;
    return {
      user: wallet
        ? {
            wallet,
            handle: user?.username ?? null,
            displayName: user?.displayName ?? user?.display_name ?? null,
            avatarUrl: user?.avatarImageUrl ?? user?.avatarUrl ?? user?.avatar_url ?? null,
          }
        : null,
      location: { type: launchSource(params.get('from'), dev) },
      client: {
        platform: 'web',
        added,
        locale: i18n.language || 'en',
        theme: 'dark',
        safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
      },
    };
  }, [walletAddress, user, params, dev, i18n.language, added]);

  const close = useCallback(() => {
    if (window.history.length > 1) navigate(-1);
    else navigate(dev ? '/apps/dev' : '/apps');
  }, [navigate, dev]);

  const requestSignIn = useCallback(
    (domain: string) => new Promise<boolean>((resolve) => setSignInAsk({ domain, resolve })),
    [],
  );

  const answerSignIn = (allowed: boolean) => {
    signInAsk?.resolve(allowed);
    setSignInAsk(null);
  };

  const onCompose = useCallback((text: string) => {
    setComposerMounted(true);
    setDraft(text || ' ');
  }, []);
  const onReady = useCallback(() => setReady(true), []);

  // Adding and paying both go through a sheet Riftn draws over the app:
  // nothing is added and nothing leaves the wallet without that tap.
  const slug = app.slug;
  const addAppFlow = useCallback(async () => {
    const allowed = await new Promise<boolean>((resolve) => setAddAsk({ resolve }));
    if (!allowed || !slug) return { added: false };
    await addApp(slug);
    setAdded(true);
    return { added: true };
  }, [slug]);

  // Test mode: the developer opening their own app. Payments are simulated, so
  // they can try the whole flow without sending DHB to themselves.
  const testMode = Boolean(walletAddress && app.ownerWallet && walletAddress.toLowerCase() === app.ownerWallet.toLowerCase());
  const payFlow = useCallback(
    async (request: { amount: number; memo: string | null }): Promise<PaymentResult> => {
      if (!slug || !app.ownerWallet) throw Object.assign(new Error(t('miniApps.pay.noOwner')), { code: 'unsupported' });
      const allowed = await new Promise<boolean>((resolve) => setPayAsk({ ...request, resolve }));
      if (!allowed) throw Object.assign(new Error('The user declined to pay.'), { code: 'rejected' });
      if (testMode) {
        const recorded = await recordTestPayment({ slug, amount: request.amount, memo: request.memo });
        toast.success(t('miniApps.pay.testSent', { amount: recorded.amount }));
        return recorded;
      }
      const toastId = toast.loading(t('miniApps.pay.sending'));
      try {
        const sent = await payDhb(request.amount, app.ownerWallet, { context: `${app.name} payment` });
        const recorded = await recordPayment({ slug, txHash: sent.txHash, chainId: sent.chainId, amount: request.amount, memo: request.memo });
        toast.success(t('miniApps.pay.sent', { amount: recorded.amount, name: app.name }), { id: toastId });
        return recorded;
      } catch (error) {
        toast.error((error as Error).message, { id: toastId });
        throw error;
      }
    },
    [slug, app.ownerWallet, app.name, t, testMode],
  );

  // One open per launch, for the ranking. Previews are not registered apps.
  useEffect(() => {
    if (app.slug && walletAddress) recordOpen(app.slug);
  }, [app.slug, walletAddress]);

  useMiniAppHost(frameRef, {
    appUrl: app.url,
    context,
    onReady,
    onClose: close,
    onCompose,
    requestSignIn,
    addApp: slug ? addAppFlow : undefined,
    pay: slug && app.ownerWallet ? payFlow : undefined,
  });
  // Apps built for Farcaster speak its SDK instead; answer that too.
  useFarcasterHost(frameRef, {
    appUrl: app.url,
    context,
    onReady,
    onClose: close,
    onCompose,
    addApp: slug ? addAppFlow : undefined,
  });

  // The app picks this colour, so its name takes whichever ink reads on it.
  const splashInk = onAccent(app.splashBackground);

  return (
    <div className="fixed inset-0 z-[100] flex justify-center bg-black">
      <div className="flex h-full w-full max-w-[480px] flex-col md:border-x md:border-white/10">
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 bg-zinc-950 px-2">
          <button
            type="button"
            onClick={close}
            aria-label={t('miniApps.host.close')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
          {app.iconUrl ? (
            <img src={app.iconUrl} alt="" className="h-6 w-6 rounded-md object-cover" />
          ) : null}
          <div className="min-w-0 flex-1 leading-tight">
            <p className="flex items-center gap-1 text-sm font-semibold text-white">
              <span className="truncate">{app.name}</span>
              {app.badge === 'verified' && <BadgeCheck className="h-3.5 w-3.5 shrink-0" role="img" aria-label={t('miniApps.badge.verified')} />}
            </p>
            <p className="truncate font-mono text-[11px] text-zinc-400">{app.url.host}</p>
          </div>
          {app.badge === 'unreviewed' ? (
            <span className="flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
              <ShieldAlert className="h-3 w-3" /> {t('miniApps.badge.unreviewed')}
            </span>
          ) : app.badge === 'dev' ? (
            <span className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
              <Wrench className="h-3 w-3" /> {t('miniApps.badge.dev')}
            </span>
          ) : null}
        </header>

        <div className="relative flex-1">
          <iframe
            ref={frameRef}
            src={app.url.toString()}
            title={app.name}
            className="h-full w-full border-0 bg-black"
            sandbox={MINIAPP_SANDBOX}
            allow="clipboard-write"
            referrerPolicy="strict-origin"
          />
          {!ready ? (
            <div
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3"
              style={{ background: app.splashBackground }}
            >
              {app.iconUrl ? (
                <img src={app.iconUrl} alt="" className="h-20 w-20 rounded-2xl object-cover" />
              ) : (
                <Blocks className="h-12 w-12" style={{ color: splashInk }} />
              )}
              <p className="text-sm font-medium" style={{ color: splashInk }}>{app.name}</p>
            </div>
          ) : null}
        </div>
      </div>

      <AskSheet
        open={!!signInAsk}
        title={t('miniApps.signIn.title', { name: app.name })}
        host={signInAsk?.domain}
        body={t('miniApps.signIn.body')}
        confirm={t('miniApps.signIn.confirm')}
        onAnswer={answerSignIn}
      />
      <AskSheet
        open={!!addAsk}
        title={t('miniApps.add.title', { name: app.name })}
        host={app.url.host}
        body={t('miniApps.add.body')}
        confirm={t('miniApps.add.confirm')}
        onAnswer={(allowed) => addAsk && answer(addAsk, () => setAddAsk(null), allowed)}
      />
      <AskSheet
        open={!!payAsk}
        title={t('miniApps.pay.title', { name: app.name })}
        host={app.url.host}
        badge={testMode ? t('miniApps.pay.testBadge') : undefined}
        amount={payAsk ? `${payAsk.amount.toLocaleString()} ${tokenLabel()}` : undefined}
        memo={payAsk?.memo}
        body={testMode ? t('miniApps.pay.testBody') : t('miniApps.pay.body', { wallet: `${app.ownerWallet?.slice(0, 6)}…${app.ownerWallet?.slice(-4)}` })}
        confirm={t('miniApps.pay.confirm', { amount: payAsk?.amount.toLocaleString() })}
        onAnswer={(allowed) => payAsk && answer(payAsk, () => setPayAsk(null), allowed)}
      />
      {composerMounted ? (
        <Suspense fallback={null}>
          <PostModal isOpen={draft !== null} onClose={() => setDraft(null)} initialText={draft ?? undefined} />
        </Suspense>
      ) : null}
    </div>
  );
}

interface AskProps {
  title: string;
  /** Who is asking: always the app's real address. */
  host?: string;
  badge?: string;
  amount?: string;
  memo?: string | null;
  body: string;
  confirm: string;
}

/** Riftn's own question over a running app. Closing it any way means no. */
function AskSheet({ open, onAnswer, ...asked }: AskProps & { open: boolean; onAnswer: (allowed: boolean) => void }) {
  const { t } = useTranslation();
  // The words stay while the sheet slides away.
  const held = useRef<AskProps>(asked);
  if (open) held.current = asked;
  const ask = held.current;
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onAnswer(false); }}>
      <DialogContent hideCloseButton overlayClassName="z-[120]" className="z-[121] gap-0 sm:max-w-sm" aria-describedby={undefined}>
        {ask.badge && <p className="mb-2 w-fit rounded-lg bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">{ask.badge}</p>}
        <DialogTitle className="text-base leading-snug text-white">{ask.title}</DialogTitle>
        <p className="mt-1 break-all font-mono text-xs text-zinc-400">{ask.host}</p>
        {ask.amount && <p className="mt-4 text-3xl font-bold tabular-nums text-white">{ask.amount}</p>}
        {ask.memo && <p className="mt-1 text-sm text-zinc-300">{ask.memo}</p>}
        <p className="mt-3 text-sm leading-relaxed text-zinc-300">{ask.body}</p>
        <div className="mt-5 flex gap-2">
          <KitButton variant="quiet" className="flex-1" onClick={() => onAnswer(false)}>{t('miniApps.signIn.cancel')}</KitButton>
          <KitButton className="flex-1" onClick={() => onAnswer(true)}>{ask.confirm}</KitButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Unavailable({ message }: { message: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div data-theme-page-surface data-empty-panes className="relative z-[1] flex min-h-screen items-center justify-center bg-background px-3 text-foreground">
      <SEOHead title={`${t('miniApps.store.title')} | Riftn`} noindex />
      <AppState icon="stores" size="page" title={message} primaryAction={{ label: t('miniApps.host.backToStore'), onClick: () => navigate('/apps') }} />
    </div>
  );
}

/** `/apps/dev/run?url=` — any URL, clearly marked as a developer preview. */
export function MiniAppDevRunPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const url = parseAppUrl(params.get('url') ?? '', { dev: true });
  if (!url) return <Unavailable message={t('miniApps.host.badUrl')} />;
  return (
    <>
      <SEOHead title={`${t('miniApps.dev.title')} | Riftn`} noindex />
      <MiniAppFrame
        dev
        app={{
          url,
          name: params.get('name')?.slice(0, 32) || url.host,
          iconUrl: null,
          splashBackground: '#0B0B0B',
          badge: 'dev',
          description: null,
        }}
      />
    </>
  );
}

export default function MiniAppPage() {
  const { t } = useTranslation();
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const [listing, setListing] = useState<MiniAppListing | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setListing(undefined);
    setFailed(false);
    fetchAppBySlug(slug).then(
      (row) => {
        if (live) setListing(row);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [slug, attempt]);

  if (failed) return (
    <div data-theme-page-surface data-empty-panes className="relative z-[1] flex min-h-screen items-center justify-center bg-background px-3 text-foreground">
      <LoadFailed size="page" onRetry={() => setAttempt((n) => n + 1)} />
    </div>
  );

  if (listing === undefined) {
    return (
      <div aria-hidden data-page-loading data-keep-dark className="fixed inset-0 z-[100] flex justify-center bg-black">
        <div className="flex h-full w-full max-w-[480px] flex-col md:border-x md:border-white/10">
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-white/10 bg-zinc-950 pl-12 pr-2">
            <div className="h-6 w-6 rounded-md bg-white/10" />
            <div className="h-3 w-28 rounded bg-white/10" />
          </div>
        </div>
      </div>
    );
  }
  const url = listing ? launchUrl(listing.home_url, searchParams) : null;
  if (!listing || !url) return <Unavailable message={t('miniApps.host.notFound')} />;

  const pageUrl = `https://riftn.com/apps/${listing.slug}`;
  return (
    <>
      <SEOHead
        title={`${listing.name} | ${t('miniApps.store.title')} | Riftn`}
        description={listing.description ?? listing.subtitle ?? undefined}
        url={pageUrl}
        image="https://riftn.com/og/apps.jpg"
        noindex={listing.tier === 'unlisted'}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: listing.name,
          description: listing.description ?? listing.subtitle ?? undefined,
          url: pageUrl,
          image: listing.icon_url ?? undefined,
        }}
      />
      <MiniAppFrame
        dev={false}
        app={{
          url,
          slug: listing.slug,
          ownerWallet: listing.owner_wallet,
          name: listing.name,
          iconUrl: listing.icon_url,
          splashBackground: /^#[0-9a-fA-F]{6}$/.test(listing.splash_background_color ?? '')
            ? (listing.splash_background_color as string)
            : '#0B0B0B',
          badge: listing.tier === 'verified' ? 'verified' : listing.tier === 'unlisted' ? 'unreviewed' : null,
          description: listing.description,
        }}
      />
    </>
  );
}
