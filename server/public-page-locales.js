import { searchCopy } from './search-copy.js';

// The versioned marketing translations predate the multi-employer directory.
// Keep the worker and hydrated schema on the same careers.* copy as the app.
const JOBS_LABELS = {
  en: {
    pageTitle: 'Careers', companiesHiring: 'Companies hiring', careersAt: 'Careers at {{company}}',
    openRoles: 'Open roles: {{total}}', seeRoles: 'See roles', interviewBody: 'Verified companies only. Never pay to apply.',
  },
  ar: {
    pageTitle: 'الوظائف', companiesHiring: 'شركات توظّف الآن', careersAt: 'الوظائف في {{company}}',
    openRoles: 'الوظائف المتاحة: {{total}}', seeRoles: 'عرض الوظائف', interviewBody: 'شركات موثّقة فقط. لا تدفع أبدًا مقابل التقديم.',
  },
  es: {
    pageTitle: 'Empleo', companiesHiring: 'Empresas que contratan', careersAt: 'Empleo en {{company}}',
    openRoles: 'Puestos abiertos: {{total}}', seeRoles: 'Ver puestos', interviewBody: 'Solo empresas verificadas. Nunca pagues por postularte.',
  },
  fr: {
    pageTitle: 'Carrières', companiesHiring: 'Entreprises qui recrutent', careersAt: 'Carrières chez {{company}}',
    openRoles: 'Postes ouverts : {{total}}', seeRoles: 'Voir les postes', interviewBody: 'Entreprises vérifiées uniquement. Ne payez jamais pour postuler.',
  },
  nl: {
    pageTitle: 'Vacatures', companiesHiring: 'Bedrijven met vacatures', careersAt: 'Werken bij {{company}}',
    openRoles: 'Open functies: {{total}}', seeRoles: 'Bekijk functies', interviewBody: 'Alleen geverifieerde bedrijven. Betaal nooit om te solliciteren.',
  },
  tr: {
    pageTitle: 'Kariyer', companiesHiring: 'İşe alan şirketler', careersAt: '{{company}} kariyer',
    openRoles: 'Açık pozisyonlar: {{total}}', seeRoles: 'Pozisyonları gör', interviewBody: 'Yalnızca doğrulanmış şirketler. Başvurmak için asla ödeme yapma.',
  },
};

export function jobsDirectoryCopy(lang) {
  const language = Object.hasOwn(JOBS_LABELS, lang) ? lang : 'en';
  const labels = JOBS_LABELS[language];
  const { description } = searchCopy('/jobs', language, '', '');
  return {
    ...labels,
    title: labels.pageTitle,
    h1: labels.pageTitle,
    description,
    body: `<p>${escapeHtml(description)}</p>`,
  };
}

const LABELS = {
  pt: ["Abrir Riftn", "Documentação", "Blog", "Explorar", "Feed inicial", "Feed de vídeos", "Shorts", "Música", "Explorar o Riftn", "Mais documentação", "Mais do blog do Riftn", "Todos os artigos do Riftn", "Página inicial do Riftn", "Abrir no Riftn", "Por", "Riftn: mídia de código aberto, controlada pelos usuários e resistente à censura."],
  de: ["Riftn öffnen", "Dokumentation", "Blog", "Entdecken", "Startseite", "Video-Feed", "Kurzvideos", "Musik", "Riftn entdecken", "Weitere Dokumentation", "Mehr aus dem Riftn-Blog", "Alle Riftn-Artikel", "Riftn-Startseite", "In Riftn öffnen", "Von", "Riftn: quelloffene, nutzereigene und zensurresistente Medien."],
  ja: ["Riftnを開く", "ドキュメント", "ブログ", "見つける", "ホーム", "動画フィード", "ショート", "音楽", "Riftnを探索", "その他のドキュメント", "Riftnブログの他の記事", "Riftnブログの全記事", "Riftnホーム", "Riftnで開く", "著者", "Riftnは、利用者が所有する検閲耐性を備えたオープンソースのメディアです。"],
  ar: ['افتح Riftn', 'الوثائق', 'المدونة', 'استكشف', 'الصفحة الرئيسية', 'مقاطع الفيديو', 'مقاطع قصيرة', 'الموسيقى', 'استكشف Riftn', 'المزيد من الوثائق', 'المزيد من مدونة Riftn', 'جميع مقالات مدونة Riftn', 'الصفحة الرئيسية لـ Riftn', 'افتح في Riftn', 'بقلم', 'Riftn — وسائط مفتوحة المصدر يملكها المستخدمون ومقاومة للرقابة.'],
  es: ['Abrir Riftn', 'Documentación', 'Blog', 'Explorar', 'Inicio', 'Vídeos', 'Vídeos cortos', 'Música', 'Explorar Riftn', 'Más documentación', 'Más del blog de Riftn', 'Todos los artículos de Riftn', 'Inicio de Riftn', 'Abrir en Riftn', 'Por', 'Riftn: medios de código abierto, propiedad de sus usuarios y resistentes a la censura.'],
  fr: ['Ouvrir Riftn', 'Documentation', 'Blog', 'Explorer', 'Accueil', 'Vidéos', 'Vidéos courtes', 'Musique', 'Explorer Riftn', 'Plus de documentation', 'Plus sur le blog Riftn', 'Tous les articles Riftn', 'Accueil de Riftn', 'Ouvrir dans Riftn', 'Par', 'Riftn — des médias open source, détenus par leurs utilisateurs et résistants à la censure.'],
  nl: ['Riftn openen', 'Documentatie', 'Blog', 'Ontdekken', 'Startpagina', "Video's", "Korte video's", 'Muziek', 'Riftn ontdekken', 'Meer documentatie', 'Meer van het Riftn-blog', 'Alle Riftn-artikelen', 'Startpagina van Riftn', 'Openen in Riftn', 'Door', 'Riftn — opensourcemedia, eigendom van gebruikers en bestand tegen censuur.'],
  tr: ["Riftn'ı aç", 'Belgeler', 'Blog', 'Keşfet', 'Ana sayfa', 'Videolar', 'Kısa videolar', 'Müzik', "Riftn'ı keşfet", 'Diğer belgeler', 'Riftn blogundan diğer yazılar', 'Tüm Riftn yazıları', 'Riftn ana sayfası', "Riftn'da aç", 'Yazar:', 'Riftn — açık kaynaklı, kullanıcılarına ait ve sansüre dayanıklı medya.'],
};
const ENGLISH = ['Open Riftn', 'Docs', 'Blog', 'Explore', 'Home Feed', 'Video Feed', 'Shorts', 'Music', 'Explore Riftn', 'More documentation', 'More from the Riftn Blog', '← All Riftn blog posts', 'dehub.io home', 'Open in Riftn', 'By', 'Riftn — open source, user owned and censorship resistant media.'];
// Headings and short link names shared by the crawler pages' navigation. A
// language is listed only where the linked page is served in it.
const LINK_LABELS = {
  'Home': { ar: 'الرئيسية', es: 'Inicio', fr: 'Accueil', pt: 'Início', tr: 'Ana sayfa' },
  'Videos': { ar: 'الفيديوهات', es: 'Vídeos', fr: 'Vidéos', nl: "Video's", pt: 'Vídeos', tr: 'Videolar' },
  'Images': { ar: 'الصور', es: 'Imágenes', nl: 'Afbeeldingen', pt: 'Imagens', tr: 'Görseller' },
  'Live': { ar: 'مباشر', es: 'En directo', fr: 'En direct', pt: 'Ao vivo', tr: 'Canlı' },
  'Glossary': { ar: 'المصطلحات', es: 'Glosario', fr: 'Glossaire', nl: 'Woordenlijst', pt: 'Glossário', tr: 'Sözlük' },
  'Compare': { ar: 'قارن', es: 'Comparar', fr: 'Comparer', nl: 'Vergelijken', pt: 'Comparar', tr: 'Karşılaştır' },
  'Download': { ar: 'تنزيل', es: 'Descargar', fr: 'Télécharger', nl: 'Downloaden', pt: 'Baixar', tr: 'İndir' },
  'Decentralized social media platforms': { ar: 'منصات التواصل الاجتماعي اللامركزية', es: 'Redes sociales descentralizadas', fr: 'Réseaux sociaux décentralisés', nl: 'Gedecentraliseerde sociale media', pt: 'Redes sociais descentralizadas', tr: 'Merkeziyetsiz sosyal medya platformları' },
  'Alternative social media apps': { ar: 'تطبيقات تواصل اجتماعي بديلة', es: 'Redes sociales alternativas', fr: 'Réseaux sociaux alternatifs', nl: 'Alternatieve sociale media', pt: 'Redes sociais alternativas', tr: 'Alternatif sosyal medya uygulamaları' },
  'What is decentralized social media?': { ar: 'ما هو التواصل الاجتماعي اللامركزي؟', es: '¿Qué son las redes sociales descentralizadas?', fr: "Qu'est-ce qu'un réseau social décentralisé ?", nl: 'Wat zijn gedecentraliseerde sociale media?', pt: 'O que são redes sociais descentralizadas?', tr: 'Merkeziyetsiz sosyal medya nedir?' },
  'First user-built social network': { ar: 'أول شبكة اجتماعية يبنيها مستخدموها', es: 'La primera red social creada por sus usuarios', fr: 'Le premier réseau social construit par ses utilisateurs', nl: 'Het eerste sociale netwerk dat gebruikers zelf bouwen', tr: 'Kullanıcılarının inşa ettiği ilk sosyal ağ' },
  'Top 50 decentralized apps': { ar: 'أفضل 50 تطبيقًا لامركزيًا', es: 'Las 50 mejores apps descentralizadas', fr: 'Top 50 des applis décentralisées', nl: 'Top 50 gedecentraliseerde apps', tr: 'En iyi 50 merkeziyetsiz uygulama' },
  'More on this topic': { ar: 'المزيد حول هذا الموضوع', es: 'Más sobre este tema', fr: 'Plus sur ce sujet', nl: 'Meer over dit onderwerp', pt: 'Mais sobre este tema', tr: 'Bu konuda daha fazlası' },
  'Related guides': { ar: 'أدلة ذات صلة', es: 'Guías relacionadas', fr: 'Guides associés', nl: 'Gerelateerde gidsen', pt: 'Guias relacionados', tr: 'İlgili rehberler' },
  'Recent requests': { ar: 'أحدث الطلبات', es: 'Peticiones recientes', fr: 'Demandes récentes', nl: 'Recente verzoeken', tr: 'Son istekler' },
  'All requests': { ar: 'جميع الطلبات', es: 'Todas las peticiones', fr: 'Toutes les demandes', nl: 'Alle verzoeken', tr: 'Tüm istekler' },
  'All posts': { ar: 'جميع المنشورات', es: 'Todas las publicaciones', fr: 'Toutes les publications', nl: 'Alle berichten', tr: 'Tüm gönderiler' },
  'Public communities': { ar: 'المجتمعات العامة', es: 'Comunidades públicas', fr: 'Communautés publiques', nl: "Openbare community's", tr: 'Herkese açık topluluklar' },
  'Packs to add': { ar: 'حزم يمكنك إضافتها', es: 'Packs para añadir', fr: 'Packs à ajouter', nl: 'Packs om toe te voegen', tr: 'Ekleyebileceğin paketler' },
  'Stores on Riftn': { ar: 'المتاجر على Riftn', es: 'Tiendas en Riftn', fr: 'Boutiques sur Riftn', nl: 'Winkels op Riftn', tr: "Riftn'daki mağazalar" },
};
/** A shared label in the page's language, or as written. */
export const chromeLabel = (label, lang) => LINK_LABELS[label]?.[lang] || label;
const FEED_LABELS = {
  pt: ["Vídeos recentes", "Shorts recentes", "Novidades no Riftn", "Faixas recentes", "visualizações"],
  de: ["Neueste Videos", "Neueste Kurzvideos", "Neu auf Riftn", "Neueste Titel", "Aufrufe"],
  ja: ["最新の動画", "最新のショート", "Riftnの新着", "最新の曲", "回視聴"],
  ar: ['أحدث مقاطع الفيديو', 'أحدث المقاطع القصيرة', 'أحدث المنشورات على Riftn', 'أحدث المقاطع الموسيقية', 'مشاهدة'],
  es: ['Últimos vídeos', 'Últimos vídeos cortos', 'Lo último en Riftn', 'Últimas pistas', 'visualizaciones'],
  fr: ['Dernières vidéos', 'Dernières vidéos courtes', 'Dernières publications sur Riftn', 'Derniers morceaux', 'vues'],
  nl: ["Nieuwste video's", "Nieuwste korte video's", 'Nieuw op Riftn', 'Nieuwste nummers', 'weergaven'],
  tr: ['Son videolar', 'Son kısa videolar', "Riftn'daki son paylaşımlar", 'Son parçalar', 'görüntüleme'],
};
const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const decodeHtml = value => value.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

/** Only site-owned labels and links are localized; creator posts keep their text. */
export function localizePublicChrome(html, route, lang, table) {
  const labels = LABELS[lang] || ENGLISH;
  const feed = FEED_LABELS[lang] || ['Latest videos', 'Latest shorts', 'Latest on Riftn', 'Latest tracks', 'views'];
  const dictionary = Object.fromEntries(ENGLISH.map((source, i) => [source, labels[i]]));
  dictionary['Riftn home'] = LABELS[lang]?.[12] || 'Riftn home';
  for (const [source, names] of Object.entries(LINK_LABELS)) if (names[lang]) dictionary[source] = names[lang];
  ['Latest videos', 'Latest shorts', 'Latest on Riftn', 'Latest tracks'].forEach((source, i) => { dictionary[source] = feed[i]; });
  const creatorCopy = [];
  html = html.replace(/<([a-z][\w-]*)\b[^>]*\bdata-creator-copy(?:="[^"]*")?[^>]*>[\s\S]*?<\/\1>/gi, content => {
    creatorCopy.push(content); return '<!--creator-copy-' + (creatorCopy.length - 1) + '-->';
  });
  let out = html.replace(/>([^<>]+)</g, (match, text) => {
    const trimmed = decodeHtml(text.trim());
    const translated = dictionary[trimmed];
    return translated ? `>${escapeHtml(translated)}<` : match;
  });
  const cta = route === '/jobs' ? jobsDirectoryCopy(lang).seeRoles : labels[13];
  out = out.replace(/(<a\b[^>]*class="[^"]*dh-cta[^"]*"[^>]*>)[^<]*(<\/a>)/g, (_, open, close) => `${open}${escapeHtml(cta)}${close}`);
  out = out.replace(/<em>By /g, `<em>${escapeHtml(labels[14])} `);
  out = out.replace(/(<a\b[^>]*href=")(https:\/\/(?:riftn\.com|dehub\.io)[^"#]*)([^"]*"[^>]*>)([^<]*)(<\/a>)/g, (match, before, href, after, text, close) => {
    const url = new URL(decodeHtml(href));
    const linked = table[url.pathname]?.[lang];
    if (!linked) return match;
    const english = table[url.pathname].en;
    const label = decodeHtml(text);
    const translated = label === english.h1 ? linked.h1 : label === english.title ? linked.title : null;
    url.searchParams.set('hl', lang);
    return `${before}${escapeHtml(url.toString())}${after}${translated ? escapeHtml(translated) : text}${close}`;
  });
  out = out.replace(/(<span data-public-by>)[\s\S]*?(<\/span>)/g, match => match.replace('>by ', '>' + escapeHtml(labels[14]) + ' '));
  out = out.replace(/<span data-public-views="(\d+)">[^<]*<\/span>/g, (_, count) => '<span data-public-views="' + count + '">' + new Intl.NumberFormat(lang.replace("_", "-")).format(Number(count)) + ' ' + feed[4] + '</span>');
  return out.replace(/<!--creator-copy-(\d+)-->/g, (_, index) => creatorCopy[Number(index)]);
}

/** Keep structured data attached to the localized document, including @graph. */
export function localizePageJsonLd(value, route, lang, page) {
  if (route === '/jobs') page = jobsDirectoryCopy(lang);
  const canonical = `https://riftn.com${route}?hl=${lang}`;
      const visit = (value, depth = 0, graphChild = false) => {
        if (Array.isArray(value)) return value.map(item => visit(item, depth, graphChild)).filter(item => item !== null);
        if (!value || typeof value !== 'object') return value;
        const out = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item, depth + 1, key === '@graph')]));
        const type = Array.isArray(out['@type']) ? out['@type'] : [out['@type']];
        const base = 'https://riftn.com' + route;
        const ownsDocument = out.url === base || out['@id'] === base || out.mainEntityOfPage === base || out.mainEntityOfPage?.['@id'] === canonical || ((!out.url && !out['@id']) && (depth === 0 || graphChild));
        if (ownsDocument && type.some(item => ['Article', 'TechArticle', 'BlogPosting', 'WebPage', 'CollectionPage', 'Blog', 'WebApplication', 'SoftwareApplication', 'MusicPlaylist', 'DefinedTermSet', 'Table', 'VideoGame'].includes(item))) {
          out.inLanguage = lang === "zh_tw" ? "zh-TW" : lang;
          if (out.name) out.name = page.title;
          if (out.headline) out.headline = page.h1 || page.title;
          if (out.description) out.description = page.description;
          if (out.url === `https://riftn.com${route}`) out.url = canonical;
          if (out['@id'] === `https://riftn.com${route}`) out['@id'] = canonical;
          if (typeof out.mainEntityOfPage === 'string') out.mainEntityOfPage = canonical;
        }
        if (type.includes('FAQPage')) {
          const plain = text => decodeHtml(text.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
          const questions = [...(page.body || '').matchAll(/<h[2-6][^>]*>([^]*?)<\/h[2-6]>\s*<p[^>]*>([^]*?)<\/p>/g)]
            .map(([, question, answer]) => ({ question: plain(question), answer: plain(answer) }))
            .filter(item => /[?؟]$/.test(item.question));
          if (!questions.length) return null;
          out.inLanguage = lang === "zh_tw" ? "zh-TW" : lang;
          out.mainEntity = questions.map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } }));
        }
        if (out.item === `https://riftn.com${route}`) { out.item = canonical; out.name = page.h1 || page.title; }
        return out;
      };
  return visit(value);
}

export function localizeStructuredData(html, route, lang, page) {
  return html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (match, open, source, close) => {
    try {
      const localized = localizePageJsonLd(JSON.parse(source), route, lang, page);
      return localized ? `${open}${JSON.stringify(localized).replaceAll('<', '\\u003c')}${close}` : '';
    } catch { return match; }
  });
}
