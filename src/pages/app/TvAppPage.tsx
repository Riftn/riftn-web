/**
 * /tv-app: the Riftn TV app for Android TV, Google TV and Fire TV.
 *
 * The TV app is not in a store yet, so this page is how people find it and
 * put it on a television: what it is, the short link to type into the
 * Downloader app (riftn.com/tvapk, which the edge sends straight to the newest
 * APK), the steps for Fire TV and Google TV, and how to sign in with a phone.
 *
 * The APK is a GitHub release asset; `releases/latest/download/riftn-tv.apk`
 * always resolves to the newest build, so a new build needs no change here.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { SEOHead } from '@/components/SEOHead';
import { IslandAction, PageBody, PageIsland, PageSection, PageTabs } from '@/components/app/page-kit/PageKit';
import { ThemedIcon, type ThemeIconKey } from '@/components/app/war/WarHudIcon';
import Check from '@/components/ui/cut-icons/check';
import Copy from '@/components/ui/cut-icons/copy';
import Download from '@/components/ui/cut-icons/download';
import Share from '@/components/ui/cut-icons/share';
import { TV_APK_URL, TV_SHORT_LINK } from '@/lib/tv-app';
import { TV_APP_COPY, type TvAppCopyKey } from '@/lib/tv-app-copy';

const PAGE_URL = 'https://riftn.com/tv-app';
const OG_IMAGE = 'https://riftn.com/og/tv-app.jpg';
const RELEASE_API = 'https://api.github.com/repos/Riftn/riftn-tv/releases/latest';
const CACHE_KEY = 'riftn-tv-apk-release';

type Device = 'fire' | 'google';
type Release = { version: string; size?: string };

const CHIP_STYLE = { background: 'var(--kit-chip-bg)', boxShadow: 'inset 0 0 0 1px var(--kit-hairline)' };

function readCached(): Release | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as { version?: unknown; size?: unknown; at?: unknown };
    if (typeof c.version !== 'string' || typeof c.at !== 'number') return null;
    if (Date.now() - c.at > 14 * 24 * 60 * 60 * 1000) return null;
    return { version: c.version, size: typeof c.size === 'string' ? c.size : undefined };
  } catch {
    return null;
  }
}

/** Newest build's version and size, read from GitHub. No guess when it fails. */
function useTvRelease() {
  const [release, setRelease] = useState<Release | null>(readCached);
  useEffect(() => {
    let cancelled = false;
    fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { tag_name?: string; assets?: { name?: string; size?: number }[] }) => {
        const tag = typeof data?.tag_name === 'string' ? data.tag_name.trim() : '';
        if (cancelled || !tag) return;
        const asset = (data.assets ?? []).find(a => a.name?.toLowerCase().endsWith('.apk'));
        const fresh: Release = {
          // v0.3.0-test.37 → 0.3.0
          version: tag.replace(/^v/i, '').replace(/-.*$/, ''),
          size: asset?.size ? `${Math.round(asset.size / 1024 / 1024)} MB` : undefined,
        };
        setRelease(fresh);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({ ...fresh, at: Date.now() }));
        } catch {
          /* private mode */
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return release;
}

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

export default function TvAppPage() {
  const { t } = useTranslation();
  const tx = (key: TvAppCopyKey, opts?: Record<string, unknown>) =>
    t(`tvAppPage.${key}`, { defaultValue: TV_APP_COPY[key], ...opts });
  const release = useTvRelease();
  const [device, setDevice] = useState<Device>(() =>
    typeof navigator !== 'undefined' && /\b(?:AFT[A-Z0-9]{1,4}|Silk)\b/.test(navigator.userAgent) ? 'fire' : 'google',
  );
  const [copied, setCopied] = useState(false);
  const stepsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const copyLink = () => {
    void navigator.clipboard?.writeText(`https://${TV_SHORT_LINK}`).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  const share = () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    const title = tx('metaTitle');
    if (nav.share) {
      void nav.share({ url: PAGE_URL, title, text: tx('shareText') }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(PAGE_URL).then(() => toast.success(tx('copied')));
  };

  const meta = [
    release ? tx('testBuild', { version: release.version }) : null,
    release?.size,
    tx('metaDevices'),
  ]
    .filter(Boolean)
    .join(' · ');

  const steps =
    device === 'fire'
      ? [
          { title: tx('step1Title'), body: tx('fire1') },
          { title: tx('step2Title'), body: tx('fire2') },
          { title: tx('step3Title'), body: tx('step3', { link: TV_SHORT_LINK }) },
        ]
      : [
          { title: tx('step1Title'), body: tx('google1') },
          { title: tx('step2Title'), body: tx('google2') },
          { title: tx('step3Title'), body: tx('step3', { link: TV_SHORT_LINK }) },
        ];

  const shots: { src: string; caption: string }[] = [
    { src: '/tv-app/live.webp', caption: tx('shotLive') },
    { src: '/tv-app/channels.webp', caption: tx('shotChannels') },
    { src: '/tv-app/videos.webp', caption: tx('shotVideos') },
    { src: '/tv-app/stages.webp', caption: tx('shotStages') },
    { src: '/tv-app/music.webp', caption: tx('shotMusic') },
    { src: '/tv-app/themes.webp', caption: tx('shotThemes') },
  ];

  const features: { icon: ThemeIconKey; title: string; body: string }[] = [
    { icon: 'videos', title: tx('fVideosT'), body: tx('fVideos') },
    { icon: 'live', title: tx('fLiveT'), body: tx('fLive') },
    { icon: 'tv', title: tx('fTvT'), body: tx('fTv') },
    { icon: 'stages', title: tx('fStagesT'), body: tx('fStages') },
    { icon: 'audio', title: tx('fMusicT'), body: tx('fMusic') },
    { icon: 'images', title: tx('fMomentsT'), body: tx('fMoments') },
    { icon: 'paint', title: tx('fLangT'), body: tx('fLang') },
  ];

  const faq = [1, 2, 3, 4].map(i => ({
    q: tx(`q${i}` as TvAppCopyKey),
    a: tx(`a${i}` as TvAppCopyKey, { link: TV_SHORT_LINK }),
  }));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Riftn TV app',
    description: tx('metaDescription'),
    url: PAGE_URL,
    significantLink: TV_APK_URL,
    image: OG_IMAGE,
    about: { '@type': 'Thing', name: 'Riftn TV for Android TV, Google TV and Fire TV' },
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
        backFallback="/tv"
        icon="tv"
        title={tx('title')}
        actions={
          <IslandAction label={tx('share')} onClick={share}>
            <Share className="h-4 w-4" />
          </IslandAction>
        }
      />
      <PageBody measure className="mx-auto">
        <PageSection>
          <h1 className="text-[22px] font-bold leading-tight text-white">{tx('heading')}</h1>
          <p className="mt-1.5 text-[14px] leading-snug opacity-80">{tx('intro')}</p>
          <img
            src="/tv-app/live.webp"
            width={1280}
            height={720}
            alt={tx('shotLive')}
            className="mt-3 aspect-video w-full rounded-[10px] object-cover"
            style={CHIP_STYLE}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <a data-kit-button="primary" href={TV_APK_URL} className="inline-flex items-center gap-2">
              <Download className="h-4 w-4" />
              {tx('download')}
            </a>
            <button
              type="button"
              data-kit-button="quiet"
              onClick={() => stepsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            >
              {tx('howTo')}
            </button>
          </div>
          <p className="mt-2 text-[12px] opacity-70">{meta}</p>
        </PageSection>

        <PageSection title={tx('shortTitle')}>
          <div className="flex items-center gap-3 rounded-[10px] px-3 py-2.5" style={CHIP_STYLE}>
            <code data-tv-short-link className="min-w-0 flex-1 truncate font-mono text-[20px] font-semibold tracking-tight">
              {TV_SHORT_LINK}
            </code>
            <button
              type="button"
              data-kit-chip
              data-size="sm"
              onClick={copyLink}
              className="inline-flex shrink-0 items-center gap-1.5"
              aria-label={copied ? tx('copied') : tx('copy')}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? tx('copied') : tx('copy')}
            </button>
          </div>
          <p className="mt-2 text-[13px] leading-snug opacity-80">{tx('shortBody')}</p>
        </PageSection>

        <PageSection title={tx('stepsTitle')}>
          <div ref={stepsRef} className="scroll-mt-28">
            <PageTabs<Device>
              size="sm"
              value={device}
              onChange={setDevice}
              tabs={[
                { id: 'fire', label: tx('fireTv') },
                { id: 'google', label: tx('googleTv') },
              ]}
            />
          </div>
          <ol className="mt-3 space-y-3">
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
          <p className="mt-3 text-[12px] leading-snug opacity-70">{tx('menuNote')}</p>
        </PageSection>

        <PageSection title={tx('screensTitle')}>
          <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {shots.map(s => (
              <figure key={s.src} className="w-[85%] shrink-0 snap-start sm:w-[62%]">
                <img
                  src={s.src}
                  width={1280}
                  height={720}
                  loading="lazy"
                  alt={s.caption}
                  className="aspect-video w-full rounded-[10px] object-cover"
                  style={CHIP_STYLE}
                />
                <figcaption className="mt-1.5 text-[13px] opacity-80">{s.caption}</figcaption>
              </figure>
            ))}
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

        <PageSection title={tx('signInTitle')}>
          <p className="text-[13px] leading-snug opacity-80">{tx('signInBody')}</p>
          <Link to="/link" data-kit-button="quiet" className="mt-3 inline-flex items-center">
            {tx('signInButton')}
          </Link>
        </PageSection>

        <PageSection title={tx('faqTitle')}>
          <div className="space-y-3">
            {faq.map(({ q, a }) => (
              <div key={q}>
                <h3 className="text-[14px] font-semibold leading-snug text-white">{q}</h3>
                <p className="mt-0.5 text-[13px] leading-snug opacity-80">{a}</p>
              </div>
            ))}
          </div>
        </PageSection>

        <PageSection>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] font-semibold text-white">{tx('phoneTitle')}</p>
            <Link to="/apk" data-kit-button="quiet" className="inline-flex items-center">
              {tx('phoneButton')}
            </Link>
          </div>
        </PageSection>
      </PageBody>
    </div>
  );
}
