import { searchDocument } from '../../server/search-copy.js';
import { localizedGuideRedirect } from '@/lib/blog-redirects.js';
import { jobsDirectoryCopy, localizePageJsonLd, localizePublicChrome, localizeStructuredData } from '../../server/public-page-locales.js';
/**
 * dehub.io had 110 UI locales and one indexable language: every page said
 * lang="en", nothing carried hreflang, and there was no localised URL. The
 * worker then served ?hl=<code> in 44–83 languages per route with only the
 * head translated — about 1,100 English-bodied duplicates. These pin the
 * shape that replaced it: a language is served only where the page is
 * translated through and through, every variant self-canonical and naming
 * all the others plus x-default, every other ?hl= 301s to the bare page, a
 * noindex page carries no cluster, and each page declares its language in
 * <html lang>, dir and og:locale.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const WORKER = readFileSync(resolve(ROOT, 'CLOUDFLARE_WORKER_SEO.js'), 'utf8');
const I18N_INDEX = readFileSync(resolve(ROOT, 'src/i18n/index.ts'), 'utf8');

function decl(signature: string): string {
  const start = WORKER.indexOf(signature);
  expect(start, signature).toBeGreaterThan(-1);
  return WORKER.slice(start, WORKER.indexOf('\n}\n', start) + 2);
}
function constant(name: string): string {
  const line = WORKER.match(new RegExp(`^const ${name} = .*$`, 'm'));
  expect(line, name).not.toBeNull();
  return line![0];
}

type Row = { title: string; description: string; h1?: string; body?: string; lede?: string; asset?: string; readerOnly?: boolean };
type Table = Record<string, Record<string, Row>>;
const api = new Function('jobsDirectoryCopy', 'localizePublicChrome', 'localizeStructuredData', `
  ${constant('APP_URL')}
  ${constant('OG_LOCALE')}
  ${constant('OG_LOCALES')}
  ${constant('RTL_LOCALES')}
  ${constant('NOINDEX_META')}
  ${decl('function escHtml(s = \'\') {')}
  ${decl('function requestedLocale(url) {')}
  ${decl('function localizedUrl(route, lang) {')}
  ${decl('function servedLocales(route, table) {')}
  ${decl('function hreflangLinks(route, table) {')}
  ${decl('function unservedLocaleRedirect(url, route, table) {')}
  ${decl('function ogLocale(lang) {')}
  ${decl('function ogLocaleTag(locale = OG_LOCALE) {')}
  ${decl('function withOgLocale(html, lang, langs) {')}
  ${decl('function jsonLdText(s) {')}
  ${decl('function localizePage(html, route, hl, table) {')}
  ${constant('HOME_CRUMB')}
  ${constant('APP_ESCAPE_PARAM')}
  ${decl('function jsonLdScript(value) {')}
  ${decl('function breadcrumbLd(trail) {')}
  ${decl('function breadcrumbScript(trail) {')}
  ${decl('function twitterTextTags(title, description) {')}
  ${decl('function appHref(url) {')}
  ${decl('function truncate(text, max) {')}
  ${decl('function buildMarketingHtml(key, meta) {')}
  ${decl('function injectBeforeCta(html, sectionHtml) {')}
  ${decl('function careersListHtml(')}
  const ORG_JSONLD = { name: 'Riftn' };
  const absolutize = url => url;
  const primaryNavHtml = () => '';
  const shareMetaTags = () => '';
  function jobsHtml(meta, lang) {
    const companies = [{ name: 'A & B', slug: 'a-b', openRoles: 2 }];
    return injectBeforeCta(buildMarketingHtml('jobs', meta), careersListHtml(companies, lang));
  }
  return { jobsHtml, careersListHtml, requestedLocale, localizedUrl, servedLocales, hreflangLinks, unservedLocaleRedirect, localizePage };
`)(jobsDirectoryCopy, localizePublicChrome, localizeStructuredData) as {
  careersListHtml: (companies?: unknown[], lang?: string) => string;
  jobsHtml: (meta: Row & { heading?: string }, lang: string) => string;
  requestedLocale: (url: URL) => string;
  localizedUrl: (route: string, lang: string) => string;
  servedLocales: (route: string, table: Table) => string[];
  hreflangLinks: (route: string, table: Table) => string;
  unservedLocaleRedirect: (url: URL, route: string, table: Table) => string | null;
  localizePage: (html: string, route: string, hl: string, table: Table) => string;
};

const EN_TITLE = 'Live TV — Free Channels From Around the World';
const TABLE: Table = {
  '/tv': {
    en: { title: EN_TITLE, description: 'Watch free live TV channels on Riftn.' },
    de: {
      title: 'Live TV — Kostenlose Kanäle aus der ganzen Welt',
      description: 'Kostenlose Live-TV-Kanäle auf Riftn ansehen.',
      h1: 'Riftn TV auf Deutsch',
      body: '<p>Deutscher Text über Riftn TV.</p>',
    },
    es: {
      title: 'TV en vivo — Canales gratis de todo el mundo',
      description: 'Mira canales de TV en vivo gratis en Riftn — "sin suscripción".',
      h1: 'Riftn TV',
      body: '<p>Texto en español.</p>',
    },
    ar: {
      title: 'بث تلفزيوني مباشر',
      description: 'قنوات مجانية على Riftn.',
      h1: 'Riftn TV',
      body: '<p>نص عربي.</p>',
    },
    // A head with no body is the English page again: not served.
    fr: { title: 'Télévision en direct', description: 'Chaînes gratuites.' },
    // A "translation" that is the English title: not served.
    nl: { title: EN_TITLE, description: 'Gratis kanalen.', h1: 'Riftn TV', body: '<p>Nederlandse tekst.</p>' },
  },
  '/events': {
    en: { title: 'Events on Riftn', description: 'Community events.' },
    de: { title: 'Veranstaltungen auf Riftn', description: 'Community-Events.', h1: 'Events', body: '<p>Text.</p>' },
  },
};

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${EN_TITLE}</title>
<meta name="description" content="Watch free live TV channels on Riftn.">
<link rel="canonical" href="https://riftn.com/tv">
<meta property="og:url" content="https://riftn.com/tv">
<meta property="og:title" content="${EN_TITLE}">
<meta property="og:description" content="Watch free live TV channels on Riftn.">
<meta name="twitter:title" content="${EN_TITLE}">
<meta name="twitter:description" content="Watch free live TV channels on Riftn.">
<script type="application/ld+json">{"@type":"WebPage","name":"${EN_TITLE}","description":"Watch free live TV channels on Riftn.","url":"https://riftn.com/tv"}</script>
</head>
<body>
<p><a href="https://riftn.com/">Riftn</a> › Riftn TV</p>
<h1>Riftn TV</h1>
<!--hl-body--><p>English body copy.</p><!--/hl-body-->
<nav><a href="https://riftn.com/explore">Explore</a></nav>
</body>
</html>`;

const noindexPage = page.replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<meta name="robots" content="noindex, follow">');

const value = (html: string, re: RegExp) => html.match(re)![1];

describe('the request', () => {
  it('accepts two lowercase letters and nothing else', () => {
    expect(api.requestedLocale(new URL('https://riftn.com/tv?hl=de'))).toBe('de');
    expect(api.requestedLocale(new URL('https://riftn.com/tv?hl=DE'))).toBe('de');
    expect(api.requestedLocale(new URL('https://riftn.com/tv?hl=acm'))).toBe('');
    expect(api.requestedLocale(new URL('https://riftn.com/tv?hl=<script>'))).toBe('');
    expect(api.requestedLocale(new URL('https://riftn.com/tv'))).toBe('');
  });
});

describe('which languages a route is served in', () => {
  it('only those with a translated title AND a translated body', () => {
    expect(api.servedLocales('/tv', TABLE)).toEqual(['ar', 'de', 'es']);
  });

  it('drops a locale whose "translated" title is the English one', () => {
    expect(api.servedLocales('/tv', TABLE)).not.toContain('nl');
  });

  it('is nothing for a route the table does not have', () => {
    expect(api.servedLocales('/pricing', TABLE)).toEqual([]);
  });
});

describe('the cluster', () => {
  it('names every served language, English as the bare URL, and x-default', () => {
    const links = api.hreflangLinks('/tv', TABLE);
    expect(links).toContain('<link rel="alternate" hreflang="en" href="https://riftn.com/tv">');
    expect(links).toContain('<link rel="alternate" hreflang="de" href="https://riftn.com/tv?hl=de">');
    expect(links).toContain('<link rel="alternate" hreflang="es" href="https://riftn.com/tv?hl=es">');
    expect(links).toContain('<link rel="alternate" hreflang="ar" href="https://riftn.com/tv?hl=ar">');
    expect(links).toContain('<link rel="alternate" hreflang="x-default" href="https://riftn.com/tv">');
    expect(links).not.toContain('hreflang="fr"');
    expect(links).not.toContain('hreflang="nl"');
    expect(links.match(/rel="alternate"/g)!.length).toBe(5);
  });

  it('is empty for a route with no translations', () => {
    expect(api.hreflangLinks('/pricing', TABLE)).toBe('');
  });
});

describe('?hl= that is not a served page', () => {
  const redirect = (u: string) => api.unservedLocaleRedirect(new URL(u), '/tv', TABLE);

  it('lets a served language through', () => {
    expect(redirect('https://riftn.com/tv?hl=de')).toBeNull();
    expect(redirect('https://riftn.com/tv?hl=AR')).toBeNull();
    expect(redirect('https://riftn.com/tv')).toBeNull();
  });

  it('301s every other language, hl=en and junk to the bare URL', () => {
    for (const hl of ['en', 'fr', 'nl', 'ja', 'acm', '']) {
      expect(redirect(`https://riftn.com/tv?hl=${hl}`), hl).toBe('https://riftn.com/tv');
    }
    expect(api.unservedLocaleRedirect(new URL('https://riftn.com/?hl=zz'), '/', TABLE)).toBe('https://riftn.com/');
  });

  it('keeps a translated noindex page available and redirects unsupported languages', () => {
    expect(api.unservedLocaleRedirect(new URL('https://riftn.com/events?hl=de'), '/events', TABLE)).toBeNull();
    expect(redirect('https://riftn.com/tv?hl=fr')).toBe('https://riftn.com/tv');
  });
});

describe('jobs directory metadata', () => {
  it('keeps the Riftn employer link when no other companies load', () => {
    const doc = new DOMParser().parseFromString(api.careersListHtml(), 'text/html');
    expect(doc.querySelectorAll('a')).toHaveLength(1);
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('https://riftn.com/careers/riftn');
    expect(doc.querySelector('a')?.textContent).toBe('Careers at Riftn');
  });

  it.each(['en', 'ar', 'es', 'fr', 'nl', 'tr'])('serves directory metadata on the first /jobs response in %s', lang => {
    const { careers } = JSON.parse(readFileSync(resolve(__dirname, `../i18n/locales/${lang}.json`), 'utf8'));
    const table = JSON.parse(readFileSync(resolve(ROOT, 'public/seo-i18n.json'), 'utf8')) as Table;
    const jobs = table['/jobs'];
    const { asset } = jobs[lang];
    if (asset) jobs[lang] = JSON.parse(readFileSync(resolve(ROOT, 'public' + asset), 'utf8'));
    const canonical = 'https://riftn.com/jobs' + (lang === 'en' ? '' : `?hl=${lang}`);
    const html = api.jobsHtml({ ...jobs.en, heading: jobs.en.h1 }, lang);
    const localized = api.localizePage(html, '/jobs', api.requestedLocale(new URL(canonical)), table);
    const result = searchDocument(localized, '/jobs', lang, '', '', false, true);
    const doc = new DOMParser().parseFromString(result, 'text/html');
    const description = `${careers.pageSubtitle}. ${careers.interviewsOnVideo} ${careers.hiringLine}`;
    expect(doc.documentElement.lang).toBe(lang);
    expect(doc.querySelector('h1')?.textContent).toBe(careers.pageTitle);
    expect(doc.querySelector('body > p')?.textContent).toBe(`Riftn › ${careers.pageTitle}`);
    expect(doc.querySelector('body')?.textContent).toContain(description);
    expect(doc.querySelector('.dh-cta')?.textContent).toBe(careers.seeRoles);
    expect(doc.querySelector('h2')?.textContent).toBe(careers.companiesHiring);
    expect(doc.body.textContent).toContain(careers.interviewBody);
    expect(doc.body.textContent).toContain(careers.openRoles.replace('{{total}}', '2'));
    for (const [slug, name] of [['riftn', 'Riftn'], ['a-b', 'A & B']]) {
      expect(doc.querySelector(`a[href="https://riftn.com/careers/${slug}"]`)?.textContent)
        .toBe(careers.careersAt.replace('{{company}}', name));
    }
    const nodes = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'), el => JSON.parse(el.textContent!));
    const schema = nodes.find(node => node['@type'] === 'WebPage');
    expect(schema).toMatchObject({ name: careers.pageTitle, description, url: canonical, isPartOf: { name: 'Riftn' } });
    const crumbs = nodes.find(node => node['@type'] === 'BreadcrumbList');
    expect(crumbs.itemListElement[1]).toMatchObject({ name: careers.pageTitle, item: canonical });
    if (asset) {
      const hydrated = localizePageJsonLd({ ...schema, url: 'https://riftn.com/jobs' }, '/jobs', lang, jobs[lang]);
      expect(hydrated).toMatchObject({ name: careers.pageTitle, description, url: canonical });
    }
    expect(doc.title).toContain(careers.pageTitle);
    expect(doc.title).toContain(careers.pageSubtitle);
    expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(canonical);
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(description);
    for (const [attr, prefix] of [['property', 'og'], ['name', 'twitter']]) {
      expect(doc.querySelector(`meta[${attr}="${prefix}:title"]`)?.getAttribute('content')).toBe(doc.title);
      expect(doc.querySelector(`meta[${attr}="${prefix}:description"]`)?.getAttribute('content')).toBe(description);
    }
  });
});

describe('the bare page', () => {
  const out = api.localizePage(page, '/tv', '', TABLE);

  it('gains the cluster and keeps everything else, including its canonical', () => {
    expect(out).toContain('hreflang="x-default"');
    expect(out).toContain('hreflang="de"');
    expect(value(out, /<link rel="canonical" href="([^"]*)">/)).toBe('https://riftn.com/tv');
    expect(value(out, /<title>([^<]*)<\/title>/)).toBe(EN_TITLE);
    expect(out).toContain('<html lang="en"');
    expect(out).toContain('<p>English body copy.</p>');
  });

  it('says en_US in og:locale and lists the served languages as alternates', () => {
    expect(value(out, /property="og:locale" content="([^"]*)"/)).toBe('en_US');
    const alternates = [...out.matchAll(/property="og:locale:alternate" content="([^"]*)"/g)].map((m) => m[1]);
    expect(alternates.sort()).toEqual(['ar_AR', 'de_DE', 'es_ES']);
  });

  it('is untouched when the route has no translations', () => {
    expect(api.localizePage(page, '/pricing', 'de', TABLE)).toBe(page);
  });

  it('treats hl=en and an unserved hl as the bare page', () => {
    expect(api.localizePage(page, '/tv', 'en', TABLE)).toBe(out);
    expect(api.localizePage(page, '/tv', 'fr', TABLE)).toBe(out);
    expect(api.localizePage(page, '/tv', 'nl', TABLE)).toBe(out);
  });

  it('rewrites an og:locale the page already has instead of adding a second', () => {
    const withLocale = page.replace('</head>', '<meta property="og:locale" content="en_US">\n</head>');
    const twice = api.localizePage(withLocale, '/tv', 'de', TABLE);
    expect(twice.match(/property="og:locale"/g)!.length).toBe(1);
    expect(value(twice, /property="og:locale" content="([^"]*)"/)).toBe('de_DE');
  });
});

describe('a noindex page', () => {
  it('keeps the bare page untouched and translates a requested page without hreflang', () => {
    expect(api.localizePage(noindexPage, '/tv', '', TABLE)).toBe(noindexPage);
    const localized = api.localizePage(noindexPage, '/tv', 'de', TABLE);
    expect(localized).toContain('<meta name="robots" content="noindex, follow">');
    expect(localized).toContain('<html lang="de">');
    expect(localized).toContain('Deutscher Text über Riftn TV.');
    expect(localized).not.toContain('hreflang=');
  });
});

describe('a translation kept for readers only', () => {
  const table: Table = { '/tv': { ...TABLE['/tv'], de: { ...TABLE['/tv'].de, readerOnly: true } } };
  const indexable = noindexPage.replace('noindex, follow', 'index, follow, max-image-preview:large');

  it('still opens, asks search engines to leave it out, and names no siblings', () => {
    const url = new URL('https://riftn.com/tv?hl=de');
    expect(api.unservedLocaleRedirect(url, '/tv', table)).toBeNull();
    const out = api.localizePage(indexable, '/tv', 'de', table);
    expect(out).toContain('<meta name="robots" content="noindex, follow">');
    expect(out).toContain('Deutscher Text über Riftn TV.');
    expect(out).not.toContain('hreflang=');
  });

  it('leaves the English page and the other languages in search, without naming it', () => {
    for (const lang of ['', 'es']) {
      const out = api.localizePage(indexable, '/tv', lang, table);
      expect(out).toContain('<meta name="robots" content="index, follow, max-image-preview:large">');
      expect(out).toContain('hreflang="es"');
      expect(out).not.toContain('hreflang="de"');
    }
  });
});

describe('a translated page', () => {
  const out = api.localizePage(page, '/tv', 'de', TABLE);

  it('swaps the title and description in every tag that carries them', () => {
    expect(value(out, /<title>([^<]*)<\/title>/)).toBe('Live TV — Kostenlose Kanäle aus der ganzen Welt');
    expect(value(out, /property="og:title" content="([^"]*)"/)).toBe('Live TV — Kostenlose Kanäle aus der ganzen Welt');
    expect(value(out, /name="twitter:title" content="([^"]*)"/)).toBe('Live TV — Kostenlose Kanäle aus der ganzen Welt');
    expect(value(out, /name="description" content="([^"]*)"/)).toBe('Kostenlose Live-TV-Kanäle auf Riftn ansehen.');
    expect(value(out, /property="og:description" content="([^"]*)"/)).toBe('Kostenlose Live-TV-Kanäle auf Riftn ansehen.');
  });

  it('translates the heading, the breadcrumb and the body, not just the head', () => {
    expect(out).toContain('<h1>Riftn TV auf Deutsch</h1>');
    expect(out).toContain('› Riftn TV auf Deutsch</p>');
    expect(out).toContain('<!--hl-body--><p>Deutscher Text über Riftn TV.</p><!--/hl-body-->');
    expect(out).not.toContain('English body copy');
  });

  it('names the page in its own language in JSON-LD', () => {
    const ld = JSON.parse(value(out, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/));
    expect(ld.name).toBe('Live TV — Kostenlose Kanäle aus der ganzen Welt');
    expect(ld.description).toBe('Kostenlose Live-TV-Kanäle auf Riftn ansehen.');
  });

  it('declares its language, og:locale and is canonical to its own URL', () => {
    expect(out).toContain('<html lang="de">');
    expect(value(out, /property="og:locale" content="([^"]*)"/)).toBe('de_DE');
    expect(out).toContain('<meta property="og:locale:alternate" content="en_US">');
    expect(value(out, /<link rel="canonical" href="([^"]*)">/)).toBe('https://riftn.com/tv?hl=de');
    expect(value(out, /property="og:url" content="([^"]*)"/)).toBe('https://riftn.com/tv?hl=de');
  });

  it('writes the direction too for a right-to-left language', () => {
    expect(api.localizePage(page, '/tv', 'ar', TABLE)).toContain('<html lang="ar" dir="rtl">');
  });

  it('still names every sibling, so the cluster is reciprocal', () => {
    expect(out).toContain('hreflang="es" href="https://riftn.com/tv?hl=es"');
    expect(out).toContain('hreflang="en" href="https://riftn.com/tv"');
    expect(out).toContain('hreflang="x-default" href="https://riftn.com/tv"');
  });

  it('escapes what it writes into attributes', () => {
    const es = api.localizePage(page, '/tv', 'es', TABLE);
    expect(value(es, /name="description" content="([^"]*)"/)).toContain('&quot;sin suscripción&quot;');
  });

  it('swaps the opening paragraph when the page names a lede', () => {
    const table: Table = { '/': { en: { title: 'Home', description: 'd' }, de: { title: 'Startseite', description: 'd', h1: 'Startseite', body: '<p>b</p>', lede: 'Einleitung.' } } };
    const home = '<html lang="en"><head><title>Home</title></head><body><h1>Home</h1>\n  <p>English lede.</p><!--hl-body--><p>x</p><!--/hl-body--></body></html>';
    const de = api.localizePage(home, '/', 'de', table);
    expect(de).toContain('<h1>Startseite</h1>\n  <p>Einleitung.</p>');
    expect(de).not.toContain('English lede');
  });
});

describe('wiring', () => {
  it('runs on the marketing pages, reads the table through ASSETS, and 301s unserved hl', () => {
    expect(WORKER).toContain('const localeRedirect = unservedLocaleRedirect(url, `/${sectionKey}`, table);');
    expect(WORKER).toContain('html = localizePage(html, route, lang,');
    expect(WORKER).toContain("env.ASSETS.fetch(new URL('/seo-i18n.json', requestUrl)");
  });

  /**
   * The homepage and the docs index carry the site's hardest keywords and
   * render outside the marketing branch, so each is wired on its own.
   */
  it('runs on the homepage and the docs index too', () => {
    expect(WORKER).toContain("const localeRedirect = unservedLocaleRedirect(url, '/', table);");
    expect(WORKER).toContain("const route = canonicalizePath(pathname)");
    expect(WORKER).toContain("const localeRedirect = unservedLocaleRedirect(url, '/docs', table);");
    expect(WORKER).toContain('const page = { ...row, ...await asset.json() };');
    expect((WORKER.match(/if \(localeRedirect\) return redirect301\(localeRedirect\);/g) || []).length).toBe(3);
  });

  it('marks the translatable body in every page builder that localizePage runs on', () => {
    expect(decl('function buildMarketingHtml(key, meta) {')).toContain('<!--hl-body-->${meta.bodyHtml');
    expect(decl('function buildDocsIndexHtml() {')).toContain('<!--hl-body--><ul');
    const intro = WORKER.slice(WORKER.indexOf('const HOME_INTRO_HTML'), WORKER.indexOf('</section>`;', WORKER.indexOf('const HOME_INTRO_HTML')));
    expect(intro).toContain('<!--hl-body-->');
    expect(intro).toContain('<!--/hl-body-->');
  });

  it('has a fully translated page to serve for the homepage and the docs', () => {
    const table = JSON.parse(readFileSync(resolve(ROOT, 'public/seo-i18n.json'), 'utf8')) as Table;
    for (const route of ['/', '/docs']) {
      expect(api.servedLocales(route, table), route).toEqual(expect.arrayContaining(['ar', 'es', 'fr', 'nl', 'tr']));
      expect(table[route].es.title).toContain('Riftn');
      expect(JSON.parse(readFileSync(resolve(ROOT, 'public' + table[route].es.asset), 'utf8')).body).toContain('<a href="https://riftn.com/docs');
    }
    expect(JSON.parse(readFileSync(resolve(ROOT, 'public' + table['/'].es.asset), 'utf8')).lede).toBeTruthy();
    for (const lang of ['ar', 'es', 'fr', 'nl', 'tr']) {
      const home = JSON.parse(readFileSync(resolve(ROOT, 'public' + table['/'][lang].asset), 'utf8'));
      expect(home.body).toContain('aria-label=');
      expect(home.body).not.toContain('aria-label="Learn more about Riftn"');
    }
  });

  it('keeps noindex hubs out of the language cluster while serving translations', () => {
    const table = JSON.parse(readFileSync(resolve(ROOT, 'public/seo-i18n.json'), 'utf8')) as Table;
    expect(WORKER).toContain('if (resp.status === 200) {');
    for (const route of ['/events', '/launchpad']) {
      expect(api.servedLocales(route, table)).toEqual(['ar', 'es', 'fr', 'nl', 'tr']);
      expect(api.unservedLocaleRedirect(new URL(`https://riftn.com${route}?hl=es`), route, table)).toBeNull();
    }
  });

  it('the app honours ?hl= on arrival without saving it as the preference', () => {
    expect(I18N_INDEX).toContain("get('hl')");
    expect(I18N_INDEX).toContain('const defaultLang = urlLang || deviceLang;');
    expect(I18N_INDEX).not.toContain('localStorage.setItem(STORAGE_KEY, urlLang)');
    expect(I18N_INDEX).toContain('const deviceLang = savedLang || browserLang;');
  });
});

describe('Brazilian Portuguese guide consolidation', () => {
  const oldSlug = 'redes-sociais-descentralizadas-2026';
  const route = '/guides/best-decentralised-social-media-platforms-2026';
  const target = 'https://riftn.com' + route + '?hl=pt';

  it('preserves an explicit language and gives old bare links a Portuguese destination', () => {
    expect(localizedGuideRedirect(oldSlug, '?ref=community')).toBe(route + '?ref=community&hl=pt');
    expect(localizedGuideRedirect(oldSlug, '?hl=es')).toBe(route + '?hl=es');
    expect(localizedGuideRedirect('__proto__', '')).toBeNull();
  });

  it('serves Portuguese copy and metadata at the self-canonical target', () => {
    const table = JSON.parse(readFileSync(resolve(ROOT, 'public/seo-i18n.json'), 'utf8'));
    const asset = JSON.parse(readFileSync(resolve(ROOT, 'public' + table[route].pt.asset), 'utf8'));
    const html = api.localizePage(page, route, 'pt', { [route]: { ...table[route], pt: asset } });
    expect(html).toContain('<html lang="pt">');
    expect(html).toContain('<link rel="canonical" href="' + target + '">');
    expect(html).toContain('hreflang="pt" href="' + target + '"');
    expect(html).toContain('Uma rede social descentralizada');
    expect(table['/guides/' + oldSlug]).toBeUndefined();
  });
});
