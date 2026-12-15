/**
 * /stream — the landing page for live streamers moving to Riftn.
 *
 * Aimed at TikTok LIVE and Twitch streamers, and the page affiliates send them
 * to: `/r/<CODE>?to=/stream` attributes the visit and then lands here. Every
 * figure on it is one Riftn has already published in its guides and docs.
 *
 * Plain JS for the same reason as reserved-usernames.js: the SPA page
 * (src/pages/StreamPage.tsx) and the crawler HTML in CLOUDFLARE_WORKER_SEO.js
 * both render from this one object, so the two UA variants cannot drift.
 */

const APP_URL = 'https://riftn.com';

export const STREAM_LINKS = {
  start: `${APP_URL}/app`,
  migrate: `${APP_URL}/app/migrate-youtube`,
  affiliate: `${APP_URL}/app/affiliate`,
  liveGuide: `${APP_URL}/guides/web3-live-streaming-decentralised-twitch-alternative`,
  tiktokGuide: `${APP_URL}/guides/uk-creators-guide-leaving-tiktok`,
};

export const STREAM_PAGE = {
  path: '/stream',
  title: 'Stream on Riftn: Live Streaming for TikTok & Twitch Creators',
  description: 'Start a Riftn broadcast from a camera or OBS, check your setup and see how tips, fees and viewer rewards work.',
  heading: 'Stream on Riftn',
  intro: 'Your first viewer can tip during your first show where tips are enabled. A view alone pays nothing. A 100-unit tip leaves 90 at the standard tier or 99 at Megalodon before other costs.',
  setup: [
    'Open the composer and choose Go live.',
    'Allow camera and microphone access or connect OBS with your stream key.',
    'Check the preview and audience settings, then start the broadcast.',
  ],
  setupLabel: 'How to stream on Riftn',
  proof: [
    { value: '50,000+', label: 'concurrent viewers on Riftn live streaming' },
    { value: '99.99%', label: 'uptime across streaming services' },
    { value: 'Sub-200ms', label: 'global latency on Riftn’s own CDN' },
  ],
  reasons: [
    {
      title: 'Tips that land in your wallet',
      body: 'Viewers can send tips and gifts during a show where available. Check your badge tier for the fee on tips. Gift animations and spoken messages let you acknowledge support while you stream.',
    },
    {
      title: 'An audience you own',
      body: 'Your followers are not a row in someone else’s database. Streams and uploads can be minted on-chain to your wallet, the feed is chronological, and the code is open source, so nobody quietly rewrites the rules.',
    },
    {
      title: 'Invite your audience',
      body: 'Share an invite link before you broadcast. Check your affiliate page for the current terms and credited referrals.',
    },
    {
      title: 'Live stages',
      body: 'Host live audio Stages for questions, collabs and watch parties. Announce one ahead of time with a card your audience can share, and listen back to recorded ones.',
    },
    {
      title: 'Post everywhere at once',
      body: 'Connect your other accounts once and publish to X, Instagram, YouTube, TikTok, Farcaster and eight more platforms from the Riftn composer. Keep TikTok as your discovery engine while you build an audience you own.',
    },
    {
      title: 'Bring your channel with you',
      body: 'Import a whole YouTube channel, or a TikTok, Vimeo or SoundCloud profile, in one batch. The exact price is shown in Riftn tokens before you pay.',
    },
  ],
  faq: [
    {
      q: 'How do I start a stream and what does it cost?',
      a: 'Open the composer, select Go live and choose a camera or OBS. Allow camera and microphone access or connect your encoder using the stream key. Check the preview and audio, add a title, then start the broadcast. Joining is free. Check the quote before choosing a paid import or an optional on-chain mint.',
    },
    {
      q: 'Do I have to stop streaming on TikTok or Twitch?',
      a: 'No. Keep streaming where your audience is today and build on Riftn alongside it. Cross-post from the Riftn composer so every platform you already use points back to the audience you own.',
    },
    {
      q: 'Can I stream with OBS?',
      a: 'Yes. Pick OBS when you go live and Riftn gives you a permanent stream key for OBS, Streamlabs or any RTMP encoder. You can also go live straight from your phone, your browser or a capture card.',
    },
    {
      q: 'When can I earn my first tip and how much do I keep?',
      a: 'A viewer can tip during your first live session where tipping is available. There is no fixed time to a first tip. On a tip of 100 units, the standard 10% platform fee leaves 90. With the Megalodon badge, the 1% fee leaves 99 before other costs. Viewer bounties have separate rules.',
    },
    {
      q: 'How does my invite link work?',
      a: 'Open the affiliate page for your invite link and the current reward terms. Share it with your audience before the show and check the page for attributed signups.',
    },
  ],
};

/** FAQPage node built from the same questions the page renders. */
export function streamFaqLd() {
  return {
    '@type': 'FAQPage',
    mainEntity: STREAM_PAGE.faq.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}

/** An affiliate's invite that lands on this page, e.g. https://riftn.com/r/ABC123?to=/stream. */
export function streamerInviteLink(origin, code) {
  return `${origin.replace(/\/+$/, '')}/r/${code}?to=${STREAM_PAGE.path}`;
}
