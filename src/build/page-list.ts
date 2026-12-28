/**
 * The code of a page that is opened by its own address.
 *
 * index.html asked for the app and its frame only, so a page such as Explore
 * or Build asked for its own code and answers after the whole app had started,
 * and showed nothing until then. These are asked for together with the app.
 *
 * Keyed by the first part of the address, with or without `/app` in front
 * (`/explore`, `/app/explore`, `/app/settings/privacy`). One Stage or one
 * community (`/stages/60`) is `<part>-one`. A page that is missing here still
 * works, it only loads in turn as before.
 */
/** One line of text, or one paragraph. */
export interface PageWords {
  text: string;
  /** CSS `font` without the family: weight, size and line height as on the page. */
  type: string;
  /** How wide it is there: that is how its line is found among the measured ones. Of a paragraph, the first line. */
  width: number;
  /** CSS `letter-spacing`, when the page sets one. */
  spacing?: string;
  /** In the middle of the page. Otherwise it keeps its distance from the left edge. */
  centred?: true;
  /** The measured shapes are in whole pixels: how much lower the line really stands. */
  nudge?: number;
  /** A paragraph: how many lines it takes. It breaks them itself, with the same margin on both sides. */
  lines?: number;
  /** Fainter than a heading: CSS `opacity`. */
  faint?: number;
}

interface Page {
  /** Where its code starts. */
  code: string;
  /** Its name in src/data/page-bones, when that isn't its address. */
  bones?: string;
  /** Nothing of the app stands beside it, so its shape is drawn on computers too. */
  wide?: true;
  /**
   * The first answers a visitor's page asks for, exactly as it asks (a
   * different spelling is only fetched twice). Under https://api.dehub.io/api/,
   * or a public read of the database (`rest/v1/…`, see simpleReads.ts).
   * `{week}` is a week ago, as src/lib/topic-period.ts has it.
   */
  data?: string[];
  /** The one row of the database it is about: `{id}` is the last part of the address. Handed over by src/lib/page-posts.ts. */
  row?: string;
  /** What puts that row's words into the page's early shape (src/boot/page-row.ts). */
  fill?: 'fillStage' | 'fillCommunity';
  /** Its first answer is a list of posts: their first pictures are asked for the moment it is there. `drawn`: `fill` draws them. */
  posts?: 'cards' | 'wall' | 'drawn';
  /**
   * Headings that are the same for everybody: these stand there as words from
   * the start, not as a grey bar. A heading that is larger in some themes is
   * listed once for each size.
   */
  words?: PageWords[];
  /** The picture everybody sees first on it: it stands where the shape has its largest one. */
  picture?: string;
  /** It needs nothing of the app's frame around it. */
  alone?: true;
  /** It opens on the Arcade street, for whoever has 3D (likelyStreet): in the dark, with this code besides, and on a phone these pictures. */
  night?: { code: string[]; pictures: string[] };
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

/** The street is shown once the pictures of its first four buildings are up (street/world.ts), on a phone the small ones. */
export const STREET_FRONT = ['tide-crown-2', 'street-slayer', 'faultline', 'claude-of-duty-3'].map((art) => `/arcade/${art}.w640.webp`);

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
  apk: { code: 'pages/DownloadPage.tsx', bones: 'download' },
  apps: {
    code: 'pages/app/AppsPage.tsx',
    data: ['rest/v1/miniapp_scores?select=day&order=day.desc&limit=1'],
  },
  arcade: {
    code: 'pages/app/ArcadePage.tsx', data: ['square', 'games/arcade-listings'],
    night: { code: ['components/app/arcade/ArcadeStreet.tsx'], pictures: STREET_FRONT },
  },
  // /arcade/street, which the phone app shows inside its own Arcade screen.
  'arcade-one': {
    code: 'pages/ArcadeStreetPage.tsx', alone: true, data: ['square', 'games/arcade-listings'],
    night: { code: [], pictures: STREET_FRONT },
  },
  assistant: { code: 'pages/app/AssistantPage.tsx' },
  bookmarks: { code: 'pages/app/BookmarksPage.tsx' },
  books: { code: 'pages/app/BooksPage.tsx', data: ['books/home'] },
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
  christmasjackpot: {
    code: 'pages/app/JackpotPage.tsx', bones: 'jackpot',
    data: ['jackpot/xmas-2026', 'jackpot/xmas-2026/participants?limit=2000&offset=0'],
  },
  cinema: { code: 'pages/CinemaPage.tsx' },
  communities: { code: 'pages/app/CommunitiesPage.tsx', data: ['rest/v1/communities?select=*&order=member_count.desc&limit=100'] },
  'communities-one': {
    code: 'pages/app/CommunityPage.tsx', bones: 'community', row: 'communities?select=*&slug=eq.{id}', fill: 'fillCommunity',
    data: ['feed?page=1&limit=20&sortBy=createdAt&sortOrder=desc&category={id}&status=all'], posts: 'drawn',
  },
  compare: { code: 'pages/app/ComparePage.tsx' },
  connect: { code: 'pages/ConnectPage.tsx' },
  converter: {
    code: 'pages/YoutubeImportPage.tsx',
    words: [
      ...[346, 331].map((width) => ({
        text: 'Imports follow our copyright policy: rights holders can ask us to take anything down.', type: '400 12px/16px', width, lines: 2, faint: 0.7,
      })),
    ],
  },
  creator: { code: 'pages/app/CreatorPage.tsx', wide: true },
  dao: { code: 'pages/app/DaoPage.tsx' },
  debates: {
    code: 'pages/app/DebatesPage.tsx',
    data: ['rest/v1/debates?select=id%2Ctitle%2Cside_a%2Cside_b%2Ccreator_wallet%2Ccreator_username%2Cmoderator%2Ctime_limit_minutes%2Caudience_votes%2Ccreated_at%2Cactive_at&order=active_at.desc&limit=60'],
  },
  depin: { code: 'pages/DePinPage.tsx' },
  dex: { code: 'pages/app/DexPage.tsx' },
  download: { code: 'pages/DownloadPage.tsx' },
  earnings: { code: 'pages/app/EarningsPage.tsx' },
  events: { code: 'pages/app/EventsPage.tsx' },
  explore: {
    code: 'pages/app/ExplorePage.tsx',
    data: ['get_categories', 'superpowers/trending-topic', 'superpowers/front-row', 'live?page=1&unit=200&sortMode=recent',
      'rest/v1/rpc/category_counts?p_since={week}', 'rest/v1/rpc/category_counts?',
      'rest/v1/ticker_searches?select=symbol%2Csearch_count&order=search_count.desc&limit=10'],
  },
  features: { code: 'pages/app/FeaturesPage.tsx' },
  feedback: { code: 'pages/app/FeedbackPage.tsx' },
  feedbuilder: { code: 'pages/PromptLanding.tsx' },
  files: { code: 'pages/app/MyFilesPage.tsx' },
  filters: { code: 'pages/app/FiltersPage.tsx', data: ['filters?sort=popular'] },
  fractions: {
    code: 'pages/app/FractionsPage.tsx',
    data: [
      'market/orders?kind=listing&sort=new&limit=24&offset=0', 'market/collections?limit=12', 'market/showcase?limit=30',
      'market/opensea?chainId=8453', 'market/opensea?chainId=1', 'market/opensea?chainId=137',
    ],
  },
  friends: { code: 'pages/app/FriendsPage.tsx' },
  glossary: { code: 'pages/app/GlossaryPage.tsx' },
  governance: { code: 'pages/app/GovernancePage.tsx' },
  guide: { code: 'pages/GuidePage.tsx' },
  images: {
    code: 'components/app/feeds/ImagesFeed.tsx',
    data: ['feed?page=1&limit=12&sortBy=createdAt&sortOrder=desc&postType=feed-images&status=all'],
    posts: 'wall',
  },
  jobs: { code: 'pages/app/CareersPage.tsx', bones: 'careers' },
  launchpad: {
    code: 'pages/app/LaunchpadPage.tsx',
    data: [
      'rest/v1/launchpad_tokens?select=*&limit=100&order=created_at.desc',
      'rest/v1/launchpad_tokens?select=*&order=volume_24h.desc&limit=20',
      'rest/v1/launchpad_trades?select=*&order=created_at.desc&limit=30',
    ],
  },
  leaderboard: { code: 'pages/app/LeaderboardPage.tsx', data: ['leaderboard?sort=holdings'] },
  messages: { code: 'pages/app/MessagesPage.tsx' },
  moderation: { code: 'pages/app/ModerationPage.tsx', data: ['decentralized-moderation', 'decentralized-moderation/appeals?status=open&page=1&limit=20'] },
  music: {
    code: 'pages/app/MusicPage.tsx',
    data: [
      'superpowers/front-row',
      'feed?page=1&limit=12&sortBy=views&sortOrder=desc&postType=audio&status=all',
      'feed?page=1&limit=12&sortBy=views&sortOrder=desc&postType=feed-audio&status=all',
      'feed?page=1&limit=20&sortBy=views&sortOrder=desc&category=Music&postType=video&status=all',
    ],
  },
  nftmarket: {
    code: 'pages/app/NftMarketProPage.tsx',
    data: ['market/discover?mode=trending&period=24h&chain=&rich=1', 'market/collections?limit=12', 'market/activity?limit=40'],
  },
  notifications: { code: 'pages/app/NotificationsPage.tsx' },
  packs: { code: 'pages/app/PacksPage.tsx' },
  planned: { code: 'pages/app/PlannedPage.tsx' },
  playcoins: { code: 'pages/app/PlayCoinsPage.tsx' },
  gpu: { code: 'pages/app/GpuPage.tsx' },
  podcasters: { code: 'pages/app/PodcastersPage.tsx' },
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
  'stages-one': { code: 'pages/app/StageDeepLinkPage.tsx', bones: 'stage', row: 'audio_spaces?select=*&short_id=eq.{id}', fill: 'fillStage' },
  stake: { code: 'pages/app/StakingPage.tsx', data: ['app-tokens/config', 'app-tokens/staking/stats'] },
  stats: { code: 'pages/app/StatsPage.tsx', data: ['stats/users'] },
  stores: { code: 'pages/app/StoresPage.tsx' },
  superpowers: { code: 'pages/app/SuperPowersPage.tsx', data: ['superpowers/tiers'] },
  'top-100': { code: 'pages/app/Top100CryptosPage.tsx' },
  tv: { code: 'pages/app/TVPage.tsx' },
  'tv-app': {
    code: 'pages/app/TvAppPage.tsx', picture: '/tv-app/live.webp',
    words: [
      { text: 'Riftn on your TV', type: '700 22px/27.5px', width: 168 },
      ...[352, 336].map((width) => ({
        text: 'Videos, Shorts, lives with chat, Stages and hundreds of free TV channels, made for your remote. No account needed to watch.',
        type: '400 14px/19.25px', width, lines: 3, faint: 0.8,
      })),
    ],
  },
  usernames: { code: 'pages/app/UsernamesPage.tsx' },
  videos: {
    code: 'components/app/feeds/VideosFeed.tsx',
    data: ['feed?page=1&limit=12&sortBy=createdAt&sortOrder=desc&postType=video&status=all', 'feed?page=1&limit=10&sortBy=createdAt&sortOrder=desc&postType=video&status=all'],
    posts: 'cards',
  },
  wallet: { code: 'pages/app/FullWalletPage.tsx' },
  week: { code: 'pages/app/MyWeekPage.tsx' },
  work: { code: 'pages/app/WorkPage.tsx' },
};
