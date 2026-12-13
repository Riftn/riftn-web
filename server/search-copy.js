// Used after translation in both the edge document and React head.
const titles = {
  '/accounts': { en: 'Riftn Account Marketplace | Browse Creator Accounts' },
  '/admin-manual': { en: 'Riftn Moderation Handbook for Community Moderators' },
  '/ads': { en: 'Riftn Ads Manager | Create and Manage Campaigns' },
  '/apps/dev': { en: 'Build and Publish a Riftn Mini App' },
  '/arcade/claude-of-duty': { en: 'Riftoff | First-Person Browser Game on Riftn', ar: 'Riftoff | لعبة منظور الشخص الأول على Riftn', es: 'Riftoff | Juego en primera persona de Riftn' },
  '/arcade/gods-eye': { en: "God’s Eye | Explore the Live Globe on Riftn" },
  '/arcade/jungle-trail': { en: 'Jungle Trail | Explore a Rainforest on Riftn' },
  '/arcade/kings-gambit': { en: "King’s Gambit | Play Cinematic 3D Chess on Riftn" },
  '/arcade/spend': { en: 'SPEND! | Play the Dice Game on Riftn', nl: 'SPEND! | Speel het dobbelspel op Riftn', tr: 'SPEND! | Riftn’de zar oyunu oyna' },
  '/arcade/splurge': { en: 'Splurge | Play the Budget Game on Riftn', nl: 'Splurge | Speel het budgetspel op Riftn', tr: 'Splurge | Riftn’de bütçe oyunu oyna' },
  '/arcade/street-slayer': { en: 'Street Slayer | Side-Scrolling Arcade Game on Riftn' },
  '/arcade/trenchstar': { en: 'Chartopia | Live Market Charts on Riftn Arcade', es: 'Chartopia | Gráficos en vivo en Riftn', fr: 'Chartopia | Graphiques en direct sur Riftn' },
  '/buy': { en: 'Riftn In-App Currency and $RIFT Launch Status' },
  '/docs': { ms: 'Dokumentasi Riftn | Panduan Pengguna dan Soalan Lazim' },
  '/docs/brand-guidelines': { en: 'Riftn Brand Guidelines for Logos and Colors' },
  '/docs/donate': { en: 'Support Riftn Development with a Donation' },
  '/docs/guidelines': { en: 'Riftn Community Guidelines and Reporting Rules' },
  '/docs/privacy': { en: 'Riftn Privacy Policy and Data Practices' },
  '/docs/terms': { en: 'Riftn Legal Disclaimer and Terms of Use' },
  '/docs/token/economics': { en: 'Riftn Token Economics, Supply and Distribution' },
  '/docs/token/stake': { en: 'Riftn Token Staking and Rewards Guide' },
  '/filters': { en: 'Explore and Create Community Filters on Riftn' },
  '/guides/feature-spotlight-ad-tech': { en: 'How Advertising Technology Works on Riftn' },
  '/guides/uk-creators-guide-leaving-tiktok': { tr: 'Birleşik Krallık’taki içerik üreticileri için TikTok alternatifi' },
  '/jobs': { en: 'Riftn Careers | Explore Open Positions' },
  '/launchpad': { en: 'Riftn Launchpad | Browse and Create Business Tokens' },
  '/': {
    en: 'Riftn | Open Source, User-Owned Social Media',
    ar: 'Riftn | تواصل اجتماعي مفتوح المصدر يملكه المستخدمون',
    es: 'Riftn | Red social de código abierto de sus usuarios',
    fr: 'Riftn | Réseau social libre appartenant aux utilisateurs',
    nl: 'Riftn | Open sociale media in handen van gebruikers',
    tr: 'Riftn | Kullanıcılarına ait açık kaynaklı sosyal ağ',
  },
  '/creators': {
    en: 'Become a Creator on Riftn | Publish and Earn',
    ar: 'انضم إلى Riftn وانشر محتواك واربح منه',
    es: 'Publica y gana dinero como creador en Riftn',
    fr: 'Publiez et monétisez vos créations sur Riftn',
    nl: 'Publiceer en verdien als maker op Riftn',
    tr: 'Riftn içerik üreticisi olun ve kazanın',
  },
  '/stores': {
    en: 'Riftn Stores | Shop Directly from Creators',
    ar: 'متاجر Riftn | تسوّق مباشرة من صنّاع المحتوى',
    es: 'Tiendas Riftn | Compra directamente a los creadores',
    fr: 'Boutiques Riftn | Achetez auprès des créateurs',
    nl: 'Riftn-winkels | Koop direct van makers',
    tr: 'Riftn Mağazaları | Doğrudan üreticilerden satın alın',
  },
  '/fractions': {
    en: 'Riftn Fractions | Buy and Sell Shares of Posts',
    ar: 'حصص Riftn | بيع وشراء حصص المنشورات',
    es: 'Riftn | Compra y vende fracciones de publicaciones',
    fr: 'Riftn | Achetez et vendez des parts de publications',
    nl: 'Riftn | Koop en verkoop delen van berichten',
    tr: 'Riftn | Gönderi payları alın ve satın',
  },
  '/docs/team': { en: 'Meet the Founders and Team Behind Riftn' },
  '/docs/contact': { en: 'Contact Riftn for Support, Press and Partnerships' },
  '/docs/roadmap': { en: 'Riftn Product Roadmap and Release Milestones' },
  '/docs/terms-of-service': { en: 'Riftn Terms of Service and Platform Rules' },
  '/pricing': { en: 'Riftn Creator Studio Plans, Credits and Pricing' },
};
const descriptions = {
  '/docs/brand-guidelines': 'Learn how to use the Riftn name, logo and brand colors in your designs, with guidance on visual identity and consistent presentation.',
  '/docs/donate': 'Learn how to contribute to Riftn development and support the community building an open source social media platform.',
  '/docs/privacy': 'Read the Riftn privacy policy to understand what information the platform handles and how it uses your personal data.',
  '/docs/terms': 'Review the legal disclaimer for Riftn, including the risks and conditions that apply when using the platform and its token.',
  '/docs/token/stake': 'Learn how staking works on Riftn, how rewards are calculated and which platform features token holders can unlock by staking.',
  '/guides/feature-spotlight-ad-tech': 'Explore the advertising technology behind Riftn and how the platform connects campaigns with viewers and creators.',
  '/launchpad': 'Explore business tokens on Riftn Launchpad, browse projects that are already live and learn how to create a token for your own business.',
  '/creators': 'Apply to become a Riftn creator. Publish videos, music and posts, host live streams and earn from subscriptions, tips and paid content.',
  '/docs/team': 'Meet the founders and team building Riftn and learn about their backgrounds in social media, gaming, entertainment and Web3.',
  '/docs/contact': 'Find the right way to contact Riftn for technical support, press inquiries, business partnerships and community questions.',
  '/docs/roadmap': 'Explore the Riftn product roadmap, review features already released and see which changes are planned for the platform.',
  '/docs/terms-of-service': 'Read the terms that govern your use of Riftn, including account responsibilities, content rules and the conditions for accessing the platform.',
};

export function searchCopy(route, language, title, description) {
  const lang = (language || 'en').toLowerCase().split('-')[0];
  return {
    title: (Object.hasOwn(titles, route) && Object.hasOwn(titles[route], lang) && titles[route][lang]) || title,
    description: (lang === 'en' && descriptions[route]) || description,
  };
}

export function profileSummary(handle, bio) {
  const name = handle.replace(/^@/, '');
  if (!name || bio.length >= 90) return bio;
  return [bio, `Explore posts, videos and live streams from @${name} on Riftn. Follow this creator to see new updates in your feed.`]
    .filter(Boolean).join(' ').slice(0, 155).trim();
}

export function postSummary(title, summary, id) {
  if (summary.length >= 90) return summary;
  const lead = summary && summary !== title ? summary : title;
  return `${lead} — Read the replies to post #${id} on Riftn and join the conversation with the creator and their community.`.slice(0, 155).trim();
}

const escapeText = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = value => value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function searchDocument(html, route, language, postId = '', handle = '', stream = false) {
  if (!Object.hasOwn(titles, route) && !postId && !handle) return html;
  const original = plain(html.match(/<title>([^<]*)<\/title>/i)?.[1] || '');
  const summary = plain(html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || '');
  let { title, description } = searchCopy(route, language, original, summary);
  if (postId) {
    title ||= `Community post #${postId} on Riftn`;
    if (stream || title.length < 30) {
      const suffix = stream ? ` · Stream #${postId}` : ` · Riftn post #${postId}`;
      if (!title.includes('#' + postId)) title = title.slice(0, 70 - suffix.length).trimEnd() + suffix;
    }
    description = postSummary(title, summary, postId);
    if (!/<h1\b/i.test(html)) html = html.replace(/<main\b[^>]*>/i, tag => tag + '<h1>' + escapeText(original || title) + '</h1>');
    // Keep existing image descriptions, including intentionally empty alt.
    html = html.replace(/<img\b[^>]*>/gi, tag => /\salt\s*=/i.test(tag) ? tag :
      tag.replace(/^<img/i, () => '<img alt="' + escapeText(original || title) + '"'));
  } else if (handle) {
    if (title.length < 30) title = `@${handle} on Riftn | Posts, Videos and Live Streams`;
    description = profileSummary(handle, summary);
  }
  if (title !== original) html = html
    .replace(/<title>[^<]*<\/title>/i, () => '<title>' + escapeText(title) + '</title>')
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*"/gi, (_, start) => start + escapeText(title) + '"');
  if (description !== summary) html = html.replace(/(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")[^"]*"/gi,
    (_, start) => start + escapeText(description) + '"');
  return html;
}
