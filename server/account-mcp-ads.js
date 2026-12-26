import { z } from 'zod/v3';
import { FLAT_CPM_USD } from '../supabase/functions/_shared/povr.ts';
import { CDN, ORIGIN, SCOPE, TOKENS_PER_USD, api, file, inArea, inlineImage, media, refused, requestId, riftnDb, stop, success, tokenBalance, tokensText, tool, unwrap, uuid } from './account-mcp-kit.js';
import { prepare, settle } from './account-mcp-pay.js';

/**
 * Ads through the account connector: the same tables, checks and Token
 * top-up as Ads Manager on riftn.com/ads. An ad is saved as a draft, paid
 * into the ads balance, then sent for review. Only views use the balance.
 */
const MIN_PAY_USD = 5;
const DAY = 86_400_000;
const cents = value => Math.round(Number(value) * 100) / 100;
const budget = {
  daily_budget_usd: z.number().int().min(5).max(250).describe('Dollars a day, from 5 to 250. 1 dollar is 1,000 Tokens.'),
  days: z.number().int().min(3).max(30).describe('How many days it runs, from 3 to 30.'),
};

/** What to add before an ad can run to its end: whole dollars, at least the smallest top-up. */
export function toPay(total, balance) {
  return balance >= total ? 0 : Math.max(MIN_PAY_USD, Math.ceil(cents(total - balance)));
}

/** The picture or video of a public post the person owns, as an ad. */
export function adFromPost(post, wallet, id) {
  const info = post.streamInfo || {};
  if (String(post.minter || '').toLowerCase() !== wallet) throw stop('Pick one of your own posts.');
  if (post.isHidden || info.isPayPerView || info.isLockContent || (post.visibility && post.visibility !== 'public')) throw stop('Only a public, free post can be an ad.');
  const words = String(post.name || '').trim() || String(post.description || '').replace(/\s+/g, ' ').trim();
  const cover = post.imageUrl && (/^https:/.test(post.imageUrl) ? post.imageUrl : /^(images|shorts)\//.test(post.imageUrl) ? CDN + post.imageUrl : `${CDN}images/${id}.${post.imageUrl.split('.').pop()}`);
  const first = post.imageUrls?.[0];
  const picture = first ? /^https:/.test(first) ? first : `${CDN}feed-images/${first.split('/').pop()}` : cover;
  if (post.postType !== 'video' && !picture) throw stop('This post has no picture or video.');
  return {
    words: words.length > 90 ? `${words.slice(0, 89).trimEnd()}…` : words,
    art: post.postType === 'video'
      ? { kind: 'video', media_url: `${CDN}videos/${id}.mp4`, thumbnail_url: cover || null, width: post.videoInfo?.w || null, height: post.videoInfo?.h || null, duration_seconds: post.videoDuration || null }
      : { kind: 'image', media_url: picture, thumbnail_url: null },
  };
}

const adsBalance = async db => {
  const [account] = await db('ad_accounts?select=balance_usd,status');
  if (account && account.status !== 'active') throw stop('Your ads account is paused. Contact Riftn support.');
  return Number(account?.balance_usd ?? 0);
};
const plan = (a, balance) => {
  const total = a.daily_budget_usd * a.days, pay = toPay(total, balance);
  return { total_usd: total, total_tokens: total * TOKENS_PER_USD, up_to_views: Math.floor((total * 1000) / FLAT_CPM_USD), price_per_1000_views_usd: FLAT_CPM_USD,
    ads_balance_usd: cents(balance), tokens_to_pay_now: pay * TOKENS_PER_USD };
};

/**
 * Move Tokens into the ads balance, within the daily limit of this connection.
 * Past it the person approves the top-up on Riftn, and the ad then uses that balance.
 */
async function pay(ctx, tokens) {
  const { row } = await prepare(ctx, 'ads_balance', { amount: tokens });
  const paid = await settle(ctx, row.id, tokens);
  if (paid.paid) return paid;
  throw stop(`${tokensText(tokens)} is more than this app may spend on its own today. Nothing was paid. Give the person approve_url; once they approved it, do this again.`, { approve_url: paid.approve_url, payment_id: row.id });
}
const agree = (tokens, max) => {
  if (tokens > max) throw stop(`This costs ${tokens.toLocaleString('en-US')} Tokens now, more than the agreed ${max.toLocaleString('en-US')}. Nothing was charged. Agree the new amount first.`);
};
const enough = (have, need) => {
  if (have < need) throw stop(`You need ${need.toLocaleString('en-US')} Tokens and have ${Math.floor(have).toLocaleString('en-US')}. Nothing was charged. Get more at ${ORIGIN}/buy.`);
};
const maxTokens = z.number().int().min(0).describe('The most Tokens the person agreed to pay now, after seeing the price.');

inArea('ads');
tool('dehub_ads', 'See my ads', 'List the connected person\'s ads with their status, spend, views and clicks, plus the ads balance and Token balance.', {
  limit: z.number().int().min(1).max(50).default(20),
}, SCOPE.ads, async (a, ctx) => {
  const { db } = await riftnDb(ctx);
  const [ads, balance, tokens] = await Promise.all([
    db(`ad_campaigns?select=id,name,status,review_note,daily_budget_usd,total_budget_usd,spent_usd,cta_url,end_at,created_at&order=created_at.desc&limit=${a.limit}`),
    adsBalance(db), tokenBalance(ctx),
  ]);
  const stats = ads.length ? await db(`ad_daily_stats?select=campaign_id,impressions,clicks&campaign_id=in.(${ads.map(ad => ad.id).join(',')})`) : [];
  const sum = (id, key) => stats.reduce((n, row) => row.campaign_id === id ? n + row[key] : n, 0);
  return success({ ads_balance_usd: cents(balance), tokens, url: `${ORIGIN}/ads`, ads: ads.map(ad => ({
    ad_id: ad.id, name: ad.name, status: ad.status === 'pending_review' ? 'in review' : ad.status, ...(ad.review_note ? { note: ad.review_note } : {}),
    link: ad.cta_url, daily_budget_usd: Number(ad.daily_budget_usd), total_budget_usd: Number(ad.total_budget_usd), spent_usd: cents(ad.spent_usd),
    views: sum(ad.id, 'impressions'), clicks: sum(ad.id, 'clicks'), ends_at: ad.end_at,
  })) });
}, { read: true });

tool('dehub_quote_ad', 'Price an ad', 'Work out what an ad costs in Tokens, how many views it buys and what has to be paid now. Charges nothing. Show this to the person before creating an ad.', budget, SCOPE.ads, async (a, ctx) => {
  const { db } = await riftnDb(ctx);
  const [balance, tokens] = await Promise.all([adsBalance(db), tokenBalance(ctx)]);
  return success({ ...plan(a, balance), your_tokens: tokens,
    sizes: 'Square 1080x1080 fits best everywhere. Tall 1080x1350, wide 1920x1080 and full height 1080x1920 also work. Keep words and logos away from the edges.' });
}, { read: true });

tool('dehub_create_ad', 'Create and pay for an ad', 'Make an ad from a picture, a video or one of the person\'s own posts, pay for it with their Tokens and send it for review. Quote first and get the person\'s agreement to the amount. It starts once Riftn has checked it. Only views use the money; the rest stays in the ads balance. Reuse request_id on retries.', {
  request_id: requestId, ...budget, max_tokens: maxTokens,
  post_id: z.string().regex(/^\d{1,15}$/).optional().describe('Turn this public post of theirs into the ad. It then opens the post unless link is set.'),
  media_url: media.optional().describe('A picture or video from the Creator library or a Riftn upload.'), media_type: z.enum(['image', 'video']).default('image'), thumbnail_url: media.optional(),
  image_data_url: z.string().max(5_600_030).optional().describe('A PNG, JPEG or WebP picture from this chat, up to 4 MB.'),
  link: z.string().url().max(2000).refine(value => /^https?:\/\/[^/@]+\.[^/@]+/.test(value), 'Use a web address like https://example.com.').optional().describe('The page people open when they tap the ad.'),
  words: z.string().trim().max(90).optional().describe('A short line under the picture. Optional.'),
}, SCOPE.ads, async (a, ctx) => ctx.once('ad', a.request_id, a, async () => {
  if ([a.post_id, a.media_url, a.image_data_url].filter(Boolean).length !== 1) throw stop('Give one picture, video or post.');
  if (!a.post_id && !a.link) throw stop('Add the link people open when they tap the ad.');
  const post = a.post_id && adFromPost(unwrap(await api(ctx, `/nft_info/${a.post_id}`)), ctx.wallet, a.post_id);
  const { db, upload } = await riftnDb(ctx);
  const [balance, tokens] = await Promise.all([adsBalance(db), tokenBalance(ctx)]);
  const cost = plan(a, balance);
  agree(cost.tokens_to_pay_now, a.max_tokens);
  enough(tokens, cost.tokens_to_pay_now);

  // Library links expire, so an ad keeps its own copy.
  const keep = async (url, kind, name) => url.startsWith(CDN) ? url : upload(await file(ctx, url, kind, kind === 'video' ? 64 * 1024 * 1024 : undefined), name);
  const art = post ? post.art : a.image_data_url
    ? { kind: 'image', media_url: await upload(inlineImage(a.image_data_url), a.request_id), thumbnail_url: null }
    : { kind: a.media_type, media_url: await keep(a.media_url, a.media_type, a.request_id), thumbnail_url: a.thumbnail_url ? await keep(a.thumbnail_url, 'image', `${a.request_id}-still`) : null };
  const headline = a.words ?? post?.words ?? '', cta_url = a.link || `${ORIGIN}/app/post/${a.post_id}`;

  await db('ad_accounts?on_conflict=wallet_address', 'POST', { wallet_address: ctx.wallet }, 'resolution=ignore-duplicates,return=minimal');
  const [campaign] = await db('ad_campaigns', 'POST', { wallet_address: ctx.wallet, name: headline || `Ad from ${new Date().toISOString().slice(0, 10)}`, objective: 'engagement', status: 'draft',
    daily_budget_usd: a.daily_budget_usd, total_budget_usd: cost.total_usd, end_at: new Date(Date.now() + a.days * DAY).toISOString(), targeting: {}, frequency_cap: 4, cta_url });
  const url = `${ORIGIN}/ads`, spent = cost.tokens_to_pay_now;
  let payment = null;
  try {
    await db('ad_creatives', 'POST', { campaign_id: campaign.id, wallet_address: ctx.wallet, ...art, headline, cta_url, cta_label: a.post_id && !a.link ? 'See post' : 'Learn more' }, 'return=minimal');
    if (spent) payment = await pay(ctx, spent);
  } catch (error) {
    // Nothing was paid, so don't leave half an ad behind.
    if (refused(error) || !spent) await db(`ad_campaigns?id=eq.${campaign.id}`, 'DELETE', undefined, 'return=minimal').catch(() => {});
    throw error;
  }
  try { await db(`ad_campaigns?id=eq.${campaign.id}`, 'PATCH', { status: 'pending_review' }, 'return=minimal'); }
  catch { return success({ ad_id: campaign.id, status: 'draft', tokens_paid: spent, url, message: 'Paid and saved, but not sent for review yet. Call dehub_set_ad_status with action submit. Do not pay again.' }); }
  return success({ ad_id: campaign.id, status: 'in review', tokens_paid: spent, ...(payment?.state === 'pending' ? { payment: 'finishing' } : {}), ...cost, url, message: 'It starts once Riftn has checked it. You get a message either way.' });
}), { destructive: true, open: true });

tool('dehub_set_ad_status', 'Pause, resume or send an ad', 'Pause a running ad, resume a paused one, or send a paid draft for review.', {
  ad_id: uuid, action: z.enum(['pause', 'resume', 'submit']),
}, SCOPE.ads, async (a, ctx) => {
  const { db } = await riftnDb(ctx);
  const [ad] = await db(`ad_campaigns?select=id,status,total_budget_usd,spent_usd&id=eq.${a.ad_id}`);
  if (!ad) throw stop('No ad of yours has this ID. Read dehub_ads.');
  const [from, to] = { pause: [['active'], 'paused'], resume: [['paused'], 'active'], submit: [['draft', 'rejected'], 'pending_review'] }[a.action];
  if (ad.status === to) return success({ ad_id: ad.id, status: to, changed: false });
  if (!from.includes(ad.status)) throw stop(`This ad is ${ad.status.replace('_', ' ')}, so you can't ${a.action} it.`);
  if (a.action !== 'pause') {
    const owed = toPay(ad.total_budget_usd - ad.spent_usd, await adsBalance(db));
    if (owed) throw stop(`Your ads balance is short. Add ${(owed * TOKENS_PER_USD).toLocaleString('en-US')} Tokens with dehub_add_ads_balance first.`);
  }
  // Matching the old status too means a change made meanwhile is never overwritten.
  const [changed] = await db(`ad_campaigns?id=eq.${ad.id}&status=eq.${ad.status}`, 'PATCH', { status: to });
  if (!changed) throw stop('This ad changed just now. Read dehub_ads and try again.');
  return success({ ad_id: ad.id, status: to, changed: true });
}, { idempotent: true, open: true });

tool('dehub_add_ads_balance', 'Add Tokens to my ads balance', 'Move Tokens into the ads balance so ads can keep running. 1,000 Tokens is 1 dollar of ads. Requires the person\'s agreement to the amount. Reuse request_id on retries.', {
  request_id: requestId, tokens: z.number().int().min(MIN_PAY_USD * TOKENS_PER_USD).max(500_000).multipleOf(TOKENS_PER_USD),
}, SCOPE.ads, async (a, ctx) => ctx.once('ads-balance', a.request_id, a, async () => {
  enough(await tokenBalance(ctx), a.tokens);
  const paid = await pay(ctx, a.tokens);
  return success({ tokens_paid: a.tokens, added_usd: a.tokens / TOKENS_PER_USD, status: paid.state === 'pending' ? 'finishing' : 'added', url: `${ORIGIN}/ads` });
}), { destructive: true });
