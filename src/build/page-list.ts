/**
 * The code of a page that is opened by its own address.
 *
 * index.html asked for the app and its frame only, so a page such as Explore
 * or Build asked for its own code and answers after the whole app had started,
 * and showed nothing until then. These are asked for together with the app.
 *
 * Keyed by the first part of the address, with or without `/app` in front
 * (`/explore`, `/app/explore`, `/app/settings/privacy`). A page that is missing
 * here still works, it only loads in turn as before.
 */
interface Page {
  /** Where its code starts. */
  code: string;
  /** Its name in src/data/page-bones, when that isn't its address. */
  bones?: string;
  /**
   * The first answers a visitor's page asks for, exactly as it asks (a
   * different spelling is only fetched twice). Under https://api.dehub.io/api/,
   * or a public read of the database (`rest/v1/…`, see simpleReads.ts).
   * `{week}` is a week ago, as src/lib/topic-period.ts has it.
   */
  data?: string[];
  /** Its first answer is a list of posts: their first pictures are asked for the moment it is there. */
  posts?: 'cards' | 'wall';
}

export const PAGE_CODE: Record<string, Page> = {
  accounts: { code: 'pages/app/AccountsPage.tsx' },
  ads: { code: 'pages/app/AdsPage.tsx' },
  advertise: { code: 'pages/AdvertisePage.tsx' },
  affiliate: { code: 'pages/app/AffiliatePage.tsx' },
  agents: { code: 'pages/app/AgentsPage.tsx' },
  arcade: { code: 'pages/app/ArcadePage.tsx', data: ['square', 'games/arcade-listings'] },
  assistant: { code: 'pages/app/AssistantPage.tsx' },
  bookmarks: { code: 'pages/app/BookmarksPage.tsx' },
  build: { code: 'pages/app/FeaturesPage.tsx', bones: 'features' },
  buy: { code: 'pages/app/BuyCoinsPage.tsx' },
  careers: { code: 'pages/app/CareersPage.tsx' },
  communities: { code: 'pages/app/CommunitiesPage.tsx', data: ['rest/v1/communities?select=*&order=member_count.desc&limit=100'] },
  compare: { code: 'pages/app/ComparePage.tsx' },
  connect: { code: 'pages/ConnectPage.tsx' },
  dao: { code: 'pages/app/DaoPage.tsx' },
  depin: { code: 'pages/DePinPage.tsx' },
  download: { code: 'pages/DownloadPage.tsx' },
  events: { code: 'pages/app/EventsPage.tsx' },
  explore: {
    code: 'pages/app/ExplorePage.tsx',
    data: ['get_categories', 'superpowers/trending-topic', 'superpowers/front-row', 'live?page=1&unit=200&sortMode=recent',
      'rest/v1/rpc/category_counts?p_since={week}', 'rest/v1/rpc/category_counts?',
      'rest/v1/ticker_searches?select=symbol%2Csearch_count&order=search_count.desc&limit=10'],
  },
  features: { code: 'pages/app/FeaturesPage.tsx' },
  feedbuilder: { code: 'pages/PromptLanding.tsx' },
  fractions: { code: 'pages/app/FractionsPage.tsx' },
  governance: { code: 'pages/app/GovernancePage.tsx' },
  guide: { code: 'pages/GuidePage.tsx' },
  images: {
    code: 'components/app/feeds/ImagesFeed.tsx',
    data: ['feed?page=1&limit=12&sortBy=createdAt&sortOrder=desc&postType=feed-images&status=all'],
    posts: 'wall',
  },
  jobs: { code: 'pages/app/CareersPage.tsx', bones: 'careers' },
  leaderboard: { code: 'pages/app/LeaderboardPage.tsx', data: ['leaderboard?sort=holdings'] },
  messages: { code: 'pages/app/MessagesPage.tsx' },
  music: {
    code: 'pages/app/MusicPage.tsx',
    data: [
      'superpowers/front-row',
      'feed?page=1&limit=12&sortBy=views&sortOrder=desc&postType=audio&status=all',
      'feed?page=1&limit=12&sortBy=views&sortOrder=desc&postType=feed-audio&status=all',
      'feed?page=1&limit=20&sortBy=views&sortOrder=desc&category=Music&postType=video&status=all',
    ],
  },
  notifications: { code: 'pages/app/NotificationsPage.tsx' },
  premium: { code: 'pages/Premium.tsx' },
  pricing: { code: 'pages/PricingPage.tsx' },
  raffle: { code: 'pages/RafflePage.tsx' },
  settings: { code: 'pages/app/SettingsPage.tsx' },
  shorts: {
    code: 'components/app/feeds/ShortsFeed.tsx',
    data: [
      'feed?page=1&limit=12&sortBy=createdAt&sortOrder=desc&postType=video&status=all',
      'feed?page=1&limit=12&sortBy=createdAt&sortOrder=desc&postType=feed-images&status=all&search=soundtrack',
      'live?page=1&unit=200&sortMode=recent',
    ],
  },
  stages: { code: 'pages/app/StagesPage.tsx', data: ['square'] },
  stats: { code: 'pages/app/StatsPage.tsx', data: ['stats/users'] },
  stores: { code: 'pages/app/StoresPage.tsx' },
  tv: { code: 'pages/app/TVPage.tsx' },
  usernames: { code: 'pages/app/UsernamesPage.tsx' },
  videos: {
    code: 'components/app/feeds/VideosFeed.tsx',
    data: ['feed?page=1&limit=12&sortBy=createdAt&sortOrder=desc&postType=video&status=all', 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&postType=video&status=all'],
    posts: 'cards',
  },
  wallet: { code: 'pages/app/FullWalletPage.tsx' },
  work: { code: 'pages/app/WorkPage.tsx' },
};
