/**
 * /dehub-app — the landing page for the "Riftn app" brand query.
 *
 * People who search for the app by name arrive from CoinGecko, CMC, the Play
 * Store and press coverage, and this page answers the query directly: what Riftn
 * is and where to get it.
 *
 * Plain JS for the same reason as reserved-usernames.js: the SPA page
 * (src/pages/DehubAppPage.tsx) and the crawler HTML in CLOUDFLARE_WORKER_SEO.js
 * both render from this one object, so the two UA variants cannot drift.
 */

const APP_URL = 'https://riftn.com';

export const DEHUB_APP_LINKS = {
  googlePlay: 'https://play.google.com/store/apps/details?id=io.dehub.mobile',
  appStore: 'https://apps.apple.com/app/id6770382811',
  web: `${APP_URL}/`,
  apk: `${APP_URL}/apk`,
  whatIsDehub: `${APP_URL}/guides/what-is-dehub`,
};

const stores = [DEHUB_APP_LINKS.googlePlay, DEHUB_APP_LINKS.appStore];

export const RIFTN_APP_IDENTITY = {
  significantLink: stores,
  about: {
    '@type': 'Thing',
    name: 'Riftn',
    alternateName: ['Riftn app', 'DeHub'],
    url: APP_URL,
    sameAs: stores,
  },
};

// Keep the publisher names exactly as they appear in each storefront.
const storeGuides = {
  en: {
    lookup: 'The official Riftn app ends in “n”. Look for DeLabs LTD on the App Store and Riftn as the developer on Google Play.',
    question: 'Riftn vs Rift Chat — which app do I need?',
    answer: 'Choose Riftn to follow creators, watch live video and join voice rooms with the same account you use on riftn.com. If you used DeHub, sign in with that account. Rift Chat by Rift Communications LLC is a separate app for chat and voice in groups called Shards.',
  },
  ar: {
    lookup: 'للعثور على تطبيق Riftn الرسمي، تأكّد من وجود حرف n في نهاية الاسم. يظهر اسم المطوّر DeLabs LTD في App Store وRiftn في Google Play.',
    question: 'أيّ تطبيق أختار، Riftn أم Rift Chat؟',
    answer: 'اختر Riftn لمتابعة صنّاع المحتوى ومشاهدة البث المباشر والانضمام إلى الغرف الصوتية بحسابك على riftn.com. إذا كنت تستخدم DeHub، فسجّل الدخول بالحساب نفسه. أما Rift Chat من Rift Communications LLC فهو تطبيق منفصل للمحادثات النصية والصوتية في مجموعات تُسمّى Shards.',
  },
  es: {
    lookup: 'Para encontrar la aplicación oficial de Riftn, fíjate en la «n» final. En el App Store, el desarrollador es DeLabs LTD. En Google Play aparece Riftn debajo del nombre de la aplicación.',
    question: '¿Qué aplicación necesito, Riftn o Rift Chat?',
    answer: 'Elige Riftn para seguir a creadores, ver vídeos en directo y entrar en salas de voz con tu cuenta de riftn.com. Si usabas DeHub, inicia sesión con esa misma cuenta. Rift Chat, de Rift Communications LLC, es otra aplicación para chatear y hablar en grupos llamados Shards.',
  },
  fr: {
    lookup: 'Pour trouver l’application officielle Riftn, repérez le « n » final. L’App Store indique DeLabs LTD comme développeur. Sur Google Play, cherchez Riftn sous le nom de l’application.',
    question: 'Quelle application choisir entre Riftn et Rift Chat ?',
    answer: 'Choisissez Riftn pour suivre des créateurs, regarder des vidéos en direct et rejoindre des salons vocaux avec votre compte riftn.com. Si vous utilisiez DeHub, connectez-vous avec le même compte. Rift Chat, de Rift Communications LLC, est une autre application de discussion écrite et vocale dans des groupes appelés Shards.',
  },
  nl: {
    lookup: 'Je herkent de officiële Riftn-app aan de laatste ‘n’. In de App Store staat DeLabs LTD als ontwikkelaar. Op Google Play staat Riftn onder de appnaam.',
    question: 'Welke app heb ik nodig, Riftn of Rift Chat?',
    answer: 'Kies Riftn om makers te volgen, livevideo’s te bekijken en mee te praten in audioruimtes met je account van riftn.com. Gebruikte je DeHub? Log dan in met datzelfde account. Rift Chat van Rift Communications LLC is een aparte app om te chatten en te praten in groepen die Shards heten.',
  },
  tr: {
    lookup: 'Resmî Riftn uygulamasını bulmak için sondaki “n” harfine dikkat edin. App Store’da geliştirici olarak DeLabs LTD, Google Play’de ise uygulama adının altında Riftn yazar.',
    question: 'Hangi uygulamayı seçmeliyim, Riftn mi Rift Chat mi?',
    answer: 'İçerik üreticilerini takip etmek, canlı yayınları izlemek ve sesli odalara katılmak için riftn.com hesabınızla Riftn’i kullanın. Daha önce DeHub kullandıysanız aynı hesapla giriş yapın. Rift Communications LLC tarafından sunulan Rift Chat, Shards adlı gruplarda yazılı ve sesli sohbet için ayrı bir uygulamadır.',
  },
};

export function riftnStoreGuide(language = 'en') {
  const code = language.toLowerCase().split(/[-_]/)[0];
  return Object.hasOwn(storeGuides, code) ? storeGuides[code] : storeGuides.en;
}

export const DEHUB_APP_PAGE = {
  path: '/dehub-app',
  title: 'Riftn App | Download for Android, iPhone & Web',
  description: 'Get the Riftn app: open-source, user-owned social media with live streaming, encrypted messaging and watch-to-earn. Free on Google Play, the App Store and the web.',
  heading: 'The Riftn App',
  intro: [
    'Riftn is a decentralised social media protocol with web and mobile apps, in development since 2021, where posts can be minted on-chain and creators keep their audience, their content and their revenue.',
    'It combines a chronological feed, live streaming, end-to-end encrypted messaging, user-run communities, a multi-chain wallet and watch-to-earn rewards paid in tokens. The same account works on Android, iPhone and in any modern browser.',
  ],
  faq: [
    {
      q: 'Is the Riftn app free?',
      a: 'Yes. Riftn is free to download from Google Play and the App Store, and free to use in the browser at riftn.com.',
    },
    {
      q: 'Which devices does Riftn run on?',
      a: 'Android phones through Google Play or the direct APK download, iPhone through the App Store, and any modern desktop or mobile browser at riftn.com.',
    },
    {
      q: 'Can I install Riftn on Android without Google Play?',
      a: 'Yes. The latest Android build is published by Riftn as a direct APK download at riftn.com/apk, for Android 8 and up.',
    },
    {
      q: 'What can I do in the Riftn app?',
      a: 'Post to a chronological feed, go live or watch live streams, message friends with end-to-end encryption, join and run communities, hold tokens in a built-in multi-chain wallet and earn rewards for watching.',
    },
  ],
};

/** FAQPage node built from the same questions the page renders. */
export function dehubAppFaqLd() {
  return {
    '@type': 'FAQPage',
    mainEntity: DEHUB_APP_PAGE.faq.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}
