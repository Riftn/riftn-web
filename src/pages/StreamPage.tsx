import { Link, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import ArrowLeft from "@/components/ui/cut-icons/back";
import Plus from "@/components/ui/cut-icons/add";
import Live from "@/components/ui/cut-icons/live";
import Migrate from "@/components/ui/cut-icons/migrate";
import Affiliate from "@/components/ui/cut-icons/affiliate";

import { SEOHead } from "@/components/SEOHead";
import { useAuth } from "@/contexts/AuthContext";
import { SITE_URL } from "@/lib/seo/route-meta";
import { STREAM_LINKS, STREAM_PAGE, streamFaqLd } from "@/lib/streamer-page.js";
import riftnWordmark from "@/assets/riftn-wordmark-flat-white.png";

const PAGE_URL = `${SITE_URL}${STREAM_PAGE.path}`;
// Shares the creators card, as the edge does for crawlers (`og: 'creators'`).
const OG_IMAGE = `${SITE_URL}/og/creators.jpg`;
const appPath = (url: string) => url.slice(SITE_URL.length);

// Same nodes the edge renders for crawlers (CLOUDFLARE_WORKER_SEO.js), from the
// same module, so the two UA variants describe one page.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: STREAM_PAGE.title,
      description: STREAM_PAGE.description,
      url: PAGE_URL,
      publisher: { "@type": "Organization", name: "Riftn", url: SITE_URL },
    },
    streamFaqLd(),
  ],
};

/**
 * /stream — why live streamers should move to Riftn, and the three ways in.
 * The crawler HTML renders the English in src/lib/streamer-page.js; this page
 * renders the same copy from the locale files (en.json is held equal to the
 * module by src/test/landing-pages-i18n.test.ts).
 * Affiliates link here as /r/<CODE>?to=/stream, so the visit is already
 * attributed by the time this page paints.
 */
export default function StreamPage() {
  const { t, i18n } = useTranslation();
  const { isAuthenticated, openLoginModal } = useAuth();
  const navigate = useNavigate();

  // Signing up happens in the sheet over this page; once signed in, going
  // live starts from the composer in the app.
  const startStreaming = () => (isAuthenticated ? navigate(appPath(STREAM_LINKS.start)) : openLoginModal());

  // The first two figures are numbers; the third reads as words.
  const proof = STREAM_PAGE.proof.map(({ value }, i) => ({
    value: i === 2 ? t("streamPage.proof.value3") : value,
    label: t(`streamPage.proof.label${i + 1}`),
  }));
  const reasons = STREAM_PAGE.reasons.map((_, i) => ({
    title: t(`streamPage.reasons.title${i + 1}`),
    body: t(`streamPage.reasons.body${i + 1}`),
  }));
  const faq = STREAM_PAGE.faq.map((_, i) => ({
    q: t(`streamPage.faq.q${i + 1}`),
    a: t(`streamPage.faq.a${i + 1}`),
  }));

  return (
    <div data-glass-page className="relative min-h-[100dvh] w-full bg-black text-white">
      <SEOHead
        title={t("streamPage.seoTitle")}
        description={t("streamPage.seoDescription")}
        url={PAGE_URL}
        image={OG_IMAGE}
        jsonLd={JSON_LD}
      />

      <Link
        to="/"
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 text-xs text-white/50 transition-colors hover:text-white sm:left-6 sm:top-6 sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        Riftn
      </Link>

      <main className="mx-auto flex max-w-3xl flex-col px-5 pb-20 pt-20 sm:pt-24">
        <img src={riftnWordmark} alt="Riftn" className="h-7 w-auto self-start object-contain opacity-90" />

        <section data-scene-pane className="mt-8">
          <h1 className="text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-5xl">
            {t("streamPage.heading")}
          </h1>
          {i18n.resolvedLanguage?.startsWith("en") ? (
            <div className="mt-4 max-w-2xl text-left text-sm leading-relaxed text-white/80">
              <ol className="list-decimal pl-5">
                {STREAM_PAGE.setup.map((step) => <li key={step}>{step}</li>)}
              </ol>
              <Link className="mt-2 inline-block underline underline-offset-4" to="/guides/how-to-stream-on-riftn">{STREAM_PAGE.setupLabel}</Link>
            </div>
          ) : (
            <p className="mt-4 text-sm text-white/80">{t("streamPage.howToStart")}</p>
          )}

          <div className="mt-6 grid gap-2 sm:flex sm:flex-wrap">
            <button type="button" data-kit-button="primary" onClick={startStreaming} className="gap-2">
              <Live className="h-4 w-4" />
              {t("streamPage.startStreaming")}
            </button>
            <Link to={appPath(STREAM_LINKS.migrate)} data-kit-button="quiet" className="gap-2">
              <Migrate className="h-4 w-4" />
              {t("streamPage.importYoutube")}
            </Link>
            <Link to={appPath(STREAM_LINKS.affiliate)} data-kit-button="quiet" className="gap-2">
              <Affiliate className="h-4 w-4" />
              {t("streamPage.inviteLink")}
            </Link>
          </div>

          {/* Keyed by place: the words are blank until their language file is in,
              and three rows sharing one key drew the first two again. */}
          <ul className="mt-8 grid grid-cols-3 gap-3 sm:gap-5">
            {proof.map(({ value, label }, i) => (
              <li key={i}>
                <p className="text-lg font-semibold tracking-[-0.02em] sm:text-2xl">{value}</p>
                <p className="mt-1 text-xs leading-relaxed text-white/70 sm:text-sm">{label}</p>
              </li>
            ))}
          </ul>
        </section>

        <section data-scene-pane className="mt-10">
          <h2 className="text-xl font-semibold tracking-tight">{t("streamPage.whyTitle")}</h2>
          <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {reasons.map(({ title, body }, i) => (
              <div key={i}>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-white/70">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section data-scene-pane className="mt-10">
          <h2 className="text-xl font-semibold tracking-tight">{t("streamPage.faqTitle")}</h2>
          <div className="mt-2 divide-y divide-white/10">
            {faq.map(({ q, a }, i) => (
              <details key={i} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 marker:content-none [&::-webkit-details-marker]:hidden">
                  <h3 className="font-semibold">{q}</h3>
                  <Plus aria-hidden="true" className="h-5 w-5 shrink-0 text-white/50 transition-transform group-open:rotate-45" />
                </summary>
                <p className="pb-4 text-sm leading-relaxed text-white/70">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-6 text-sm leading-relaxed text-white/70">
            <Trans
              i18nKey="streamPage.moreGuides"
              components={{
                tiktok: <Link to={appPath(STREAM_LINKS.tiktokGuide)} className="underline underline-offset-4 hover:text-white" />,
                live: <Link to={appPath(STREAM_LINKS.liveGuide)} className="underline underline-offset-4 hover:text-white" />,
              }}
            />
          </p>
        </section>
      </main>
    </div>
  );
}
