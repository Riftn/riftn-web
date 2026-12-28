import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import Download from "@/components/ui/cut-icons/download";
import ArrowLeft from "@/components/ui/cut-icons/back";

import { SEOHead } from "@/components/SEOHead";
import { SHARE_IMAGE, SITE_URL } from "@/lib/seo/route-meta";
import {
  DEHUB_APP_LINKS,
  DEHUB_APP_PAGE,
  RIFTN_APP_IDENTITY,
  dehubAppFaqLd,
  riftnStoreGuide,
} from "@/lib/dehub-app-page.js";
import riftnWordmark from "@/assets/riftn-wordmark-flat-white.png";

const PAGE_URL = `${SITE_URL}${DEHUB_APP_PAGE.path}`;

// Same nodes the edge renders for crawlers (CLOUDFLARE_WORKER_SEO.js), from the
// same module, so the two UA variants describe one entity.
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      name: DEHUB_APP_PAGE.title,
      description: DEHUB_APP_PAGE.description,
      url: PAGE_URL,
      ...RIFTN_APP_IDENTITY,
      publisher: { "@type": "Organization", name: "Riftn", url: SITE_URL },
    },
    dehubAppFaqLd(),
  ],
};

const STORES = [
  { href: DEHUB_APP_LINKS.googlePlay, labelKey: "dehubAppPage.googlePlay", noteKey: "dehubAppPage.android" },
  { href: DEHUB_APP_LINKS.appStore, labelKey: "dehubAppPage.appStore", noteKey: "dehubAppPage.iphone" },
];

/**
 * /dehub-app — the landing page for people searching for the app by name.
 * The crawler HTML renders the English in src/lib/dehub-app-page.js; this page
 * renders the same copy from the locale files (en.json is held equal to the
 * module by src/test/landing-pages-i18n.test.ts).
 */
export default function DehubAppPage() {
  const { t, i18n } = useTranslation();
  const guide = riftnStoreGuide(i18n.language);
  const intro = [t("dehubAppPage.intro1"), t("dehubAppPage.intro2")];
  const faq = DEHUB_APP_PAGE.faq.map((_, i) => ({
    q: t(`dehubAppPage.faq.q${i + 1}`),
    a: t(`dehubAppPage.faq.a${i + 1}`),
  }));

  return (
    <div data-glass-page className="relative min-h-[100dvh] w-full bg-black text-white">
      <SEOHead
        title={t("dehubAppPage.seoTitle")}
        description={t("dehubAppPage.seoDescription")}
        url={PAGE_URL}
        image={SHARE_IMAGE}
        jsonLd={JSON_LD}
      />

      <Link
        to="/"
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 text-sm text-white/80 transition-colors hover:text-white sm:left-6 sm:top-6 sm:text-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        Riftn
      </Link>

      <main data-scene-stack className="mx-auto max-w-2xl px-3 pb-20 pt-16 sm:px-5 sm:pt-24">
        <div data-scene-pane="roomy" className="px-2 sm:px-0">
        <img src={riftnWordmark} alt="Riftn" width={27} height={8} className="h-7 w-auto object-contain opacity-90" />

        <h1 className="mt-8 text-4xl font-semibold leading-tight tracking-[-0.04em] sm:text-5xl">
          {t("dehubAppPage.heading")}
        </h1>

        <p className="mt-5 text-base leading-relaxed text-white/85">{guide.lookup}</p>

        <h2 className="mt-10 text-xl font-semibold tracking-tight">{t("dehubAppPage.downloadTitle")}</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {STORES.map((s) => (
            <a
              key={s.href}
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 px-5 py-4 font-bold backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/20"
            >
              <Download className="h-5 w-5 shrink-0" />
              <span className="flex flex-col">
                <span>{t(s.labelKey)}</span>
                <span className="text-xs font-normal text-white/70">{t(s.noteKey)}</span>
              </span>
            </a>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link to="/" className="text-white/70 underline underline-offset-4 hover:text-white">
            {t("dehubAppPage.openInBrowser")}
          </Link>
          <Link to="/apk" className="text-white/70 underline underline-offset-4 hover:text-white">
            {t("dehubAppPage.downloadApk")}
          </Link>
        </div>

        </div>

        <section data-scene-pane="roomy" className="mt-10 px-2 sm:px-0">
          <h2 className="text-xl font-semibold tracking-tight">{guide.question}</h2>
          <p className="mt-3 text-base leading-relaxed text-white/75">{guide.answer}</p>
          {intro.map((p) => (
            <p key={p} className="mt-5 text-base leading-relaxed text-white/75">
              {p}
            </p>
          ))}
        </section>

        <section data-scene-pane="roomy" className="mt-10 px-2 sm:px-0">
        <h2 className="text-xl font-semibold tracking-tight">{t("dehubAppPage.faqTitle")}</h2>
        <div className="mt-2 divide-y divide-white/10">
          {faq.map(({ q, a }, i) => (
            <div key={i} className="py-5">
              <h3 className="font-semibold">{q}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/65">{a}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-sm leading-relaxed text-white/60">
          <Trans
            i18nKey="dehubAppPage.learnMore"
            components={{
              guide: <Link to="/guides/what-is-dehub" className="underline underline-offset-4 hover:text-white" />,
            }}
          />
        </p>
        </section>
      </main>
    </div>
  );
}
