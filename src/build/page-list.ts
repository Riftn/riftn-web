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
/** One line of text. */
export interface PageWords {
  text: string;
  /** CSS `font` without the family: weight, size and line height as on the page. */
  type: string;
  /** How wide it is there: that is how its line is found among the measured ones. */
  width: number;
  /** CSS `letter-spacing`, when the page sets one. */
  spacing?: string;
  /** In the middle of the page. Otherwise it keeps its distance from the left edge. */
  centred?: true;
  /** The measured shapes are in whole pixels: how much lower the line really stands. */
  nudge?: number;
}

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
  /**
   * Headings that are the same for everybody: these stand there as words from
   * the start, not as a grey bar. A heading that is larger in some themes is
   * listed once for each size.
   */
  words?: PageWords[];
  /** What a member sees on it the moment it opens, over the whole screen. */
  opens?: {
    /** On black, around their face (`img`), until the app draws the same. */
    look: string;
    code: string[];
    fonts: string[];
    /** The one answer that is theirs, asked for with their token. `{tz}` is their time zone. */
    mine: string;
  };
}

export const PAGE_CODE: Record<string, Page> = {
  // /<link>/2026wrapup. The digits keep it apart from a member called "wrapup".
  '2026wrapup': {
    code: 'pages/app/YourYearPage.tsx', bones: 'wrapup',
    words: [{ text: 'Sign in to see your 2026', type: '600 15px/22.5px', width: 170, centred: true, nudge: 0.25 }],
    opens: {
      // StoryLoading, whose styles come with the app ([data-sv-loading] in stories.css).
      look: '<style>[data-early] img{position:absolute;left:calc(50% - 33px);top:calc(50% - 33px);width:66px;height:66px;clip-path:circle();object-fit:cover}'
        + '[data-early]::before{content:"";position:absolute;left:calc(50% - 40px);top:calc(50% - 40px);width:80px;height:80px;background:conic-gradient(rgb(255 255 255/.12) 90deg,#fff 355deg,transparent);'
        + 'mask:radial-gradient(closest-side,#0000 calc(100% - 3.5px),#000 calc(100% - 3px) 100%,#0000);animation:early 1.2s linear infinite}@keyframes early{to{transform:rotate(360deg)}}</style>',
      code: ['components/app/stories/StoriesHost.tsx', 'components/app/stories/StoryViewer.tsx', 'components/app/stories/year/YearPage.tsx'],
      fonts: ['/fonts/jetbrains-mono/latin.woff2'],
      mine: 'post-stats/year?year=2026&tz={tz}',
    },
  },
  accounts: { code: 'pages/app/AccountsPage.tsx' },
  ads: { code: 'pages/app/AdsPage.tsx' },
  advertise: { code: 'pages/AdvertisePage.tsx' },
  affiliate: { code: 'pages/app/AffiliatePage.tsx' },
  agents: { code: 'pages/app/AgentsPage.tsx' },
  arcade: { code: 'pages/app/ArcadePage.tsx', data: ['square', 'games/arcade-listings'] },
  assistant: { code: 'pages/app/AssistantPage.tsx' },
  bookmarks: { code: 'pages/app/BookmarksPage.tsx' },
  build: {
    code: 'pages/app/FeaturesPage.tsx', bones: 'features',
    words: [
      { text: 'Build', type: '700 30px/36px', width: 70, spacing: '-.6px' },
      { text: 'Build', type: '700 20px/28px', width: 49, nudge: 0.5 },
      { text: 'What should we build next?', type: '600 16px/24px', width: 209, nudge: -0.5 },
      { text: 'Top builders', type: '600 15px/22.5px', width: 87, nudge: 1 },
    ],
  },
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
