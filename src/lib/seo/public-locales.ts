import manifest from '@/i18n/public-locales.json';
import { canonicalPath, SITE_URL } from './route-meta';
import { localeDocumentPath } from './locale-routes.js';

export interface PublicPageLocale {
  title: string;
  description: string;
  h1: string;
  body: string;
  md?: string;
  lede?: string;
}

export const publicLocaleVersion = manifest.version;
export function publicPagePath(pathname: string): string {
  return canonicalPath(pathname).replace(/^\/docs\/blog\//, '/guides/');
}
export function publicPageLanguages(pathname: string): string[] {
  return (manifest.routes as Record<string, string[]>)[publicPagePath(pathname)] || [];
}
export function localizedPageUrl(pathname: string, lang: string): string {
  const route = publicPagePath(pathname);
  return `${SITE_URL}${route}${lang !== 'en' && publicPageLanguages(route).includes(lang) ? `?hl=${lang}` : ''}`;
}
export function publicPageAsset(pathname: string, lang: string): string | null {
  const route = publicPagePath(pathname);
  if (!publicPageLanguages(route).includes(lang)) return null;
  const id = localeDocumentPath(route);
  return `/locale-pages/${manifest.version}/${lang}/${id === '/' ? 'index' : id.slice(1)}.json`;
}
export function writeLanguageAlternates(pathname: string, lang: string, indexable: boolean): void {
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach(node => node.remove());
  document.head.querySelectorAll('meta[property="og:locale:alternate"]').forEach(node => node.remove());
  const languages = indexable ? publicPageLanguages(pathname) : [];
  const territory: Record<string, string> = { en: 'en_US', ar: 'ar_AR', es: 'es_ES', fr: 'fr_FR', nl: 'nl_NL', tr: 'tr_TR', de: 'de_DE', ha: 'ha_NG', hi: 'hi_IN', id: 'id_ID', it: 'it_IT', ja: 'ja_JP', ko: 'ko_KR', pl: 'pl_PL', pt: 'pt_BR', ru: 'ru_RU', th: 'th_TH', tl: 'tl_PH', vi: 'vi_VN', zh: 'zh_CN', zh_tw: 'zh_TW' };
  let locale = document.head.querySelector<HTMLMetaElement>('meta[property="og:locale"]');
  if (!locale) { locale = document.createElement('meta'); locale.setAttribute('property', 'og:locale'); document.head.appendChild(locale); }
  const ogLocale = (code: string) => territory[code] || code + '_' + new Intl.Locale(code).maximize().region;
  locale.content = /^(?:[a-z]{2}|zh_tw)$/.test(lang) ? ogLocale(lang) : lang;
  if (!languages.length) return;
  const base = SITE_URL + publicPagePath(pathname);
  const fragment = document.createDocumentFragment();
  for (const code of ['en', ...languages, 'x-default']) {
    const link = document.createElement('link');
    link.rel = 'alternate'; link.hreflang = code === "zh_tw" ? "zh-TW" : code;
    link.href = code === 'x-default' || code === 'en' ? base : base + '?hl=' + code;
    fragment.appendChild(link);
    if (code !== lang && code !== 'x-default') {
      const meta = document.createElement('meta');
      meta.setAttribute('property', 'og:locale:alternate');
      meta.content = ogLocale(code);
      fragment.appendChild(meta);
    }
  }
  document.head.appendChild(fragment);
}
