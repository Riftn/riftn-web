import { useTranslation as _useCopy } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, Book, Code, Rocket, Smartphone, Zap } from "lucide-react";
import ExternalLink from "@/components/ui/cut-icons/open-externally";

import { usePerformance } from '@/hooks/usePerformance';
import { getLatestPost } from '@/utils/blogUtils';
import { BlogBanner } from '@/components/blog/BlogBanner';
import { useLanguage } from '@/contexts/LanguageContext';
import { usePublicPageLocale } from '@/hooks/usePublicPageLocale';
import { DOCS_HOME } from '@/lib/article-top';
import { localizedPageUrl } from '@/lib/seo/public-locales';

// Declare the global build time variable
declare const __BUILD_TIME__: string;
const DocsHome = () => {
  const { t: _copy } = _useCopy();
  const { t, language } = useLanguage();

  // Monitor performance for this page
  usePerformance();

  // Get the latest blog post
  const latestPost = getLatestPost();
  const latestPage = usePublicPageLocale(`/guides/${latestPost?.slug || ''}`);
  const latestHref = latestPost ? new URL(localizedPageUrl(`/guides/${latestPost.slug}`, latestPage.language)) : null;
  const latestPath = latestHref ? latestHref.pathname + latestHref.search : '';
  let bannerImage = latestPost?.bannerImage;
  let bannerImageAlt = latestPost?.bannerImageAlt;
  if (latestPost) {
    if (latestPost.slug === '1-million-dollar-raise-completed') {
      bannerImage = '/media/bdd1dd4c-eb62-44e7-a205-fced995bdf9f.png';
      bannerImageAlt = t('home.bannerAltFundraise');
    } else if (latestPost.slug === 'get-ready-players-final-snapshot-for-last-chad-standing-airdrop') {
      bannerImage = '/media/6d868478-769e-4981-b285-4ca5fa215dc5.png';
      bannerImageAlt = t('home.bannerAltHelicopter');
    } else if (latestPost.slug === 'main-event-ready-last-chad-standing-full-trailer-gains-mma-promoter-attention') {
      bannerImage = '/media/b632bee7-0228-48be-b4ac-7ac0ab5e9994.png';
      bannerImageAlt = t('home.bannerAltHelmet');
    } else if (latestPost.slug === 'fresh-experience-revamped-app-feed-with-audio-replies-live-talk-spaces') {
      bannerImage = '/media/app-feed-riftn.png';
      bannerImageAlt = t('home.bannerAltAppFeed');
    } else if (latestPost.slug === 'transparency-hub-dhbscancom-launches-for-contract-activity-tracking') {
      bannerImage = '/media/3b0272d6-6cae-4b9a-a303-5fdf970d17e7.png';
      bannerImageAlt = t('home.bannerAltDhbScan');
    } else if (latestPost.slug === 'dhb-tradable-on-coinbase-soon') {
      bannerImage = '/media/c238e114-80c3-42ac-9e7a-d4617111466c.png';
      bannerImageAlt = t('home.bannerAltCoinbase');
    }
  }

  // Manual last updated date - update this when you publish changes
  const lastPublishedDate = new Date('2026-09-29T12:00:00Z'); // September 29, 2026
  // Written in the reader's language. Bundle codes use an underscore (zh_tw);
  // Intl wants a hyphen, and falls back to English for a tag it cannot use.
  const formatPublished = (date: Date) => {
    const opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
    try {
      return date.toLocaleDateString(language.replace('_', '-'), opts);
    } catch {
      return date.toLocaleDateString('en', opts);
    }
  };

  // The old token's explorer pages and contract addresses are gone: the new
  // token is not trading yet, so the docs point at its coming-soon page.
  const links = [
    { title: t('common.getStarted'), to: '/docs/overview', icon: Book },
    { title: t('common.startBuilding'), to: '/docs/quickstart', icon: Code },
    { title: _copy('tokenLaunch.title', { defaultValue: 'Token launching soon' }), to: '/docs/token/where-to-buy', icon: Zap },
    { title: _copy("copy.2b9910127168", { defaultValue: "Riftn app" }), href: 'https://riftn.com', icon: Rocket },
    { title: t('common.downloadApp'), href: 'https://play.google.com/store/apps/details?id=io.dehub.mobile&hl', icon: Smartphone },
  ];
  const row = 'flex min-h-14 items-center gap-3 py-2 text-foreground hover:opacity-80';
  return (
    <div className="space-y-10">
      <div>
        <h1 className="mb-4 text-4xl font-bold leading-tight text-foreground font-exo">{t('home.ourDocs')}</h1>
        <ul className="divide-y divide-border">
          {links.map(link => {
            const inner = <>
              <link.icon className="h-5 w-5 shrink-0" />
              <span className="min-w-0 flex-1 font-medium font-exo">{link.title}</span>
              {link.href ? <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
            </>;
            return (
              <li key={link.title}>
                {link.href
                  ? <a href={link.href} target="_blank" rel="noopener noreferrer" className={row}>{inner}</a>
                  : <Link to={link.to!} className={row}>{inner}</Link>}
              </li>
            );
          })}
        </ul>
      </div>

      {latestPost && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-foreground font-exo">{t('home.latestFromBlog')}</h2>
          <Link to={latestPath} className="block space-y-3">
            {bannerImage && (
              <BlogBanner
                src={bannerImage}
                width={1100}
                widths={DOCS_HOME.widths}
                sizes={DOCS_HOME.sizes}
                loading="eager"
                alt={latestPage.data?.h1 || bannerImageAlt || ''}
                className="rounded-xl"
              />
            )}
            <span className="block text-xl font-bold text-foreground font-exo">{latestPage.data?.h1 || latestPost.title}</span>
          </Link>
          <Link to="/docs/blog" className={row}>
            <span className="min-w-0 flex-1 font-medium font-exo">{t('common.visitOurBlog')}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        </section>
      )}

      <p className="border-t border-border pt-4 text-sm text-muted-foreground font-exo">
        {t('common.lastUpdated')}: {formatPublished(lastPublishedDate)}
      </p>
    </div>
  );
};
export default DocsHome;
