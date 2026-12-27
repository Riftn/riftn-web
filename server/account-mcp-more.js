import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, amount, enc, findPerson, id, inArea, limit, nameOf, query, requestId, stop, success, text, tool, unwrap, uuid, when, who } from './account-mcp-kit.js';
import { only, person } from './account-mcp-shape.js';

/** Finding people, badge perks, statistics, settings, reports and help. */

const personId = person_ => person_._id ?? person_.id;

inArea('explore');
tool('riftn_discover', 'Discover people', 'People to follow: suggestions for this person, the most active, the newest, or the leaderboard.', {
  kind: z.enum(['suggested', 'active', 'newest', 'top_holders', 'top_liked', 'top_followed']).default('suggested'), limit,
}, SCOPE.read, async (a, ctx) => {
  if (a.kind.startsWith('top_')) {
    const field = { top_holders: 'total', top_liked: 'likes', top_followed: 'followers' }[a.kind], board = unwrap(await api(ctx, `/leaderboard?sort=${{ total: 'holdings', likes: 'likes', followers: 'followers' }[field]}`)).byWalletBalance;
    return success({ people: [...(Array.isArray(board) ? board : [])].sort((x, y) => (y[field] || 0) - (x[field] || 0)).slice(0, a.limit).map((row, i) => only({ place: i + 1, name: row.userDisplayName, username: row.username, tokens: a.kind === 'top_holders' ? Math.round(row.total) : undefined, followers: row.followers, likes: row.likes, url: row.username ? `${ORIGIN}/${enc(row.username)}` : undefined })), url: `${ORIGIN}/app/leaderboard` });
  }
  const found = unwrap(await api(ctx, `/suggested-accounts?${query({ sort: a.kind === 'suggested' ? '' : a.kind, limit: a.limit })}`)), rows = Array.isArray(found) ? found : found.items ?? found.accounts ?? found.users ?? [];
  return success({ people: rows.slice(0, a.limit).map(row => only({ ...person(row), about: (row.aboutMe ?? row.bio)?.slice(0, 160), reason: row.reason })) });
}, { read: true, others: true });

// ── Badge perks and reach ───────────────────────────────────────────────────

const POWERS = {
  boost: 'top of the Home feed for a recent post', second_wind: 'bring back a post older than 14 days', comment_anchor: 'hold the top of a comment thread', trend_jacker: 'put a category on the trending list', timeline_bomber: 'followers see the post first',
  signal_flare: 'one notification to followers', flak_jacket: 'a post can’t be voted off Home', precision_strike: 'reach the followers of one account', harpoon: 'notify chosen badge tiers', front_row: 'top of the Stages row', deep_current: 'give a boost to someone else’s post',
};
inArea('posts');
tool('riftn_my_badge', 'See my badge and what is left today', 'The person\'s badge, boosts left, which boosts it unlocks, what is booked, and how many free posts and how much upload space are left today.', {}, SCOPE.read, async (_, ctx) => {
  const [perks, today] = (await Promise.all([api(ctx, '/superpowers'), api(ctx, '/post_quota')])).map(unwrap);
  return success(only({ badge: perks.tier ?? 'none', tokens_counted: Math.round(perks.badgeBalance || 0), boosts_left: perks.boostsLeft, minutes_per_boost: perks.minutesPerBoost, resets_at: perks.cycleEndsAt,
    can_use: (perks.powers || []).filter(row => row.available && row.unlocked).map(row => ({ boost: row.key, what: row.summary })), booked: (perks.bookings || []).slice(0, 10).map(row => only({ boost: row.power, token_id: row.tokenId, starts_at: row.startsAt ?? row.startAt, ends_at: row.endsAt ?? row.endAt, status: row.status })),
    today: { text_posts_left: Math.max(0, today.textPostsPerDay - today.textPostsUsed), upload_mb_left: Math.floor(Math.max(0, today.mediaBytesPerDay - today.mediaBytesUsed) / 1048576), home_posts_left: today.homeMintsRemaining, letters_per_post: today.textCharsPerPost, owed_tokens: today.outstandingDhb || undefined } }));
}, { read: true });
tool('riftn_boost_post', 'Use one of my badge boosts', `Spend one of the person's boosts for this period. It can't be taken back. See riftn_my_badge first. ${Object.entries(POWERS).map(([key, what]) => `${key}: ${what}`).join('; ')}. Reuse request_id on retries.`, {
  request_id: requestId, boost: z.enum(Object.keys(POWERS)).default('boost'), token_id: id.optional(), start_at: when.optional(), comment_id: id.optional(), stage_id: uuid.optional(), category: text(60).optional(), person: who.optional().describe('For precision_strike.'), badge_tiers: z.array(text(40)).max(15).optional().describe('For harpoon.'),
}, SCOPE.social, async (a, ctx) => {
  const needs = { comment_anchor: 'comment_id', trend_jacker: 'category', front_row: 'stage_id', precision_strike: 'person', harpoon: 'badge_tiers' }[a.boost];
  if (needs && !a[needs]) throw stop(`${a.boost} needs ${needs}.`);
  if (!['comment_anchor', 'trend_jacker', 'front_row'].includes(a.boost) && !a.token_id) throw stop('Say which post with token_id.');
  const target = a.person && (await findPerson(ctx, a.person)).address;
  return ctx.once('boost', a.request_id, a, async () => {
    const made = unwrap(await api(ctx, '/superpowers/boost', 'POST', only({ power: a.boost, tokenId: a.token_id && Number(a.token_id), startAt: a.start_at, commentId: a.comment_id, stageId: a.stage_id, category: a.category, targetAccount: target, targetTiers: a.badge_tiers })));
    const row = made.booking ?? made;
    return success(only({ boosted: true, boost: a.boost, token_id: a.token_id, starts_at: row.startsAt ?? row.startAt, ends_at: row.endsAt ?? row.endAt, boosts_left: made.boostsLeft }));
  });
}, { destructive: true, open: true });
tool('riftn_pin_post', 'Pin or unpin my post', 'Pin one of the person\'s posts to the top of their profile, or unpin it.', { token_id: id, pinned: z.boolean() }, SCOPE.social, async (a, ctx) => {
  // The server only knows "switch", so look first.
  const { result } = await api(ctx, `/pins?address=${ctx.wallet}&limit=100`), rows = Array.isArray(result) ? result : [];
  if (rows.some(row => String(row.tokenId) === String(a.token_id)) !== a.pinned) await api(ctx, '/pin', 'POST', { tokenId: Number(a.token_id) });
  return success({ token_id: String(a.token_id), pinned: a.pinned });
}, { destructive: true, open: true, idempotent: true });
tool('riftn_react_comment', 'React to a comment', 'Set the person\'s reaction on a comment, or remove it with reaction=null.', {
  comment_id: id, reaction: z.enum(['like', 'love', 'respect', 'hot', 'hundred', 'lol', 'sad', 'cry', 'poo', 'dislike']).nullable(),
}, SCOPE.social, async (a, ctx) => {
  // Sending the reaction someone already has takes it off, so a second send may be needed.
  // A dislike never alerts anyone, which makes it the quiet way to clear one.
  const send = () => api(ctx, '/react_comment', 'POST', { commentId: Number(a.comment_id), reaction: a.reaction ?? 'dislike' });
  let done = await send();
  if ((done.currentReaction ?? null) !== a.reaction) done = await send();
  return success({ comment_id: a.comment_id, reaction: done.currentReaction ?? null });
}, { destructive: true, open: true, idempotent: true, cap: 'reaction' });

/** When this account's posts do best and when its followers are around, by UTC hour. */
export async function bestTimes(ctx) {
  const [best, online] = await Promise.all([api(ctx, '/post-stats/best-times'), api(ctx, '/scheduled_posts/fans_online').catch(() => null)]);
  return { ...best, ...(online ? { followers_online: unwrap(online) } : {}) };
}
inArea('posts');
tool('riftn_analytics', 'See my statistics and best posting times', 'Followers, likes and subscribers over time, views, likes and tips per day, the best posts of the period, and when to post: the hours (UTC) when posts do best and followers are online.', { range: z.enum(['7d', '30d', '90d']).default('30d') }, SCOPE.read, async (a, ctx) => {
  const days = Number.parseInt(a.range), day = back => new Date(Date.now() - back * 86400_000).toISOString().slice(0, 10);
  const [all, times, busy] = await Promise.all([api(ctx, `/my-analytics?range=${a.range}`), bestTimes(ctx).catch(() => null), api(ctx, `/post-stats/activity?${query({ from: day(days - 1), to: day(0), tz: 'UTC' })}`).then(unwrap)]);
  const { receivedTips, sentTips, ...totals } = all.totals || {}, gained = list => (list || []).reduce((sum, row) => sum + Number(row.count ?? row.value ?? 0), 0);
  return success(only({ range: a.range, totals: { ...totals, tips_received_tokens: amount(receivedTips), tips_sent_tokens: amount(sentTips) }, gained: { likes: gained(all.likesOverTime), followers: gained(all.followersOverTime), subscribers: gained(all.subscribersOverTime) },
    period: busy.totals, period_before: busy.previous, best_hours_utc: (busy.viewHours || []).map((views, hour) => ({ hour, views })).sort((x, y) => y.views - x.views).slice(0, 3).filter(row => row.views), best_posts: (Array.isArray(busy.posts) ? busy.posts : Object.values(busy.posts || {})).slice(0, 10), days: (busy.days || []).map(({ top, ...row }) => row), when_to_post: times, url: `${ORIGIN}/app/earnings` }));
}, { read: true, others: true });

// ── People, settings, safety and help ───────────────────────────────────────

inArea('people');
tool('riftn_set_bell', 'Get alerts for someone\'s posts', 'Choose alerts for a person this account follows: everything, only lives, or off.', { person: who, alerts: z.enum(['all', 'live', 'off']) }, SCOPE.profile, async (a, ctx) => {
  const target = await findPerson(ctx, a.person);
  await api(ctx, '/bell', 'POST', { target: target.address, mode: a.alerts });
  return success({ person: nameOf(target), alerts: a.alerts });
}, { destructive: true, idempotent: true, cap: 'profile' });

const onOff = z.boolean().optional(), group = names => z.object(Object.fromEntries(names.map(name => [name, onOff]))).strict().optional();
const PLACES = ['home', 'public', 'notifications', 'thread', 'profile'];
const word = row => only({ filter_id: row.id ?? row._id, phrase: row.phrase, does: row.action, places: row.contexts, until: row.expiresAt });
inArea('account');
tool('riftn_settings', 'See my settings', 'The person\'s alert settings, quiet hours, muted words, followed hashtags, and account privacy.', {}, SCOPE.read, async (_, ctx) => {
  const [alerts, words, tags, me] = await Promise.all([api(ctx, '/push/preferences'), api(ctx, '/keyword-filters').then(unwrap), api(ctx, '/followed-tags').then(unwrap), api(ctx, `/account_info/${ctx.wallet}`).then(unwrap)]);
  return success({ followed_tags: Array.isArray(tags) ? tags : [], alerts: alerts.preferences, muted_words: (Array.isArray(words) ? words : words.filters ?? []).map(word), privacy: { private_account: !!me.isPrivate, badge_and_balance_hidden: !!me.hideBadgeAndBalance, followers_hidden: !!me.hideFollowers }, url: `${ORIGIN}/app/settings` });
}, { read: true });
tool('riftn_set_alerts', 'Change my alert settings', 'Turn kinds of alerts on or off, and set quiet hours. Only what is given changes.', {
  all: onOff, engagement: group(['likes', 'comments', 'commentReplies', 'mentions']), social: group(['newFollowers']), money: group(['tips', 'subscriptions', 'ppvPurchases']), content: group(['milestones', 'livestreamStart']), system: group(['accountAlerts', 'announcements']),
  quiet_hours: z.object({ enabled: z.boolean(), startHour: z.number().int().min(0).max(23).optional(), endHour: z.number().int().min(0).max(23).optional(), timezone: text(60).optional() }).strict().optional(), daily_summary: onOff,
}, SCOPE.profile, async (a, ctx) => {
  const change = only({ pushEnabled: a.all, engagement: a.engagement, social: a.social, monetization: a.money, content: a.content, system: a.system, quietHours: a.quiet_hours, digestMode: a.daily_summary === undefined ? undefined : { enabled: a.daily_summary, frequency: 'daily' } });
  if (!Object.keys(change).length) throw stop('Say which setting to change.');
  return success({ saved: true, alerts: (await api(ctx, '/push/preferences', 'POST', change)).preferences });
}, { destructive: true, idempotent: true, cap: 'profile' });
tool('riftn_mute_word', 'Mute or unmute a word', 'Hide posts with a word or phrase, show a warning on them, or remove a muted word.', {
  phrase: text(100).optional(), does: z.enum(['hide', 'warn']).default('hide'), places: z.array(z.enum(PLACES)).min(1).max(5).optional(), days: z.number().int().min(1).max(365).optional().describe('Leave out for no end.'), remove_filter_id: text(64).optional(),
}, SCOPE.profile, async (a, ctx) => {
  if (a.remove_filter_id) { await api(ctx, `/keyword-filters/${enc(a.remove_filter_id)}`, 'DELETE'); return success({ removed: a.remove_filter_id }); }
  if (!a.phrase) throw stop('Give the word to mute.');
  return success({ muted: true, ...word(unwrap(await api(ctx, '/keyword-filters', 'POST', only({ phrase: a.phrase, action: a.does, contexts: a.places, expiresIn: a.days ? a.days * 86400 : undefined })))) });
}, { destructive: true, idempotent: true, cap: 'profile' });

const REASONS = {
  post: { sexual: 'sexual_content', violence: 'violent_content', hate: 'hateful_content', harassment: 'harassment_bullying', dangerous: 'harmful_dangerous', misinformation: 'misinformation', child_safety: 'child_abuse', spam: 'spam_misleading', scam: 'scam_fraud', my_rights: 'infringes_rights', other: 'other' },
  person: { impersonation: 'impersonation', harassment: 'harassment_bullying', hate: 'hateful_behavior', spam: 'spam', scam: 'scam_fraud', underage: 'underage', sexual: 'inappropriate_profile', other: 'other' },
  comment: { sexual: 'sexual_content', violence: 'violence', hate: 'hate_speech', harassment: 'harassment', misinformation: 'misinformation', spam: 'spam', scam: 'scam_or_fraud', other: 'other' },
};
inArea('people');
tool('riftn_report', 'Report something to the Riftn team', 'Report one post, comment or person. Give exactly one of token_id, comment_id or person. Only report when the person asks.', {
  token_id: id.optional(), comment_id: id.optional(), person: who.optional(), reason: z.enum([...new Set(Object.values(REASONS).flatMap(Object.keys))]), details: text(500).optional(),
}, SCOPE.moderation, async (a, ctx) => {
  if ([a.token_id, a.comment_id, a.person].filter(Boolean).length !== 1) throw stop('Report one post, comment or person at a time.');
  const kind = a.token_id ? 'post' : a.comment_id ? 'comment' : 'person', target = a.person && await findPerson(ctx, a.person);
  const details = a.details ?? (REASONS[kind][a.reason] ? undefined : a.reason);
  await api(ctx, `/report/${{ post: 'content', comment: 'comment', person: 'user' }[kind]}`, 'POST', only({ tokenId: a.token_id && Number(a.token_id), commentId: a.comment_id, userId: target && (personId(target) ?? target.address), reason: REASONS[kind][a.reason] ?? 'other', additionalInfo: details }));
  return success({ reported: kind, reason: a.reason });
}, { destructive: true, open: true, cap: 'message' });
inArea('help');
tool('riftn_help_tickets', 'See my help requests', 'List the person\'s requests to the Riftn support team and their answers.', { limit }, SCOPE.read, async (a, ctx) => {
  const { tickets = [] } = unwrap(await api(ctx, `/support/tickets?limit=${a.limit}`));
  return success({ requests: tickets.map(row => only({ ref: row.ref, subject: row.subject, about: row.category, status: row.status, answer: row.resolution, sent_at: row.createdAt })) });
}, { read: true });
tool('riftn_ask_for_help', 'Ask the Riftn team for help', 'Send a help request to the Riftn support team when something is broken or an account needs a person to look at it. Show the text first. Never include passwords, codes or keys. Reuse request_id on retries.', {
  request_id: requestId, about: z.enum(['account_access', 'wallet_or_transactions', 'posting_or_uploads', 'payments_or_subscriptions', 'live_streaming', 'content_or_moderation', 'bug', 'feature_request', 'other']), subject: text(140), details: text(4000), steps: text(2000).optional(), link: z.string().url().max(500).optional(), severity: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
}, SCOPE.profile, async (a, ctx) => ctx.once('ticket', a.request_id, a, async () => {
  const made = unwrap(await api(ctx, '/support/tickets', 'POST', only({ category: a.about, severity: a.severity, subject: a.subject, description: a.details, stepsToReproduce: a.steps, relatedUrl: a.link })));
  return success({ sent: true, ref: made.ref });
}), { destructive: true, open: true, cap: 'message' });
