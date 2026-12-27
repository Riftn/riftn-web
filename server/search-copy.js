// Used after translation in both the edge document and React head.
const titles = {
  '/dehub-app': {
    en: 'Riftn App | Official Download for iPhone, Android & Web',
    ar: 'تطبيق Riftn | التنزيل الرسمي لآيفون وأندرويد ونسخة الويب',
    es: 'App de Riftn | Descarga oficial para iPhone, Android y web',
    fr: 'Riftn | Téléchargement officiel pour iPhone, Android et web',
    nl: 'Riftn-app | Officiële download voor iPhone, Android en web',
    tr: 'Riftn Uygulaması | iPhone ve Android için İndir veya Web’de Aç',
  },
  '/': {
    en: 'Riftn | Open Source Social Media Owned by Its Users',
    ar: 'Riftn | تواصل اجتماعي مفتوح المصدر يملكه المستخدمون',
    es: 'Riftn | Red social de código abierto de sus usuarios',
    fr: 'Riftn | Réseau social libre appartenant aux utilisateurs',
    nl: 'Riftn | Open sociale media in handen van gebruikers',
    tr: 'Riftn | Kullanıcılarına ait açık kaynaklı sosyal ağ',
  },
  '/accounts': {
    en: 'Riftn Account Marketplace | Browse Creator Accounts',
    ar: 'سوق حسابات صنّاع المحتوى على منصة Riftn',
    es: 'Mercado de cuentas de creadores de Riftn',
    fr: 'Marché des comptes de créateurs sur Riftn',
    nl: 'Marktplaats voor accounts van makers op Riftn',
    tr: 'Riftn içerik üreticileri için hesap pazarı',
  },
  '/admin-manual': {
    en: 'Riftn Moderation Handbook for Community Moderators',
    ar: 'دليل أدوات الإشراف على المجتمعات في Riftn',
    fr: 'Manuel de modération des communautés de Riftn',
    es: 'Manual para moderadores de comunidades de Riftn',
    nl: 'Handleiding voor moderators van Riftn-community’s',
    tr: 'Riftn topluluk yöneticileri için moderasyon rehberi',
  },
  '/ads': {
    en: 'Riftn Ads Manager | Create and Manage Campaigns',
    ar: 'مدير إعلانات Riftn لإنشاء الحملات ومتابعة أدائها',
    es: 'Gestor de anuncios de Riftn | Crea y gestiona campañas',
    tr: 'Riftn Reklam Yöneticisi ile kampanya oluşturun',
    nl: 'Riftn Advertentiebeheer | Campagnes maken en beheren',
  },
  '/apk': { en: 'Download Riftn for Desktop and Android | Latest APK' },
  '/apps/dev': {
    en: 'Riftn Mini Apps | Build, Test and Publish Your App',
    ar: 'دليل إنشاء تطبيق مصغّر واختباره ونشره على Riftn',
    nl: 'Een mini-app voor Riftn bouwen, testen en publiceren',
  },
  '/arcade/claude-of-duty': {
    en: 'Riftoff | First-Person Browser Game on Riftn',
    ar: 'Riftoff | لعبة منظور الشخص الأول على Riftn',
    es: 'Riftoff | Juego en primera persona de Riftn',
    fr: 'Riftoff | Jeu en vue subjective sur navigateur sur Riftn',
    nl: 'Riftoff | Speel in de eerste persoon op Riftn',
    tr: 'Riftoff | Riftn’da birinci şahıs tarayıcı oyunu',
  },
  '/arcade/gods-eye': {
    en: 'God’s Eye | Explore the Live Globe on Riftn',
    ar: 'عين الله | استكشف العالم مباشرة في ألعاب Riftn',
    es: 'God’s Eye | Explora el mundo en directo en Riftn',
    fr: 'God’s Eye | Explorez le globe en direct sur Riftn',
    nl: 'God’s Eye | Verken de wereld in realtime op Riftn',
    tr: 'God’s Eye | Riftn’da dünyayı canlı keşfedin',
  },
  '/arcade/jungle-trail': {
    en: 'Jungle Trail | Explore a Rainforest on Riftn',
    ar: 'Jungle Trail | استكشف الغابة المطيرة على Riftn',
    fr: 'Jungle Trail | Explorez la forêt tropicale sur Riftn',
    nl: 'Jungle Trail | Ontdek het regenwoud op Riftn',
    tr: 'Jungle Trail | Riftn’da yağmur ormanını keşfedin',
  },
  '/arcade/kings-gambit': {
    en: 'Crownfall | Play 3D Chess Online on Riftn',
    ar: 'Crownfall | الشطرنج ثلاثي الأبعاد على Riftn',
    fr: 'Crownfall | Jeu d’échecs en 3D sur Riftn',
    nl: 'Crownfall | Speel een partij 3D-schaak op Riftn',
    tr: 'Crownfall | Riftn’da üç boyutlu satranç oynayın',
  },
  '/arcade/spend': {
    en: 'SPEND! | Play the Dice Game on Riftn',
    nl: 'SPEND! | Speel het dobbelspel op Riftn',
    tr: 'SPEND! | Riftn’de zar oyunu oyna',
    ar: 'SPEND! | العب بالنرد في صالة ألعاب Riftn',
    es: 'SPEND! | Juega a los dados en Riftn Arcade',
    fr: 'SPEND! | Jeu de dés en ligne sur Riftn Arcade',
  },
  '/arcade/splurge': {
    en: 'Splurge | Play the Budget Game on Riftn',
    nl: 'Splurge | Speel het budgetspel op Riftn',
    tr: 'Splurge | Riftn’de bütçe oyunu oyna',
    ar: 'Splurge | لعبة إدارة الميزانية على Riftn',
    es: 'Splurge | Juego de presupuesto en Riftn Arcade',
    fr: 'Splurge | Jeu de gestion de budget sur Riftn Arcade',
  },
  '/arcade/street-slayer': {
    en: 'Street Slayer | Side-Scrolling Arcade Game on Riftn',
    ar: 'ستريت سلاير | لعبة أركيد جانبية على Riftn',
    fr: 'Street Slayer | Jeu d’arcade à défilement sur Riftn',
    nl: 'Street Slayer | Speel de sidescroller op Riftn',
    tr: 'Street Slayer | Riftn’da yandan kaydırmalı arcade oyunu',
  },
  '/arcade/trenchstar': {
    en: 'Chartopia | Live Market Charts on Riftn Arcade',
    es: 'Chartopia | Gráficos en vivo en Riftn',
    fr: 'Chartopia | Graphiques en direct sur Riftn',
    ar: 'Chartopia | رسوم الأسواق المباشرة على Riftn',
    nl: 'Chartopia | Live marktgrafieken in Riftn Arcade',
  },
  '/bridge': { ar: 'جسر Riftn لنقل الرموز بين شبكات البلوك تشين' },
  '/builder': { en: 'Riftn App Builder | Create and Share Apps in Chat' },
  '/buy': { en: 'Buy Tokens with crypto | Riftn' },
  '/converter': { ar: 'استيراد فيديوهاتك إلى Riftn باستخدام أداة التحويل' },
  '/creators': {
    en: 'Become a Riftn Creator | Publish, Stream and Earn',
    ar: 'انضم إلى صنّاع المحتوى على Riftn وانشر أعمالك واربح منها',
    es: 'Publica y gana dinero como creador en Riftn',
    fr: 'Publiez et monétisez vos créations sur Riftn',
    nl: 'Publiceer en verdien als maker op Riftn',
    tr: 'Riftn içerik üreticisi olun ve kazanın',
  },
  '/dex': { ar: 'منصة Riftn اللامركزية لتداول الرموز بسعرك' },
  '/docs': { ms: 'Dokumentasi Riftn | Panduan Pengguna dan Soalan Lazim' },
  '/docs/brand-guidelines': {
    en: 'Riftn Brand Guidelines | Logo, Colour and Design Usage',
    es: 'Guía de la marca Riftn | Logotipo, identidad y colores',
    fr: 'Identité visuelle de Riftn | Logo et couleurs',
    nl: 'Riftn-huisstijl | Richtlijnen voor logo en kleuren',
    tr: 'Riftn marka rehberi | Logo ve renk kullanımı',
  },
  '/docs/contact': {
    en: 'Contact Riftn | Support, Partnerships and Press Enquiries',
    es: 'Contacta con Riftn para recibir asistencia o colaborar',
    ar: 'تواصل مع فريق Riftn للدعم والشراكات واستفسارات الصحافة',
    fr: 'Contacter Riftn pour le support, la presse et les partenariats',
  },
  '/docs/dapps': { tr: 'Riftn ekosistemindeki merkeziyetsiz uygulamalar' },
  '/docs/donate': {
    en: 'Support Riftn Development with a Donation',
    es: 'Apoya el desarrollo de Riftn con una donación',
    ar: 'كيف تدعم تطوير منصة Riftn بالتبرعات والمساهمات',
    fr: 'Faire un don pour soutenir le développement de Riftn',
    nl: 'Help Riftn verder te ontwikkelen met een donatie',
    tr: 'Bağış yaparak Riftn geliştirme çalışmalarına destek olun',
  },
  '/docs/featured-in': { ar: 'تغطية أخبار منصة Riftn في الصحافة ووسائل الإعلام', tr: 'Basında Riftn ve öne çıkan haberler' },
  '/docs/guidelines': {
    en: 'Riftn Community Guidelines and Reporting Rules',
    es: 'Normas de la comunidad de Riftn y cómo denunciar contenido',
    ar: 'إرشادات مجتمع Riftn وطريقة الإبلاغ عن المحتوى',
    tr: 'Riftn topluluk kuralları ve içerik bildirme rehberi',
    nl: 'Communityregels van Riftn en inhoud melden',
  },
  '/docs/privacy': {
    en: 'Riftn Privacy Policy and Data Practices',
    ar: 'سياسة خصوصية Riftn وكيفية التعامل مع بياناتك',
    es: 'Política de privacidad y uso de datos en Riftn',
    nl: 'Privacybeleid en verwerking van gegevens bij Riftn',
    tr: 'Riftn gizlilik politikası ve kişisel verilerin kullanımı',
  },
  '/docs/roadmap': {
    en: 'Riftn Product Roadmap | Releases and Planned Features',
    es: 'Hoja de ruta de Riftn y próximas funciones de la plataforma',
  },
  '/docs/security': { ar: 'أمان منصة Riftn وعمليات تدقيق العقود الذكية' },
  '/docs/team': {
    en: 'Meet the Founders and Team Behind Riftn',
    ar: 'تعرّف على مؤسسي Riftn وفريق تطوير المنصة',
    fr: 'Les fondateurs et l’équipe de développement de Riftn',
    tr: 'Riftn kurucuları ve geliştirme ekibiyle tanışın',
  },
  '/docs/terms': {
    en: 'Riftn Legal Disclaimer and Terms of Use',
    ar: 'إخلاء المسؤولية وشروط استخدام منصة Riftn',
    es: 'Aviso legal y condiciones de uso de la plataforma Riftn',
    fr: 'Mentions légales et conditions d’utilisation de Riftn',
    nl: 'Juridische informatie en gebruiksvoorwaarden van Riftn',
    tr: 'Riftn için yasal uyarılar ve kullanım koşulları',
  },
  '/docs/terms-of-service': {
    en: 'Riftn Terms of Service | Account and Content Rules',
    es: 'Términos de servicio y normas de las cuentas de Riftn',
    ar: 'شروط خدمة Riftn ومسؤوليات الحساب وقواعد النشر',
    tr: 'Riftn hizmet şartları ve hesap sorumlulukları',
    nl: 'Servicevoorwaarden en regels voor accounts op Riftn',
  },
  '/docs/token/economics': {
    en: 'Riftn Token Economics, Supply and Distribution',
    nl: 'Riftn-token | Totale voorraad, verdeling en uitgifte',
  },
  '/docs/token/overview': { nl: 'Overzicht van de Riftn-token en hoe je die gebruikt' },
  '/docs/token/stake': {
    en: 'Riftn Token Staking | How Rewards and Benefits Work',
    fr: 'Staking sur Riftn | Fonctionnement et récompenses',
    ar: 'دليل تحصيص الرموز على Riftn والمكافآت والمزايا',
  },
  '/docs/troubleshooting': { ar: 'دليل استكشاف أخطاء تطبيقات Riftn وإصلاحها للمطوّرين' },
  '/filters': {
    en: 'Explore and Create Community Filters on Riftn',
    ar: 'استكشف فلاتر مجتمع Riftn وأنشئ فلترك الخاص',
  },
  '/fractions': {
    en: 'Riftn Fractions | Trade Shares of Videos, Music and Art',
    ar: 'حصص Riftn | بيع وشراء حصص المنشورات',
    es: 'Riftn | Compra y vende fracciones de publicaciones',
    fr: 'Riftn | Achetez et vendez des parts de publications',
    nl: 'Riftn | Koop en verkoop delen van berichten',
    tr: 'Riftn | Gönderi payları alın ve satın',
  },
  '/guides/2022-wrap-up': { fr: 'Riftn en 2022 | Bilan de l’année et avancées du projet' },
  '/guides/bomb-shelter-inu-rift-airdrop': {
    ar: 'توزيع رموز RIFT على مجتمع Bomb Shelter Inu',
    tr: 'Bomb Shelter Inu topluluğu için RIFT dağıtımı',
  },
  '/guides/dehub-development-update-dapp-dec-2022': { ar: 'تحديث تطبيق DeHub اللامركزي في ديسمبر 2022' },
  '/guides/feature-spotlight-ad-tech': {
    en: 'How Advertising Technology Works on Riftn',
    ar: 'كيف تعمل تقنية الإعلانات الرقمية على Riftn',
    es: 'Cómo funciona la publicidad digital en Riftn',
  },
  '/guides/how-to-buy-dhb-token-uk': { en: 'Riftn $RIFT in the UK | Availability and Launch Status' },
  '/guides/q4-development-overview': { tr: 'Riftn geliştirme çalışmaları | Dördüncü çeyrek özeti' },
  '/guides/riftn-vs-nostr-censorship-resistance-token-incentives': { ar: 'مقارنة بين Riftn وNostr للبث المباشر والتواصل' },
  '/guides/uk-creators-guide-leaving-tiktok': { tr: 'Birleşik Krallık’taki içerik üreticileri için TikTok alternatifi' },
  '/images': { ar: 'استكشف الصور والأعمال الفنية على منصة Riftn' },
  '/jobs': {
    en: 'Careers | Jobs at Riftn and verified companies',
    ar: 'الوظائف | وظائف في Riftn وشركات موثّقة',
    es: 'Empleo | Empleos en Riftn y empresas verificadas',
    fr: 'Carrières | Offres chez Riftn et des entreprises vérifiées',
    nl: 'Vacatures | Banen bij Riftn en geverifieerde bedrijven',
    tr: 'Kariyer | Riftn ve doğrulanmış şirketlerde işler',
  },
  '/launchpad': { en: 'Riftn Launchpad | Browse and Create Business Tokens' },
  '/leaderboard': { en: 'Riftn Leaderboard | Top Creators, Tippers and Holders' },
  '/premium': {
    ar: 'عضوية Riftn Extra المدفوعة ومزايا الاشتراك',
    fr: 'Abonnement Riftn Extra et avantages des membres',
    tr: 'Riftn Extra üyeliği ve abonelik avantajları',
  },
  '/pricing': {
    en: 'Riftn Creator Studio Plans, Credits and Pricing',
    ar: 'أسعار وخطط الاشتراك في استوديو صنّاع المحتوى من Riftn',
    nl: 'Riftn Creator Studio | Abonnementen en tarieven',
  },
  '/stores': {
    en: 'Riftn Stores | Shop Art, Goods and Creator Services',
    ar: 'متاجر Riftn | تسوّق مباشرة من صنّاع المحتوى',
    es: 'Tiendas Riftn | Compra directamente a los creadores',
    fr: 'Boutiques Riftn | Achetez auprès des créateurs',
    nl: 'Riftn-winkels | Koop direct van makers',
    tr: 'Riftn Mağazaları | Doğrudan üreticilerden satın alın',
  },
  '/work': { es: 'Riftn | Encuentra tareas pagadas o publica una recompensa' },
};

const descriptions = {
  '/jobs': 'Jobs at Riftn and verified companies. Interviews happen on Riftn video. Hiring? Get your own Careers page, free.',
  '/live-studio': 'Set up tip and follower alerts, goal bars and top supporter overlays for Riftn live streams from your phone, browser, capture card or encoder.',
  '/dehub-app': 'Download the official Riftn app from the App Store or Google Play. Follow creators, watch live streams and chat with your community at riftn.com.',
  '/': 'Riftn is an open source social network owned by its users. Share posts, watch videos, go live with your community and choose what appears in your feed.',
  '/builder': 'Describe an app in your Riftn messages. Preview the result, ask for changes in the same conversation and share a link that anyone can open in a browser.',
  '/creators': 'Apply to become a creator on Riftn. Publish videos, music and posts, host live streams and earn from subscriptions, audience tips and paid content.',
  '/docs/brand-guidelines': 'Use the Riftn logo, colours and wordmark consistently across websites, apps and promotional materials. Check the brand guidelines before publishing your design.',
  '/docs/contact': 'Find the right contact at Riftn for technical help, press enquiries, community questions or business partnerships. See where to send feedback on the platform.',
  '/docs/donate': 'Learn how to contribute to Riftn development and support the community building an open source social media platform.',
  '/docs/privacy': 'Read the Riftn privacy policy to understand what information the platform handles and how it uses your personal data.',
  '/docs/roadmap': 'Review the Riftn roadmap by milestone. See which features have shipped, what the team is working on now and what changes are planned for future releases.',
  '/docs/team': 'Meet the founders and team building Riftn and learn about their backgrounds in social media, gaming, entertainment and Web3.',
  '/docs/terms': 'Review the legal disclaimer for Riftn, including the risks and conditions that apply when using the platform and its token.',
  '/docs/terms-of-service': 'Read the terms for using Riftn. Check your duties as an account holder, the rules for publishing content and the conditions for accessing the platform.',
  '/docs/token/stake': 'Learn how token staking works on Riftn, how rewards are calculated and which platform features token holders can access by staking their tokens.',
  '/guides/feature-spotlight-ad-tech': 'Explore the advertising technology behind Riftn and how the platform connects campaigns with viewers and creators.',
  '/launchpad': 'Explore business tokens on Riftn Launchpad, browse projects that are already live and learn how to create a token for your own business.',
  '/stores': 'Browse art, merchandise, digital goods and services in Riftn Stores. Visit a creator’s shop, explore their listings or set up a store to sell your own work.',
};

const translatedDescriptions = {
  '/jobs': {
    ar: 'وظائف في Riftn وشركات موثّقة. تتم المقابلات عبر فيديو Riftn. توظّف؟ احصل على صفحة وظائف خاصة بك مجانًا.',
    es: 'Empleos en Riftn y empresas verificadas. Las entrevistas son por video de Riftn. ¿Contratas? Ten tu propia página de empleo, gratis.',
    fr: 'Offres chez Riftn et des entreprises vérifiées. Les entretiens se font en vidéo sur Riftn. Vous recrutez ? Créez votre page Carrières, gratuitement.',
    nl: 'Banen bij Riftn en geverifieerde bedrijven. Gesprekken gaan via Riftn-video. Zoek je mensen? Krijg gratis je eigen vacaturepagina.',
    tr: 'Riftn ve doğrulanmış şirketlerde işler. Görüşmeler Riftn videosunda yapılır. İşe mi alıyorsun? Kendi kariyer sayfanı ücretsiz aç.',
  },
  '/dehub-app': {
    ar: 'نزّل تطبيق Riftn الرسمي من App Store أو Google Play. تابع صنّاع المحتوى وشاهد البث المباشر وتحدّث مع مجتمعك على riftn.com.',
    es: 'Descarga la app oficial de Riftn en el App Store o Google Play. Sigue a creadores, mira directos y chatea con tu comunidad en riftn.com.',
    fr: 'Téléchargez Riftn sur l’App Store ou Google Play. Suivez des créateurs, regardez des directs et discutez avec votre communauté sur riftn.com.',
    nl: 'Download de officiële Riftn-app in de App Store of op Google Play. Volg makers, bekijk livestreams en chat met je community op riftn.com.',
    tr: 'Resmî Riftn uygulamasını App Store veya Google Play’den indirin. İçerik üreticilerini takip edin, canlı yayınları izleyin ve riftn.com’da sohbet edin.',
  },
  '/': {
    fr: 'Riftn est un réseau social open source qui appartient à ses utilisateurs. Publiez des vidéos, lancez des directs et échangez sans censure.',
    es: 'Riftn es una red social de código abierto que pertenece a sus usuarios. Publica videos, transmite en vivo y conversa sin censura.',
  },
  '/arcade/gods-eye': {
    ar: 'استكشف الكرة الأرضية على خريطة تفاعلية ثلاثية الأبعاد في Riftn، وانتقل بين المناطق وقرّب الصورة لمتابعة ما يجري حول العالم في الوقت الفعلي.',
  },
  '/arcade/spend': {
    ar: 'جرّب لعبة SPEND! في صالة ألعاب Riftn من متصفحك. تعرّف على قواعد اللعب، وارمِ النرد وراقب كيف تؤثر كل رمية في نتيجة الجولة.',
    tr: 'Riftn Arcade’de SPEND! zar oyununu tarayıcınızda açın. Kuralları inceleyin, zarları atın ve her atışın sonucu nasıl değiştirdiğini görün.',
  },
  '/creators': {
    ar: 'تقدّم لتصبح من صنّاع المحتوى على Riftn. انشر الفيديوهات والموسيقى والمنشورات، وابدأ بثًا مباشرًا واربح من الاشتراكات والإكراميات والمحتوى المدفوع.',
    tr: 'Riftn içerik üreticisi olmak için başvurun. Video ve müzik paylaşın, canlı yayın yapın ve aboneliklerden, bahşişlerden ve ücretli içeriklerden gelir elde edin.',
  },
  '/docs/brand-guidelines': {
    ar: 'تعرّف على طريقة استخدام اسم Riftn وشعار المنصة وألوانها في تصاميمك، وراجع إرشادات الهوية البصرية قبل نشر المواد على الويب أو في التطبيقات.',
    es: 'Consulta las normas de identidad visual de Riftn y aprende a utilizar el logotipo, los colores y el nombre de la marca en tus diseños y publicaciones.',
    nl: 'Bekijk hoe je het logo, de kleuren en de naam van Riftn gebruikt in je ontwerpen. Volg de richtlijnen voor een herkenbare huisstijl op websites en in apps.',
    tr: 'Riftn adını, logosunu ve renklerini tasarımlarınızda nasıl kullanacağınızı öğrenin. Uygulamalar ve web siteleri için görsel kimlik kurallarını inceleyin.',
  },
  '/docs/contact': {
    ar: 'اختر وسيلة التواصل المناسبة مع فريق Riftn للحصول على الدعم الفني أو مناقشة شراكة أو إرسال استفسار صحفي أو مشاركة ملاحظاتك حول المنصة.',
    es: 'Encuentra el canal adecuado para contactar con Riftn, pedir asistencia técnica, proponer una colaboración o enviar una consulta de prensa.',
    tr: 'Teknik yardım almak, iş ortaklığı önermek, basın sorularını iletmek veya görüşlerinizi paylaşmak için Riftn ekibine nasıl ulaşacağınızı öğrenin.',
  },
  '/docs/donate': {
    ar: 'تعرّف على طرق التبرع لمشروع Riftn مفتوح المصدر وكيف يمكنك دعم تطوير المنصة بالمشاركة في المجتمع أو المساهمة بخبرتك ووقتك.',
    es: 'Descubre cómo apoyar el desarrollo de Riftn con una donación o participando en la comunidad que mantiene este proyecto de código abierto.',
    fr: 'Découvrez comment faire un don pour soutenir le développement de Riftn et contribuer au projet open source avec les autres membres de la communauté.',
    nl: 'Ontdek hoe je met een donatie de ontwikkeling van Riftn steunt en hoe je zelf kunt bijdragen aan de gemeenschap rond het opensourceproject.',
    tr: 'Bir bağışla Riftn’ın geliştirilmesine nasıl destek verebileceğinizi ve açık kaynak projesine toplulukla birlikte nasıl katkıda bulunacağınızı öğrenin.',
  },
  '/docs/faq': {
    ar: 'تصفّح إجابات الأسئلة الشائعة عن Riftn، من إنشاء حساب واستخدام المنصة إلى فهم الرموز والمكافآت وطرق طلب المساعدة عند الحاجة.',
  },
  '/docs/overview': {
    zh: '了解 Riftn 这个由用户共同拥有的开源社交媒体协议，探索它的起源、功能以及社区如何参与开发。',
    zh_tw: '認識 Riftn 這個由使用者共同擁有的開放原始碼社群媒體協定，了解它的起源、功能及社群如何參與開發。',
  },
  '/docs/privacy': {
    ar: 'اقرأ سياسة الخصوصية في Riftn لتعرف ما هي البيانات التي تتعامل معها المنصة وكيف تستخدم هذه المعلومات عند إنشاء حساب واستخدام الخدمات.',
    es: 'Consulta la política de privacidad de Riftn para saber qué datos trata la plataforma y cómo usa tu información cuando creas una cuenta y utilizas sus servicios.',
    nl: 'Lees in het privacybeleid van Riftn welke gegevens het platform verwerkt en hoe het je persoonlijke informatie gebruikt wanneer je de diensten gebruikt.',
    tr: 'Riftn gizlilik politikasında platformun hangi kişisel verileri işlediğini ve hizmetleri kullanırken bilgilerinizi nasıl kullandığını inceleyin.',
  },
  '/docs/roadmap': {
    ar: 'تابع خارطة طريق Riftn وتعرّف على ما أطلقه الفريق بالفعل، وما يجري تطويره حاليًا، والميزات المخطط لها في الإصدارات القادمة من المنصة.',
    es: 'Consulta la hoja de ruta de Riftn. Revisa los cambios ya publicados, las funciones que están en desarrollo y los planes para las próximas versiones.',
    tr: 'Riftn yol haritasında tamamlanan çalışmaları, geliştirilmekte olan özellikleri ve gelecek sürümler için planlanan değişiklikleri inceleyin.',
  },
  '/docs/security': {
    ar: 'اطّلع على معلومات تدقيق CertiK لعقود Riftn الذكية واعرف كيف تتواصل مع الفريق للإبلاغ عن مشكلة أمنية وما التفاصيل التي تساعد في مراجعتها.',
  },
  '/docs/team': {
    tr: 'Riftn’ın kurucularını ve ekibini tanıyın. Sosyal medya, oyun, eğlence ve Web3 alanlarındaki deneyimlerinin platformu nasıl şekillendirdiğini öğrenin.',
  },
  '/docs/terms': {
    ar: 'اقرأ إخلاء المسؤولية وشروط استخدام Riftn، وراجع المخاطر والشروط المرتبطة باستخدام الخدمات المتاحة على المنصة ورموزها.',
    es: 'Lee el aviso legal de Riftn y las condiciones de uso de la plataforma. Revisa los riesgos y las limitaciones aplicables a sus servicios y al uso de tokens.',
    fr: 'Consultez les mentions légales de Riftn et les conditions d’utilisation de la plateforme, notamment les risques liés à ses services et à ses jetons.',
    nl: 'Lees de juridische informatie van Riftn en bekijk welke voorwaarden, beperkingen en risico’s gelden voor het gebruik van het platform en de token.',
    tr: 'Riftn’ın yasal uyarılarını ve kullanım koşullarını okuyun. Platformu ve tokenları kullanırken geçerli olan sınırlamaları ve riskleri gözden geçirin.',
  },
  '/docs/terms-of-service': {
    ar: 'راجع شروط خدمة Riftn والمسؤوليات التي تتحملها عند إنشاء حساب، والقواعد التي تنظّم مشاركة المحتوى واستخدام ميزات المنصة.',
    tr: 'Riftn hizmet şartlarını okuyun. Hesap sahiplerinin sorumluluklarını, içerik paylaşım kurallarını ve platforma erişim koşullarını inceleyin.',
  },
  '/docs/token/overview': {
    ar: 'تعرّف على استخدامات رصيد $RIFT داخل Riftn، والفرق بين الرصيد في التطبيق والرموز المتداولة، وأين يمكنك متابعة الإعلانات الرسمية عن الإطلاق.',
  },
  '/docs/token/stake': {
    ar: 'تعرّف على كيفية تحصيص الرموز على Riftn، وآلية حساب المكافآت، والمزايا التي يمكن لحاملي الرموز استخدامها على المنصة من خلال التحصيص.',
    nl: 'Lees hoe het staken van tokens op Riftn werkt, hoe beloningen worden berekend en welke functies je kunt gebruiken door tokens te staken.',
    tr: 'Riftn’da token staking işleminin nasıl çalıştığını, ödüllerin nasıl hesaplandığını ve token sahiplerinin hangi özelliklere erişebildiğini öğrenin.',
  },
  '/guides/feature-spotlight-ad-tech': {
    ar: 'اكتشف كيف تعمل الإعلانات الرقمية على Riftn، وكيف تتصل حملات المعلنين بالمشاهدين وصنّاع المحتوى عبر أدوات الإعلانات على المنصة.',
    es: 'Descubre cómo funciona la publicidad digital en Riftn y de qué manera se conectan los anunciantes, los espectadores y los creadores de contenido.',
    tr: 'Riftn’da dijital reklam teknolojisinin nasıl çalıştığını ve kampanyaların reklamverenleri, içerik üreticilerini ve izleyicileri nasıl buluşturduğunu öğrenin.',
  },
  '/guides/how-to-multistream-with-viewer-rewards-and-keep-subscribers': {
    nl: 'Leer hoe je op meerdere kanalen tegelijk uitzendt, kijkers beloont en je bestaande abonnees behoudt.',
  },
  '/guides/mint-posts-and-live-streams': {
    ar: 'تعرّف على خطوات سكّ المنشورات والبث المباشر على Riftn، ومكان تفعيل خيار السكّ عند النشر وكيفية التحقق من تسجيل المحتوى على سلسلة الكتل.',
  },
  '/guides/open-source-livestream-tools-with-built-in-watch-rewards': {
    nl: 'Vergelijk opensourcetools voor livestreams met ingebouwde kijkbeloningen en test hoe kijkers die beloningen ontvangen.',
  },
  '/guides/open-source-livestreaming-without-buying-a-token': {
    nl: 'Ontdek hoe je met opensourcesoftware een livestream opzet en je uitzending test zonder eerst tokens te kopen.',
  },
  '/guides/protect-your-live-community': {
    ar: 'إذا اختفى البث المباشر على Riftn، افحص الرابط وإشارة الاتصال وإعدادات البث. تعرّف على طريقة إبلاغ المشاهدين ومساعدتهم على العودة إلى القناة.',
    es: 'Si desaparece tu directo en Riftn, comprueba el enlace, la señal y el estado de la emisión. Avisa a tu comunidad y ayuda a los espectadores a volver.',
    nl: 'Is je livestream op Riftn verdwenen? Controleer de link, het signaal en de uitzending. Laat je kijkers weten hoe ze de stream weer kunnen vinden.',
    tr: 'Riftn canlı yayınınız kaybolduysa bağlantıyı, sinyali ve yayın durumunu kontrol edin. İzleyicilerinize haber verip yayını tekrar bulmalarına yardımcı olun.',
  },
  '/guides/riftn-vs-farcaster-decentralized-social-platform-comparison': {
    ar: 'قارن بين Riftn وFarcaster من منظور صنّاع المحتوى، من البث باستخدام OBS والدردشة المباشرة إلى نشر الروابط والوصول إلى جمهورك.',
    es: 'Compara Riftn y Farcaster para creadores. Revisa cómo se usan OBS, el chat en directo y los enlaces para compartir una emisión con tu audiencia.',
    nl: 'Vergelijk Riftn en Farcaster als maker. Bekijk hoe je met OBS uitzendt, met kijkers chat en een link naar je uitzending deelt met je volgers.',
    tr: 'İçerik üreticileri için Riftn ve Farcaster’ı karşılaştırın. OBS ile yayın yapmayı, canlı sohbeti ve izleyicilerle yayın bağlantısı paylaşmayı inceleyin.',
  },
  '/guides/riftn-vs-lens-protocol-dao-token-gated-content': {
    es: 'Compara Riftn y Lens para publicar contenido exclusivo de una DAO. Revisa cómo se comprueba la pertenencia y qué puede ver cada miembro.',
    nl: 'Vergelijk Riftn en Lens voor besloten DAO-berichten. Bekijk hoe je de toegang regelt en wat iemand met of zonder het vereiste token te zien krijgt.',
    tr: 'DAO üyelerine özel içerikler için Riftn ile Lens’i karşılaştırın. Token sahipliğinin nasıl doğrulandığını ve üyelerin hangi gönderileri görebildiğini inceleyin.',
  },
  '/guides/riftn-vs-nostr-censorship-resistance-token-incentives': {
    ar: 'قارن بين البث على Riftn واستخدام خوادم الترحيل في Nostr. تعرّف على كيفية وصول الجمهور إلى منشوراتك وما يمكنك فعله إذا انقطع البث.',
    es: 'Compara las emisiones de Riftn con la red de relés de Nostr. Descubre cómo llega tu vídeo a tu comunidad y qué opciones tienes si un canal deja de funcionar.',
    nl: 'Vergelijk livestreamen op Riftn met het gebruik van relays op Nostr. Lees hoe je kijkers je bereiken en wat je kunt doen als een kanaal wegvalt.',
    tr: 'Riftn’da canlı yayın ile Nostr’da aktarıcı seçimi arasında ne fark var? İçeriğin izleyicilere nasıl ulaştığını ve kesintilerde neler yapabileceğinizi öğrenin.',
  },
  '/pricing': {
    ar: 'قارن أسعار خطط Creator وUltra وTeam وScale لاستوديو Riftn بالدولار، وراجع الرصيد الذي توفره كل خطة والفروق بين الاشتراكات الشهرية والسنوية.',
    nl: 'Vergelijk Creator, Ultra, Team en Scale voor Riftn Creator Studio. Bekijk hoeveel credits je krijgt en kies tussen maandelijkse en jaarlijkse betaling.',
  },
  '/stream': {
    ar: 'ابدأ البث على Riftn من هاتفك أو عبر OBS، وتعرّف على طريقة مشاركة رابط البث مع متابعيك على TikTok وTwitch والتفاعل معهم في الدردشة المباشرة.',
    es: 'Emite en directo en Riftn desde el móvil o con OBS. Comparte el enlace con tus seguidores de TikTok y Twitch y conversa con el público durante la emisión.',
    tr: 'Telefonunuzdan veya OBS ile Riftn’da canlı yayın başlatın. Bağlantıyı TikTok ve Twitch takipçilerinizle paylaşın ve izleyicilerle sohbet edin.',
    nl: 'Start een livestream op Riftn vanaf je telefoon of met OBS. Deel de link met je volgers op TikTok en Twitch en praat tijdens de uitzending met je kijkers.',
  },
  '/work': {
    es: 'Explora las recompensas abiertas en Riftn, desde tareas en redes sociales y creación de clips hasta contratos de precio fijo. Publica tu propia oferta.',
  },
};

// Prefer complete sentences. If one sentence exceeds the budget, break at
// a word boundary and keep Unicode characters intact, including emoji.
function fit(text, limit, sentenceMin = 0) {
  const value = String(text || '').replace(/\s+/gu, ' ').trim();
  if (value.length <= limit) return value;
  const chars = Array.from(value);
  if (chars.length <= limit) return value;
  const prefix = chars.slice(0, limit).join('');
  if (sentenceMin) {
    const sentences = prefix.match(/^.*[.!?。！？؟](?=\s|$)/u)?.[0];
    if (sentences && Array.from(sentences).length >= sentenceMin) return sentences;
  }
  const cut = chars.slice(0, limit - 1).join('');
  const words = cut.replace(/\s+\S*$/u, '');
  const head = words.length >= cut.length * 0.68 ? words : cut;
  return head.replace(/[\s,.;:،؛|–—-]+$/u, '') + '…';
}

export function searchCopy(route, language, title, description) {
  const locale = (language || 'en').toLowerCase().replace('-', '_');
  const lang = locale.split('_')[0];
  const heading = (Object.hasOwn(titles, route) && Object.hasOwn(titles[route], lang) && titles[route][lang]) || title || '';
  const bare = heading.replace(/\s+[|–—]\s+Riftn$/iu, '');
  const shortTitle = fit(Array.from(heading).length > 70 ? bare : heading, 70);
  const local = Object.hasOwn(translatedDescriptions, route) ? translatedDescriptions[route] : {};
  let summary = (Object.hasOwn(local, locale) && local[locale]) || (Object.hasOwn(local, lang) && local[lang]) ||
    (lang === 'en' && Object.hasOwn(descriptions, route) && descriptions[route]) || description || '';
  if (lang === 'en' && /^\/(?:app\/)?stores\/[^/]+$/.test(route) && heading.endsWith(' | Riftn Stores')) {
    const name = heading.slice(0, -' | Riftn Stores'.length);
    const suffix = ' | Shop Directly from the Seller on Riftn';
    return {
      title: Array.from(heading).length < 40 ? name + suffix : shortTitle,
      description: withContext(summary, [
        `Visit ${name} on Riftn to browse the seller’s current listings, compare prices and open individual items to see the details before you order.`,
        `Shop at ${name} on Riftn. Browse available items, check prices and open a listing to view the details.`,
        'Browse the latest listings and prices in this shop on Riftn.',
        'Explore the store’s listings on Riftn.',
      ]),
    };
  }
  if (lang === 'en' && /^\/app\/communities\/[^/]+$/.test(route)) {
    summary = withContext(summary, [
      'Visit the community on Riftn to browse public posts, get to know the group and see what members are talking about.',
      'Browse community posts, follow updates and see what members are sharing on Riftn.',
      'Explore the latest community posts and conversations on Riftn.',
      'Browse community updates on Riftn.',
    ]);
  }
  // Several guides share the same one-line advice. Keep the subject visible
  // even when the reader sees only the description in search results.
  const subject = shortTitle.replace(/\s+[|–—]\s+Riftn$/iu, '');
  if (route === '/docs/overview' && summary.length < 90 && subject.length >= 36 && !summary.startsWith(subject)) {
    summary = subject + ' ' + summary;
  }
  if (route.startsWith('/guides/') && summary.length < 100 && subject && !summary.startsWith(subject)) {
    summary = subject + (/[?؟!。.]$/u.test(subject) ? ' ' : ' — ') + summary;
  }
  return { title: shortTitle, description: fit(summary, 160, route.startsWith('/guides/') ? 100 : 90) };
}

// Fit whole sentences around the public excerpt, leaving longer copy alone.
function withContext(text, options) {
  const lead = String(text || '').replace(/\s+/gu, ' ').trim();
  if (Array.from(lead).length >= 120) return fit(lead, 160, 120);
  const separator = !lead ? '' : /[.!?。！？؟…]$/u.test(lead) ? ' ' : ' · ';
  const suffix = options.find(line => Array.from(lead + separator + line).length <= 160);
  return suffix ? lead + separator + suffix : fit(lead, 160, 120);
}

export function profileSearchTitle(handle, displayName = '') {
  const user = handle.replace(/^@/, '').trim();
  const name = displayName.trim();
  const who = name && name.replace(/^@/, '').toLowerCase() !== user.toLowerCase()
    ? `${name} (@${user})` : '@' + user;
  const label = Array.from(who).length > 46 ? '@' + user : who;
  const formats = ['Posts, Videos and Live Streams', 'Posts and Videos', 'Posts'];
  const format = formats.find(text => Array.from(label + ' | ' + text + ' on Riftn').length <= 65);
  return fit(format ? label + ' | ' + format + ' on Riftn' : label + ' on Riftn', 70);
}

export function profileSummary(handle, bio) {
  const user = handle.replace(/^@/, '').trim();
  if (!user) return fit(bio, 160, 120);
  return withContext(bio, [
    `Explore posts, videos and live streams from @${user} on Riftn. Visit the profile and follow this creator for new updates in your feed.`,
    `Visit @${user} on Riftn to browse posts, videos and live streams and follow new updates in your feed.`,
    `See posts, videos and live streams from @${user} on Riftn.`,
    'Follow this creator for new posts on Riftn.',
    'Browse this creator’s posts on Riftn.',
  ]);
}

// Keep legacy uploads resolvable without advertising their storage filenames.
export function readableSlug(slug) {
  if (typeof slug !== 'string' || /^(soundtrack-|untitled-|vid-|img-|dsc-)|-(mp4|mp3|webm|mov|jpeg|jpg|png)(-|$)/i.test(slug)) return '';
  return slug;
}

export function postSummary(title, summary, id) {
  const lead = summary.trim() || title;
  return withContext(lead, [
    `Open the post on Riftn to see the original publication, explore the creator’s profile and follow their latest updates in your feed.`,
    `View the post on Riftn, explore the creator’s profile and follow their latest updates in your feed.`,
    `Visit the post on Riftn and discover more from the creator.`,
    'Explore more posts from this creator on Riftn.',
    'Browse this creator’s posts on Riftn.',
  ]);
}

export function requestPreview(name, text, status) {
  const suffix = Array.from(name).length < 23 ? ' | Community Request on Riftn' : ' | Build on Riftn';
  const title = fit(name, 70 - suffix.length) + suffix;
  const description = withContext(text || name, [
    `This community request is marked ${status} on the Riftn roadmap. Review the proposal, its votes and the discussion on the public board.`,
    `Status on Riftn: ${status}. Review the proposal, community votes and discussion on the requests board.`,
    'See the status, votes and discussion on the Riftn requests board.',
    'Track this request on the Riftn roadmap.',
  ]);
  return { title, description };
}

export function listingPreview(name, storeName, text) {
  const label = name + ', ' + storeName;
  const suffix = Array.from(label).length < 24 ? ' | Product Details on Riftn Stores' : ' on Riftn';
  const title = fit(label, 70 - suffix.length) + suffix;
  const description = withContext(text, [
    `View ${name} from ${storeName} on Riftn. Check the current price and availability and explore other listings from the same seller.`,
    `Check the price and availability of ${name} from ${storeName} and browse the seller’s other items on Riftn.`,
    'Check the current price and availability on Riftn and explore more listings from the same seller.',
    'View the price and availability in the seller’s Riftn store.',
    'Check availability on Riftn.',
  ]);
  return { title, description };
}

export function proposalSummary(description, status, votes) {
  return withContext(description, [
    `This Riftn proposal is marked ${status} and has ${votes} ${votes === 1 ? 'vote' : 'votes'}. Read the discussion and review the voting results on the governance page.`,
    `See the ${status} proposal, votes and community discussion on Riftn’s governance page.`,
    'Read the debate and check the vote on the Riftn governance page.',
    'View the proposal and votes on Riftn.',
  ]);
}

const escapeText = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = value => value.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Some indexable post pages have a public preview but no readable thread.
// Use only existing search tags. Leave share cards and page content alone.
function previewDescription(html) {
  return html.replace(/(<meta name="description" content=")([^"]*)"/i, (tag, start, raw) => {
    const caption = plain(raw).replace(/\s+/gu, ' ').trim();
    const length = Array.from(caption).length;
    if (length >= 25 && length <= 160) return tag;
    let text = caption;
    if (length < 25) {
      const title = plain(html.match(/<title>([^<]*)<\/title>/i)?.[1] || '')
        .replace(/^Post #\d+ (by .+ on Riftn|on Riftn)$/, 'Post $1').replace(/\s+/gu, ' ').trim();
      text = title.includes(caption) ? title : [caption, title].filter(Boolean).join(' · ');
      if (Array.from(text).length < 25) text = withContext(text, ['View the post preview on Riftn.']);
    }
    return start + escapeText(fit(text, 160, 120)) + '"';
  });
}

export function searchDocument(html, route, language, postId = '', handle = '', stream = false, catalogPage = false) {
  if (!postId && /^\/app\/post\/[^/]+$/.test(route)) return previewDescription(html);
  const community = /^\/app\/communities\/[^/]+$/.test(route);
  if (!catalogPage && !community && !Object.hasOwn(titles, route) && !Object.hasOwn(descriptions, route) && !Object.hasOwn(translatedDescriptions, route) && !postId && !handle) return html;
  const original = plain(html.match(/<title>([^<]*)<\/title>/i)?.[1] || '');
  const summary = plain(html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || '');
  let { title, description } = searchCopy(route, language, original, summary);
  if (postId) {
    title = title.replace(/^Post #\d+ (by .+ on Riftn|on Riftn)$/, 'Post $1') || 'Community post on Riftn';
    // Use the existing public caption when the renderer supplied only a byline.
    // Keep the author's name intact when fitting the excerpt.
    if (!stream && /^Post by .+ on Riftn$/.test(title) && Array.from(title).length < 30) {
      const byline = 'Community post' + title.slice(4);
      const caption = summary.split(' · ')[0].trim();
      if (caption && !/^Post (?:#\d+ |by |on Riftn)/i.test(caption) && !/^https?:\/\//i.test(caption)) {
        title = fit(caption, 70 - Array.from(byline).length - 3) + ' | ' + byline;
      }
    }
    if (!stream) description = postSummary(title, summary, postId);
    if (!/<h1\b/i.test(html)) {
      const container = /<main\b/i.test(html) ? /<main\b[^>]*>/i : /<body\b[^>]*>/i;
      html = html.replace(container, tag => tag + '<h1>' + escapeText(title) + '</h1>');
    }
    // Keep existing image descriptions, including intentionally empty alt.
    html = html.replace(/<img\b[^>]*>/gi, tag => /\salt\s*=/i.test(tag) ? tag :
      tag.replace(/^<img/i, () => '<img alt="' + escapeText(title) + '"'));
  } else if (handle) {
    const display = original.match(/^(.+) \(@[^)]+\) on Riftn$/i)?.[1];
    if (display || original.startsWith('@') || title.length < 30) title = profileSearchTitle(handle, display);
    description = profileSummary(handle, summary);
  }
  if (title !== original) html = html
    .replace(/<title>[^<]*<\/title>/i, () => '<title>' + escapeText(title) + '</title>')
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]*"/gi, (_, start) => start + escapeText(title) + '"');
  if (description !== summary) html = html.replace(/(<meta (?:property|name)="(?:description|og:description|twitter:description)" content=")[^"]*"/gi,
    (_, start) => start + escapeText(description) + '"');
  return html;
}
