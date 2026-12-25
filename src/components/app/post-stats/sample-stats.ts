import type { BestTimes, PostStats } from '@/lib/api/dehub/post-stats';

/** Example numbers for the state gallery. Not anyone's real post. */
const hourlyIn = [3,14,40,58,62,48,38,30,25,20,17,26,40,60,150,120,78,52,34,20,12,8,6,5,7,9,12,14,20,29,38,46,62,70,55,39,27,20,16,12,9,7,5,5,4,5,7,8];
const hourlyOut = hourlyIn.map((v) => Math.round(v * 0.45));

export const SAMPLE_POST_STATS: PostStats = {
  tokenId: 777,
  postedAt: new Date(Date.now() - 50 * 3_600_000).toISOString(),
  postType: 'video',
  duration: 190,
  reach: { people: 1240, signedIn: 860, signedOut: 380, plays: 1910, playsSignedIn: 1290, playsSignedOut: 620, repeats: 670, totalViews: 2410, badgeWeight: 500, agents: 0, listens: 0 },
  badges: [
    { tier: 12, name: 'Megalodon', people: 4 },
    { tier: 9, name: 'Great White Shark', people: 11 },
    { tier: 6, name: 'Crocodile', people: 38 },
    { tier: 3, name: 'Giant Tortoise', people: 72 },
    { tier: 0, name: 'Crab', people: 145 },
    { tier: -1, name: null, people: 590 },
  ],
  devices: { ios: 352, android: 284, web: 224, unknown: 0 },
  hourly: { start: new Date(Date.now() - 50 * 3_600_000).toISOString(), signedIn: hourlyIn, signedOut: hourlyOut },
  daily: {
    days: ['2026-12-01', '2026-12-02', '2026-12-03'],
    signedIn: [520, 250, 90],
    signedOut: [230, 110, 40],
    likes: [60, 28, 13],
    likesWeighted: [110, 52, 20],
    tips: [6000, 2500, 1000],
  },
  sources: {
    since: '2026-12-10T00:00:00.000Z',
    ranges: {
      '24h': { impressions: 640, views: 210, bySource: { feed: 98, link: 51, profile: 30, search: 18, notification: 9, chat: 4 } },
      '7': { impressions: 3900, views: 1290, bySource: { feed: 620, link: 270, profile: 180, search: 116, notification: 60, chat: 44 } },
      '30': { impressions: 5800, views: 1900, bySource: { feed: 912, link: 399, profile: 266, search: 171, notification: 90, chat: 62 } },
      '90': { impressions: 5800, views: 1900, bySource: { feed: 912, link: 399, profile: 266, search: 171, notification: 90, chat: 62 } },
      all: { impressions: 5800, views: 1900, bySource: { feed: 912, link: 399, profile: 266, search: 171, notification: 90, chat: 62 } },
    },
    daily: {
      imp: [2600, 2200, 1000],
      src: { feed: [420, 330, 162], link: [190, 150, 59], profile: [110, 100, 56], search: [70, 60, 41], notification: [40, 30, 20], chat: [20, 25, 17] },
    },
  },
  engaged: {
    kind: 'watch',
    since: null,
    ranges: {
      '24h': { sessions: 160, seconds: 15_100, avgSeconds: 94, finishedPct: 28 },
      '7': { sessions: 1210, seconds: 125_800, avgSeconds: 104, finishedPct: 31 },
      '30': { sessions: 1480, seconds: 150_960, avgSeconds: 102, finishedPct: 31 },
      '90': { sessions: 1480, seconds: 150_960, avgSeconds: 102, finishedPct: 31 },
      all: { sessions: 1480, seconds: 150_960, avgSeconds: 102, finishedPct: 31 },
    },
    daily: { sessions: [780, 480, 220], seconds: [81_120, 48_000, 21_840], finished: [250, 145, 64] },
  },
  watching: {
    all: { plays: 1480, avgSeconds: 102, finishedPct: 31, retention: [100,92,78,70,66,63,61,59,57,55,54,52,51,49,48,46,45,43,41,36,31], biggestDropAt: 5, biggestDropPct: 14 },
    signedIn: { plays: 1010, avgSeconds: 114, finishedPct: 35, retention: [], biggestDropAt: 5, biggestDropPct: 12 },
    signedOut: { plays: 470, avgSeconds: 77, finishedPct: 22, retention: [], biggestDropAt: 5, biggestDropPct: 19 },
  },
  engagement: {
    likes: 182, likers: 101, dislikes: 3, comments: 46, saves: 38, reposts: 12, quotes: 4,
    reactions: { like: 140, love: 30, hot: 12 },
    shares: { signedIn: 21, signedOut: 9 },
    linkClicks: { signedIn: 64, signedOut: 41 },
    profileTaps: { signedIn: 88, signedOut: 27 },
  },
  followers: { gained: 14, viewersWhoFollow: 327, viewersNew: 533 },
  money: {
    tips: 9500, tippers: 5, ppvBuyers: 0, ppvRevenue: 0,
    topSupporters: [
      { address: '0x1111111111111111111111111111111111111111', username: 'mal', displayName: 'mal', avatarImageUrl: null, amount: 5000 },
      { address: '0x2222222222222222222222222222222222222222', username: 'r2r', displayName: 'r2r', avatarImageUrl: null, amount: 2000 },
      { address: '0x3333333333333333333333333333333333333333', username: 'kai', displayName: 'kai', avatarImageUrl: null, amount: 1500 },
    ],
  },
  usual: { posts: 20, people: 540, likes: 96, comments: 33, reposts: 12, saves: 12.3 },
  earnings: {
    totals: { tips: 6200, ppv: 1800, ads: 400, fractionSales: 1100, gross: 9500, fees: 475, holders: 2200, net: 6825 },
    daily: {
      tips: [4000, 1700, 500], ppv: [900, 600, 300], ads: [0, 0, 400], fractionSales: [0, 1100, 0],
      fees: [300, 125, 50], holders: [1200, 700, 300],
    },
    supply: 100,
    payers: 5,
    moves: [
      { kind: 'ad', amount: 400, at: new Date(Date.now() - 2 * 3_600_000).toISOString(), from: null, username: null, displayName: null },
      { kind: 'holders', amount: -2200, at: new Date(Date.now() - 20 * 3_600_000).toISOString(), from: null, username: null, displayName: null, holders: 3 },
      { kind: 'fraction_sale', amount: 1100, at: new Date(Date.now() - 26 * 3_600_000).toISOString(), from: '0x2222222222222222222222222222222222222222', username: 'r2r', displayName: 'r2r' },
      { kind: 'ppv', amount: 300, at: new Date(Date.now() - 40 * 3_600_000).toISOString(), from: '0x3333333333333333333333333333333333333333', username: 'kai', displayName: 'kai' },
      { kind: 'tip', amount: 5000, at: new Date(Date.now() - 45 * 3_600_000).toISOString(), from: '0x1111111111111111111111111111111111111111', username: 'mal', displayName: 'mal' },
    ],
  },
};

const curve = [0.3, 0.1, 0.05, 0.05, 0.1, 0.2, 0.3, 0.35, 0.4, 0.4, 0.45, 0.45, 0.5, 0.5, 0.55, 0.6, 0.65, 0.75, 0.85, 0.95, 1, 1, 0.8, 0.5];
export const SAMPLE_BEST_TIMES: BestTimes = {
  days: 30,
  total: 9000,
  grid: Array.from({ length: 7 }, (_, d) => curve.map((v) => Math.round(v * 60 * (d === 4 || d === 5 ? 1.3 : 1)))),
};

/** The same example as a text post: post opens, read time and read to end. */
export const SAMPLE_TEXT_POST_STATS: PostStats = {
  ...SAMPLE_POST_STATS,
  tokenId: 778,
  postType: 'feed-simple',
  duration: null,
  watching: { all: null, signedIn: null, signedOut: null },
  engaged: {
    kind: 'read',
    since: '2026-12-10T00:00:00.000Z',
    ranges: {
      '24h': { sessions: 74, seconds: 2_400, avgSeconds: 32, finishedPct: 61 },
      '7': { sessions: 520, seconds: 18_200, avgSeconds: 35, finishedPct: 58 },
      '30': { sessions: 690, seconds: 23_460, avgSeconds: 34, finishedPct: 57 },
      '90': { sessions: 690, seconds: 23_460, avgSeconds: 34, finishedPct: 57 },
      all: { sessions: 690, seconds: 23_460, avgSeconds: 34, finishedPct: 57 },
    },
    daily: { sessions: [360, 220, 110], seconds: [12_600, 7_260, 3_600], finished: [210, 125, 60] },
  },
};

/** The text example as a photo post that people have saved. */
export const SAMPLE_PHOTO_POST_STATS: PostStats = {
  ...SAMPLE_TEXT_POST_STATS,
  tokenId: 779,
  postType: 'feed-images',
  engagement: {
    ...SAMPLE_TEXT_POST_STATS.engagement,
    downloads: { people: 1240, signedIn: 910, signedOut: 330 },
  },
};
