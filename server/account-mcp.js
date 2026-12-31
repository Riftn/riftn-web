import { z } from 'zod/v3';
import { AREAS, EDGE, LEGACY_ORIGIN, MCP_ORIGINS, ORIGIN, RESOURCE, SCOPE, SCOPES, VERSION, DAILY_LIMITS, accountTools, api, enc, file, findPerson, id, inArea, inlineImage, areasOf, clientIp, json, limit, media, nameIn, nameOf, originOf, page, pkce, query, recordId, requestId, riftnDb, stop, streamForm, success, text, tool, unwrap, uuid, when, who } from './account-mcp-kit.js';
import { callAccountTool } from './account-mcp-call.js';
import { only, person, picture } from './account-mcp-shape.js';
import { remoteState, serveMcp } from './account-mcp-serve.js';
import './account-mcp-creator.js';
import './account-mcp-pay.js';
import './account-mcp-ads.js';
import './account-mcp-messages.js';
import './account-mcp-community.js';
import './account-mcp-live.js';
import './account-mcp-books.js';
import './account-mcp-shop.js';
import './account-mcp-gpu.js';
import { bestTimes } from './account-mcp-more.js';
import './account-mcp-extra.js';
import { song, songTag } from './account-mcp-songs.js';
import { takeUpload } from './account-mcp-files.js';

/**
 * The Riftn connector at riftn.com/mcp: the everyday account tools, and the
 * door every request comes through. Shared parts live in account-mcp-kit.js.
 */
export { DAILY_LIMITS, LEGACY_ORIGIN, MCP_ORIGINS, ORIGIN, RESOURCE, SCOPES, accountTools, callAccountTool, pkce };

const notificationCategory = z.enum(['engagement', 'social', 'monetization', 'content', 'messages', 'system']);
const replyPolicy = z.enum(['public', 'followers', 'following', 'mentioned']);
const quotePolicy = z.enum(['public', 'followers', 'nobody']);
/** One length for a post, whether it is new, quoted, a draft or an edit. */
const POST_TEXT = 2000, COMMENT_TEXT = 2000;
/** People were named by address in older versions. */
const BY_WALLET = { target_wallet: 'person', owner_wallet: 'owner' };

/** A post past today's free allowance goes live, but the person should know what that means. */
const allowance = made => ({
  ...(made.homeFeedRestricted ? { note: 'Today\'s free posts are used up, so this one is on the profile but not in the public Home feed.' } : {}),
  ...(made.quota?.amountDhb ? { owed_tokens: made.quota.amountDhb } : {}),
});

/** Whole picture links, and Tokens by their name. */
const publicProfile = ({ dhb_balance, avatar, banner, ...profile }) => only({ ...profile, avatar: picture(avatar), banner: picture(banner), tokens_held: dhb_balance });

inArea('explore');
// Public reads continue through the existing server, including its view accounting.
for (const [name, title, shape] of [
  ['riftn_feed', 'Browse Riftn posts', { sort: z.enum(['new','hot','trending','discussed']).optional(), category: text(100).optional(), search: text(200).optional(), limit, offset: z.number().int().min(0).max(10000).default(0) }],
  ['riftn_post', 'Read a Riftn post', { token_id: id }],
  ['riftn_comments', 'Read post comments', { token_id: id, limit, page: z.number().int().min(0).max(1000).default(0) }],
  ['riftn_search', 'Search posts and people', { query: text(200), type: z.enum(['all','posts','users']).default('all'), limit }],
  ['riftn_profile', 'Look up a public profile', { user: text(100) }],
]) tool(name, title, `${title}. Public information; no account linking required.`, shape, null, async (args, ctx) => {
  // The public server doesn't say how a post is rated.
  if (ctx.everyone && args.token_id) await api({ ...ctx, token: '' }, `/nft_info/${args.token_id}`).catch(error => { if (error.adult) throw error; });
  const response = await ctx.fetch(`${EDGE}/dehub-mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name.replace('riftn_', 'dehub_'), arguments: args.user ? { ...args, user: nameIn(args.user) } : args } }) });
  if (!response.ok) throw new Error(`Public Riftn lookup returned HTTP ${response.status}.`);
  const raw = (await response.text()).trim();
  const frame = raw.startsWith('{') ? raw : raw.split(/\r?\n/).filter(line => line.startsWith('data:')).at(-1)?.slice(5).trim();
  const result = JSON.parse(frame || '{}');
  if (result.error || !result.result) throw new Error('Public Riftn lookup failed.');
  const found = ctx.everyone ? ctx.everyone(result.result.structuredContent) : result.result.structuredContent;
  if (result.result.isError && JSON.stringify(result.result).includes('(404)')) throw stop(args.user ? `No Riftn account called ${nameIn(args.user)}.` : 'No post with that number. It may have been deleted.');
  if (found?.profile) found.profile = publicProfile(found.profile);
  if (found?.users) found.users = found.users.map(publicProfile);
  return { ...result.result, structuredContent: found };
}, { open: true, read: true, others: true });

tool('riftn_my_feed', 'Read my Riftn feed', 'Browse the signed-in Riftn feed. Use following_only for the accounts and tags the connected person follows.', {
  page, limit, following_only: z.boolean().default(false), category: text(100).optional(), search: text(200).optional(),
}, SCOPE.read, async (a, ctx) => {
  const params = new URLSearchParams({ page: a.page, limit: a.limit, sortBy: 'createdAt', sortOrder: 'desc', status: 'all' });
  if (a.following_only) params.set('followingOnly', 'true');
  if (a.category) params.set('category', a.category);
  if (a.search) params.set('search', a.search);
  return success(await api(ctx, `/feed?${params}`));
}, { read: true, others: true });
tool('riftn_read_post_as_me', 'Read a post as my Riftn account', 'Read a post with the connected viewer’s access and engagement state. Riftn applies its regular visibility and access checks.', {
  token_id: id,
}, SCOPE.read, async (a, ctx) => success(await api(ctx, `/nft_info/${a.token_id}`)), { read: true, others: true });

inArea('account');
tool('riftn_account', 'Get my connected Riftn account', 'Identify the connected account and read its profile. Use before changing a profile or publishing to confirm the active identity.', {}, SCOPE.read, async (_, ctx) => {
  const p = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  return success({ id: ctx.wallet, display_name: p.displayName || p.username || ctx.wallet, username: p.username,
    profile: p, url: `${ORIGIN}/${enc(p.username || ctx.wallet)}`, granted_scopes: ctx.scopes });
}, { read: true, agents: true });

tool('riftn_connected_profile', 'Identify the linked Riftn profile', 'Return the immutable identity and display label of the profile represented by this request\'s validated credentials.', {}, SCOPE.read, async (_, ctx) => {
  const p = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  const profileId = p?._id ?? p?.id;
  if (!['string','number'].includes(typeof profileId) || !String(profileId).trim()) throw stop('The connected profile has no persistent identity.');
  return success({ id: String(profileId), name: p.displayName || p.username || ctx.wallet, ...(p.username ? { nickname: `@${p.username}` } : {}) });
}, { read: true, profile: true, old: true });
tool('riftn_set_profile_fields', 'Replace my public profile fields', 'Replace the custom label and value rows on the connected person’s public profile. Read the current profile first. Include any existing rows the person wants to keep. An empty list clears every field.', {
  fields: z.array(z.object({ name: text(100), value: text(1024) }).strict()).max(4),
}, SCOPE.profile, async (a, ctx) => {
  const data = unwrap(await api(ctx, '/profile-fields', 'PUT', { fields: a.fields }));
  return success({ fields: Array.isArray(data) ? data : [] });
}, { destructive: true, open: true, idempotent: true, cap: 'profile', old: true });

tool('riftn_update_profile', 'Update my Riftn profile', 'Change only the connected person\'s profile: bio, display name, username, avatar or cover. Images must come from Riftn uploads or the Creator library. Overwrites the selected profile fields.', {
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,30}$/).optional(), bio: z.string().max(2000).optional(), display_name: text(100).optional(),
  is_private: z.boolean().optional(), hide_badge_and_balance: z.boolean().optional(), hide_followers: z.boolean().optional(),
  avatar_url: media.optional(), banner_url: media.optional(),
  fields: z.array(z.object({ name: text(100), value: text(1024) }).strict()).max(4).optional().describe('Replaces every label and value row; include the ones to keep.'),
}, SCOPE.profile, async (a, ctx) => {
  if (!Object.keys(a).length) throw stop('Provide at least one profile field.');
  if (a.username) {
    const current = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
    if (a.username !== current.username) {
      const availability = await api(ctx, `/username/check?username=${enc(a.username)}`);
      if (availability.available !== true) throw stop('Username is taken or reserved. Choose another.');
    }
  }
  const rows = a.fields && unwrap(await api(ctx, '/profile-fields', 'PUT', { fields: a.fields }));
  if (rows && Object.keys(a).length === 1) return success({ success: true, fields: Array.isArray(rows) ? rows : [] });
  const form = new FormData();
  for (const [key, field] of [['username','username'],['bio','aboutMe'],['display_name','displayName']]) if (a[key] !== undefined) form.set(field, a[key]);
  if (a.is_private !== undefined) form.set('isPrivate', String(a.is_private));
  if (a.hide_badge_and_balance !== undefined) form.set('hideBadgeAndBalance', String(a.hide_badge_and_balance));
  if (a.hide_followers !== undefined) form.set('hideFollowers', String(a.hide_followers));
  if (a.avatar_url) form.set('avatarImg', await file(ctx, a.avatar_url, 'image'), 'avatar.png');
  if (a.banner_url) form.set('coverImg', await file(ctx, a.banner_url, 'image'), 'cover.png');
  await api(ctx, '/update_profile', 'POST', form);
  const profile = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  const verified = !a.avatar_url && !a.banner_url && (!a.username || profile.username === a.username) && (a.bio === undefined || profile.aboutMe === a.bio) && (!a.display_name || profile.displayName === a.display_name)
    && (a.is_private === undefined || profile.isPrivate === a.is_private) && (a.hide_badge_and_balance === undefined || profile.hideBadgeAndBalance === a.hide_badge_and_balance)
    && (a.hide_followers === undefined || profile.hideFollowers === a.hide_followers);
  return success({ saved: true, verified, profile, url: `${ORIGIN}/${enc(profile.username || ctx.wallet)}`, ...(verified ? {} : { message: 'Save accepted; the profile read has not reflected all changes yet. Read the account again before retrying.' }) });
}, { destructive: true, open: true, agents: true, cap: 'profile' });

inArea('posts');
/** Drafts are the ones in the composer, so what is written here opens there. Drafts from before that are still kept with the connection. */
const DRAFTS = 'post_drafts?select=id,text,title_text,selected_category,has_image,has_video,metadata,updated_at';
const draftView = row => ({ id: row.id, content: row.text, title: row.metadata?.payload?.titleText || row.metadata?.titleText || row.title_text || undefined, category: row.selected_category || undefined, ...(row.has_image || row.has_video ? { has_media: true } : {}), updated_at: row.updated_at });
const drafts = async ctx => {
  const { db } = await riftnDb(ctx), [rows, older] = await Promise.all([db(`${DRAFTS}&wallet_address=eq.${ctx.wallet}&order=updated_at.desc&limit=30`), ctx.op('drafts', { action: 'list' })]);
  return [...rows.map(draftView), ...older.filter(draft => !rows.some(row => row.id === draft.id))];
};
const saveDraft = async (a, ctx) => {
  const { db } = await riftnDb(ctx), [row] = await db(`${DRAFTS}&wallet_address=eq.${ctx.wallet}&id=eq.${a.draft_id}`), older = row ? null : (await ctx.op('drafts', { action: 'list' })).find(draft => draft.id === a.draft_id), now = row ? draftView(row) : older;
  const title = a.title ?? now?.title ?? '', category = a.category ?? now?.category ?? '', at = new Date().toISOString();
  const fields = { text: a.content, title_text: title, selected_category: category, updated_at: at,
    metadata: { ...row?.metadata, titleText: title, categories: category ? [category] : [], source: row?.metadata?.source ?? 'connector', payload: { ...row?.metadata?.payload, titleText: title, selectedCategory: category } } };
  const [saved] = await (row ? db(`post_drafts?id=eq.${a.draft_id}&wallet_address=eq.${ctx.wallet}`, 'PATCH', fields) : db('post_drafts', 'POST', { id: a.draft_id, wallet_address: ctx.wallet, ...fields }));
  if (!saved) throw new Error('The draft was not saved. Try again.');
  if (older) await ctx.op('drafts', { action: 'delete', input: { id: a.draft_id } });
  return success({ ...draftView(saved), url: `${ORIGIN}/app/profile` });
};
const MY_LISTS = {
  published: '/myPosts', scheduled: '/scheduled_posts', saved: '/savedPosts', liked: '/liked_posts', unlocked: '/unlockedPosts', history: '/my_watched_nfts', drafts: '',
};
const myPosts = async (a, ctx) => success(a.list === 'drafts' ? { drafts: await drafts(ctx) } : await api(ctx, a.list === 'scheduled' ? MY_LISTS.scheduled : `${MY_LISTS[a.list]}?${query({ page: a.page, limit: a.limit, address: ['liked', 'history'].includes(a.list) ? ctx.wallet : '' })}`));
tool('riftn_my_posts', 'List my posts, drafts, saves and history', 'Read one of the person\'s own lists: published posts, scheduled posts, drafts, saved posts, liked posts, paid posts they unlocked, or their viewing history.', {
  list: z.enum(Object.keys(MY_LISTS)).default('published'), page, limit,
}, SCOPE.read, myPosts, { read: true, agents: true, others: true });
tool('riftn_watch_history', 'Read my watch history', 'Read the connected person’s Riftn viewing history. Use page to get older entries.', { page, limit }, SCOPE.read, async (a, ctx) => myPosts({ ...a, list: 'history' }, ctx), { read: true, others: true, old: true });
tool('riftn_saved_posts', 'Read my saved posts', 'Browse the connected person’s saved posts, including bookmarks outside a playlist.', { page, limit }, SCOPE.read, async (a, ctx) => myPosts({ ...a, list: 'saved' }, ctx), { read: true, others: true, old: true });
tool('riftn_scheduled_posts', 'List my scheduled posts', 'List posts waiting for publication.', {}, SCOPE.read, async (_, ctx) => myPosts({ list: 'scheduled' }, ctx), { read: true, agents: true, old: true });
const dropDraft = async (a, ctx) => {
  const { db } = await riftnDb(ctx), [gone, older] = await Promise.all([db(`post_drafts?id=eq.${a.draft_id}&wallet_address=eq.${ctx.wallet}`, 'DELETE'), ctx.op('drafts', { action: 'delete', input: { id: a.draft_id } })]);
  return success({ deleted: !!gone?.length || older.deleted });
};
tool('riftn_save_draft', 'Save or delete a post draft', 'Save, replace or delete a private draft by its ID. It shows up under Drafts in the person\'s composer, ready to finish and post.', { draft_id: uuid, action: z.enum(['save', 'delete']).default('save'), content: text(POST_TEXT).optional(), title: text(140).optional(), category: text(100).optional() }, SCOPE.social, async (a, ctx) => {
  if (a.action === 'delete') return dropDraft(a, ctx);
  if (!a.content) throw stop('Give the text of the draft in `content`.');
  return saveDraft(a, ctx);
}, { destructive: true, idempotent: true });
tool('riftn_drafts', 'List my post drafts', 'Read private drafts saved through this account connector.', {}, SCOPE.read, async (_, ctx) => success({ drafts: await drafts(ctx) }), { read: true, old: true });
tool('riftn_delete_draft', 'Delete a post draft', 'Delete a private connector draft by ID.', { draft_id: uuid }, SCOPE.social, dropDraft, { destructive: true, idempotent: true, old: true });
const poll = z.object({ question: text(300), options: z.array(text(100)).min(2).max(10), expires_at: when.optional(), multiple_choice: z.boolean().default(false) }).strict();
const addPoll = (ctx, tokenId, a) => api(ctx, '/poll', 'POST', { tokenId: Number(tokenId), question: a.question, options: a.options, expiresAt: a.expires_at, isMultipleChoice: a.multiple_choice });
const VIDEO_MAX = 200 * 1048576, PICTURE_MAX = 12 * 1048576;
/** Who may open the post: everyone, whoever pays its price, or the creator's members. */
async function postAccess(a, ctx) {
  if (a.price_tokens && a.members_only) throw stop('Choose a price or members only, not both.');
  if ((a.price_tokens || a.members_only) && ctx.chatgpt) throw stop(`Set who pays for a post on ${ORIGIN}.`);
  const info = { isLockContent: false, isPayPerView: false, isAddBounty: false };
  if (a.price_tokens) return { streamInfo: JSON.stringify({ ...info, isPayPerView: true, payPerViewAmount: a.price_tokens, payPerViewTokenSymbol: 'DHB', payPerViewContractAddress: '0xD20ab1015f6a2De4a6FdDEbAB270113F689c2F7c', payPerViewChainIds: [8453] }) };
  if (!a.members_only) return { streamInfo: JSON.stringify(info) };
  const { plans } = await api(ctx, `/plans?creator=${ctx.wallet}`), onSale = (plans || []).filter(plan => plan.chains?.some(chain => chain.isPublished)).map(plan => plan.id);
  if (!onSale.length) throw stop(`You have no membership on sale yet. Make one at ${ORIGIN}/app/profile first.`);
  return { streamInfo: JSON.stringify(info), plans: JSON.stringify(onSale) };
}
tool('riftn_create_post', 'Publish a Riftn post', 'Publish or schedule a text, picture or video post as the connected person. It can have a poll, a song, a price in Tokens to open it, or be for paying members only. Requires an explicit request to publish. Does not mint. Reuse request_id on retries. A video needs a thumbnail.', {
  request_id: requestId, content: text(POST_TEXT), title: text(140).optional(), media_url: media.optional(), media_urls: z.array(media).min(2).max(10).optional(), image_data_url: z.string().max(5_600_030).optional(), media_type: z.enum(['image','video']).optional(), thumbnail_url: media.optional(), category: text(100).default('General'), scheduled_at: when.optional(), visibility: z.enum(['public','followers','direct']).optional(), reply_policy: replyPolicy.optional(), quote_policy: quotePolicy.optional(),
  poll: poll.optional(), song, price_tokens: z.number().int().min(1).max(100_000_000).optional().describe('What people pay to open it. 1,000 Tokens are 1 dollar.'), members_only: z.boolean().default(false),
}, SCOPE.social, async (a, ctx) => ctx.once('post', a.request_id, a, async () => {
  if ([a.media_url, a.media_urls, a.image_data_url].filter(Boolean).length > 1) throw stop('Use only one media source.');
  if (!!(a.media_url || a.media_urls || a.image_data_url) !== !!a.media_type) throw stop('Provide media and media_type together.');
  if (a.image_data_url && a.media_type !== 'image') throw stop('Inline image requires image media type.');
  if (a.media_urls && a.media_type !== 'image') throw stop('Multiple media URLs require image type.');
  if (a.media_type === 'video' && !a.thumbnail_url) throw stop('Video posts need a thumbnail.');
  if (a.scheduled_at && Date.parse(a.scheduled_at) <= Date.now()) throw stop('scheduled_at must be in the future.');
  const fields = { name: a.title && !a.content.startsWith(a.title) ? a.title : ' ', description: a.content + (a.song ? songTag(a.song) : ''),
    postType: a.media_type === 'video' ? 'video' : a.media_type ? 'feed-images' : 'feed-simple', chainId: '8453',
    category: JSON.stringify([a.category]), minter: ctx.wallet, mintOptOut: 'true', idempotencyKey: a.request_id, ...await postAccess(a, ctx) };
  if (a.scheduled_at) fields.scheduledAt = a.scheduled_at;
  for (const [key, rule] of [['visibility', a.visibility], ['replyPolicy', a.reply_policy], ['quotePolicy', a.quote_policy]]) if (rule && rule !== 'public') fields[key] = rule;
  if (a.media_url) fields.media_type = a.media_type;
  let sent;
  if (a.media_type === 'video') sent = await streamForm(ctx, fields, [['file', 'video.mp4', a.media_url, 'video', VIDEO_MAX], ['file', 'thumbnail.png', a.thumbnail_url, 'image', PICTURE_MAX]]);
  else {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    if (a.image_data_url) form.append('file', inlineImage(a.image_data_url), 'image.png');
    for (const url of a.media_urls ?? [a.media_url, a.thumbnail_url].filter(Boolean)) form.append('file', await file(ctx, url, 'image'), 'image.png');
    sent = [form];
  }
  const result = unwrap(await api(ctx, '/user_mint', 'POST', ...sent));
  if (!result?.createdTokenId) throw new Error('Publication outcome is unknown. Read your posts before retrying.');
  const asked = a.poll && await addPoll(ctx, result.createdTokenId, a.poll).then(() => ({ poll: true }), error => ({ poll: false, poll_problem: `The post is up, but the poll was not added: ${error.message} Try riftn_set_poll.` }));
  return success({ published: !a.scheduled_at, scheduled: !!a.scheduled_at, scheduled_at: a.scheduled_at || null, minted: false, token_id: result.createdTokenId, url: `${ORIGIN}/app/post/${result.createdTokenId}`,
    ...(a.price_tokens ? { price_tokens: a.price_tokens } : {}), ...(a.members_only ? { members_only: true } : {}), ...asked, ...allowance(result) });
}), { open: true, agents: true, cap: 'post' });
tool('riftn_quote_post', 'Quote a post', 'Publish an ordinary quote post with your commentary. Reuse request_id on retries.', { request_id: requestId, quoted_token_id: id, content: text(POST_TEXT), category: text(100).default('General') }, SCOPE.social, async (a, ctx) => ctx.once('post', a.request_id, a, async () => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ quotedTokenId: a.quoted_token_id, name: ' ', description: a.content, postType: 'feed-simple', category: JSON.stringify([a.category]), chainId: '8453', minter: ctx.wallet, mintOptOut: 'true', idempotencyKey: a.request_id, streamInfo: JSON.stringify({}) })) form.set(key, value);
  const result = unwrap(await api(ctx, '/quote_post', 'POST', form));
  if (!result?.createdTokenId) throw new Error('Quote outcome is unknown. Read your posts before retrying.');
  return success({ published: true, minted: false, token_id: result.createdTokenId, url: `${ORIGIN}/app/post/${result.createdTokenId}`, ...allowance(result) });
}), { open: true, agents: true, cap: 'post' });
const showPost = (a, ctx) => api(ctx, '/token_visibility', 'POST', { id: Number(a.token_id), isHidden: a.visibility === 'hidden' });
const movePost = (a, ctx) => api(ctx, `/scheduled_posts/${a.token_id}`, 'PATCH', { scheduledAt: a.scheduled_at });
tool('riftn_edit_post', 'Edit, hide or reschedule my post', 'Change a post the person owns: text, category, content warning, who may reply or quote, public or hidden, or the time of a scheduled post (`now` publishes it right away). Only what is given changes.', {
  token_id: id, title: text(140).optional(), content: text(POST_TEXT).optional(), category: text(100).optional(), spoiler_text: z.string().max(300).optional(), comments_disabled: z.boolean().optional(), reply_policy: replyPolicy.optional(), quote_policy: quotePolicy.optional(),
  visibility: z.enum(['public', 'hidden']).optional(), scheduled_at: z.union([z.literal('now'), when]).optional(),
}, SCOPE.social, async (a, ctx) => {
  const body = Object.fromEntries(Object.entries({ name: a.title, description: a.content, category: a.category ? [a.category] : undefined, spoilerText: a.spoiler_text, commentsDisabled: a.comments_disabled, replyPolicy: a.reply_policy, quotePolicy: a.quote_policy }).filter(([, v]) => v !== undefined));
  if (!Object.keys(body).length && !a.visibility && !a.scheduled_at) throw stop('Provide at least one field to edit.');
  const saved = Object.keys(body).length ? await api(ctx, `/nft/${a.token_id}`, 'PATCH', body) : {};
  if (a.visibility) await showPost(a, ctx);
  // Last: once a post goes out, everything else on it is already right.
  const moved = a.scheduled_at ? await movePost(a, ctx) : null;
  return success({ ...saved, saved: true, token_id: a.token_id, ...(a.visibility ? { visibility: a.visibility } : {}), ...(moved ? { schedule: unwrap(moved) } : {}), url: `${ORIGIN}/app/post/${a.token_id}` });
}, { destructive: true, open: true, agents: true });
tool('riftn_delete_post', 'Delete my post', 'Permanently delete a post you own. Requires an explicit request to delete.', { token_id: id }, SCOPE.social, async (a, ctx) => {
  await ctx.confirm(async () => { const found = unwrap(await api(ctx, `/nft_info/${a.token_id}`)), words = String(found?.name?.trim() || found?.description || '').slice(0, 80); return `Delete the post${words ? ` "${words}"` : ''} for good?`; });
  return success(await api(ctx, `/nft/${a.token_id}`, 'DELETE'));
}, { destructive: true, open: true, agents: true });
tool('riftn_post_visibility', 'Show or hide my post', 'Set a post you own to public or hidden. Hidden posts are not shown in public feeds.', { token_id: id, visibility: z.enum(['public','hidden']) }, SCOPE.social, async (a, ctx) => success(await showPost(a, ctx)), { destructive: true, open: true, agents: true, idempotent: true, old: true });
tool('riftn_post_stats', 'Read my post analytics', 'Read reach, retention, engagement and follower impact for a post you own.', { token_id: id }, SCOPE.read, async (a, ctx) => success(await api(ctx, `/post-stats/${a.token_id}`)), { read: true, agents: true });
tool('riftn_best_post_times', 'See best posting times', 'When the person\'s posts do best and when their followers are online, by UTC hour.', {}, SCOPE.read, async (_, ctx) => success(await bestTimes(ctx)), { read: true, agents: true, old: true });
tool('riftn_reschedule_post', 'Move a scheduled post', 'Change the publication time of your scheduled post; use now to publish promptly.', { token_id: id, scheduled_at: z.union([z.literal('now'), when]) }, SCOPE.social, async (a, ctx) => success(await movePost(a, ctx)), { destructive: true, open: true, agents: true, old: true });
tool('riftn_fans_online', 'See when followers are online', 'Read the follower activity grid by UTC hour to plan a scheduled post.', {}, SCOPE.read, async (_, ctx) => success(await api(ctx, '/scheduled_posts/fans_online')), { read: true, agents: true, old: true });
const closePoll = (ctx, tokenId) => api(ctx, `/poll/${tokenId}/close`, 'POST');
tool('riftn_set_poll', 'Add a poll to my post, or close it', 'Add a poll to a post the person owns (question and options; one poll per post), or close the poll early with action=close.', {
  token_id: id, action: z.enum(['add', 'close']).default('add'), ...poll.partial({ question: true, options: true }).shape,
}, SCOPE.social, async (a, ctx) => {
  if (a.action === 'close') return success(await closePoll(ctx, a.token_id));
  if (!a.question || !a.options) throw stop('Give a question and at least two options.');
  return success(await addPoll(ctx, a.token_id, a));
}, { destructive: true, open: true, agents: true });
tool('riftn_create_poll', 'Attach a poll to my post', 'Add a poll to a post you own. A post can have only one poll.', { token_id: id, ...poll.shape }, SCOPE.social, async (a, ctx) => success(await addPoll(ctx, a.token_id, a)), { open: true, agents: true, old: true });
tool('riftn_close_poll', 'Close my poll', 'Close a poll attached to a post you own.', { token_id: id }, SCOPE.social, async (a, ctx) => success(await closePoll(ctx, a.token_id)), { destructive: true, open: true, agents: true, old: true });
tool('riftn_poll', 'Read a post poll', 'Read the poll attached to a post.', { token_id: id }, null, async (a, ctx) => success(await api(ctx, `/poll/${a.token_id}`)), { read: true, others: true });
tool('riftn_vote_poll', 'Vote in a poll', 'Vote with one or more option indexes, or take the vote back with an empty list.', { token_id: id, option_indexes: z.array(z.number().int().min(0).max(9)).max(10) }, SCOPE.social, async (a, ctx) => success(await (a.option_indexes.length ? api(ctx, `/poll/${a.token_id}/vote`, 'POST', { optionIndexes: a.option_indexes }) : api(ctx, `/poll/${a.token_id}/vote`, 'DELETE'))), { destructive: true, open: true, agents: true });
tool('riftn_remove_poll_vote', 'Remove my poll vote', 'Remove the connected account vote on a post poll.', { token_id: id }, SCOPE.social, async (a, ctx) => success(await api(ctx, `/poll/${a.token_id}/vote`, 'DELETE')), { destructive: true, open: true, agents: true, old: true });
tool('riftn_post_image_allowance', 'Check post image allowance', 'Read how many images a post can hold.', { token_id: id }, SCOPE.read, async (a, ctx) => success(await api(ctx, `/nft/${a.token_id}/image-allowance`)), { read: true, agents: true, old: true });
/** Every picture change on a post is one upload, to its own address. */
const setPictures = async (ctx, { token_id: post, action, index = 0, media_urls: urls }) => {
  const form = new FormData(), [field, path] = { add: ['images', 'images'], replace: ['image', `images/${index}`], cover: ['thumbnail', 'thumbnail'] }[action];
  for (const url of urls) form.append(field, await file(ctx, url, 'image'), 'image.png');
  return success(await api(ctx, `/nft/${post}/${path}`, 'POST', form));
};
tool('riftn_post_images', 'Add or replace pictures on my post', 'Add pictures to a post the person owns, replace one picture by its zero-based index, or set the cover of a video post.', {
  token_id: id, action: z.enum(['add', 'replace', 'cover']), media_urls: z.array(media).min(1).max(10), index: z.number().int().min(0).max(19).default(0),
}, SCOPE.social, async (a, ctx) => {
  if (a.action !== 'add' && a.media_urls.length > 1) throw stop('Give one picture.');
  return setPictures(ctx, a);
}, { destructive: true, open: true, agents: true });
tool('riftn_add_post_images', 'Add images to my post', 'Append images from Riftn media URLs to a post you own.', { token_id: id, media_urls: z.array(media).min(1).max(10) }, SCOPE.social, async (a, ctx) => setPictures(ctx, { ...a, action: 'add' }), { open: true, agents: true, old: true });
tool('riftn_replace_post_image', 'Replace a post image or video cover', 'Replace one image in a post you own by its zero-based index, or the cover of a video post with cover=true.', { token_id: id, index: z.number().int().min(0).max(19).default(0), cover: z.boolean().default(false), media_url: media }, SCOPE.social, async (a, ctx) => setPictures(ctx, { ...a, action: a.cover ? 'cover' : 'replace', media_urls: [a.media_url] }), { destructive: true, open: true, agents: true, old: true });
tool('riftn_replace_video_cover', 'Replace my video cover', 'Set the thumbnail of a video post you own.', { token_id: id, media_url: media }, SCOPE.social, async (a, ctx) => setPictures(ctx, { ...a, action: 'cover', media_urls: [a.media_url] }), { destructive: true, open: true, agents: true, old: true });
tool('riftn_comment', 'Comment or reply', 'Publish a comment or threaded reply as the connected person, with or without a picture, GIF or video. Read the thread first. Reuse request_id on retries.', {
  request_id: requestId, token_id: id, content: text(COMMENT_TEXT).optional(), reply_to_comment_id: id.optional(), media_url: media.optional(), media_type: z.enum(['image', 'video']).default('image'),
}, SCOPE.social, async (a, ctx) => ctx.once('comment', a.request_id, a, async () => {
  if (!a.content && !a.media_url) throw stop('Write something in `content`, or add media_url.');
  if (!a.media_url) return success(await api(ctx, '/request_comment', 'POST', { streamTokenId: Number(a.token_id), content: a.content, ...(a.reply_to_comment_id ? { commentId: Number(a.reply_to_comment_id) } : {}) }));
  const video = a.media_type === 'video';
  return success(await api(ctx, '/comment_media', 'POST', ...await streamForm(ctx, { streamTokenId: a.token_id, content: a.content ?? '', ...(a.reply_to_comment_id ? { commentId: a.reply_to_comment_id } : {}) },
    [['file', video ? 'video.mp4' : 'image.png', a.media_url, a.media_type, video ? 50 * 1048576 : PICTURE_MAX]])));
}), { open: true, agents: true, cap: 'comment' });
inArea('people');
const setTag = (ctx, value, follow) => { const tag = value.replace(/^#/, '').toLowerCase(); return follow ? api(ctx, '/followed-tags', 'POST', { tag }) : api(ctx, `/followed-tags/${enc(tag)}`, 'DELETE'); };
// Checked here and not in the listed pattern: apps read those with engines that refuse \p{L}, and drop the whole server.
const hashtag = z.string().trim().max(65).refine(tag => /^#?[\p{L}\p{M}\p{N}_]{1,64}$/u.test(tag), 'Use letters, numbers and _ in a hashtag.');
const closeFriends = async ctx => unwrap(await api(ctx, '/stories/close-friends')).friends || [];
tool('riftn_follow', 'Follow a person or hashtag, or sort followers', 'Follow or unfollow a person or a hashtag, remove someone from the followers (they are not told), or put someone on or take them off the close friends list for moments. Checks how it is now before changing it.', {
  person: who.optional(), hashtag: hashtag.optional(), action: z.enum(['follow', 'unfollow', 'remove_follower', 'add_close_friend', 'remove_close_friend']),
}, SCOPE.social, async (a, ctx) => {
  if (!a.person === !a.hashtag) throw stop('Give a person or a hashtag.');
  if (a.hashtag) { if (!['follow', 'unfollow'].includes(a.action)) throw stop('A hashtag can be followed or unfollowed.'); return success(await setTag(ctx, a.hashtag, a.action === 'follow')); }
  const p = await findPerson(ctx, a.person, true);
  if (a.action === 'remove_follower') { await api(ctx, '/followers/remove', 'POST', { address: p.address }); return success({ removed: nameOf(p) }); }
  if (a.action.endsWith('close_friend')) {
    const add = a.action === 'add_close_friend', now = (await closeFriends(ctx)).map(friend => friend.address.toLowerCase());
    if (now.includes(p.address) !== add) await api(ctx, '/stories/close-friends', 'PUT', { addresses: add ? [...now, p.address] : now.filter(address => address !== p.address) });
    return success({ person: nameOf(p), close_friend: add });
  }
  const follows = p.isFollowing === true || p.isFollowRequestPending === true;
  if ((a.action === 'follow') === follows) return success({ success: true, skipped: true });
  return success(await api(ctx, '/request_follow', 'POST', { following: p.address, ...(a.action === 'unfollow' ? { unFollowing: true } : {}) }));
}, { destructive: true, open: true, agents: true, cap: 'follow', aliases: BY_WALLET });
tool('riftn_follow_list', 'Read followers, following or requests', 'List the connected account\'s followers, the accounts it follows, the people waiting to be let in as followers, or its close friends.', { type: z.enum(['followers', 'following', 'requests', 'close_friends']), page, limit }, SCOPE.read, async (a, ctx) => a.type === 'requests' ? followRequests(ctx) : a.type === 'close_friends' ? success({ close_friends: (await closeFriends(ctx)).map(person) }) : success(await api(ctx, `/follow_list/${ctx.wallet}?type=${a.type}&page=${a.page}&limit=${a.limit}`)), { read: true, others: true, agents: true });
const followRequests = async ctx => {
  const data = await api(ctx, '/follow-requests');
  const items = data?.items ?? unwrap(data);
  return success({ requests: (Array.isArray(items) ? items : []).flatMap(item => {
    const requestId = item?.requestId ?? item?.id ?? item?._id;
    if (!requestId) return [];
    const user = item.user ?? item;
    return [{ request_id: String(requestId), username: user.username, display_name: user.displayName, address: user.address, requested_at: item.requestedAt ?? item.createdAt }];
  }) });
};
tool('riftn_follow_requests', 'List incoming follow requests', 'List people waiting for the connected account to approve their follow requests.', {}, SCOPE.read, async (_, ctx) => followRequests(ctx), { read: true, others: true, old: true });
tool('riftn_decide_follow_request', 'Accept or decline an incoming follow request', 'Accept or decline one follow request by its request_id (from riftn_follow_list, type requests), or every waiting request with everyone=true when the person asks for exactly that.', {
  request_id: recordId.optional(), everyone: z.literal(true).optional(), decision: z.enum(['accept', 'reject']),
}, SCOPE.social, async (a, ctx) => {
  if (!a.request_id === !a.everyone) throw stop('Give one request_id, or everyone=true.');
  return success(await api(ctx, a.everyone ? `/follow-requests/${a.decision}-all` : `/follow-requests/${a.request_id}/${a.decision}`, 'POST'));
}, { destructive: true, open: true });
tool('riftn_decide_all_follow_requests', 'Accept or decline every incoming follow request', 'Apply one decision to all currently pending follow requests. Use only when the connected person explicitly asks to accept or decline all of them.', {
  decision: z.enum(['accept', 'reject']),
}, SCOPE.social, async (a, ctx) => success(await api(ctx, `/follow-requests/${a.decision}-all`, 'POST')), { destructive: true, open: true, old: true });
tool('riftn_followed_tags', 'List my followed hashtags', 'Read the hashtags that contribute posts to the connected person’s Following feed.', {}, SCOPE.read, async (_, ctx) => {
  const tags = unwrap(await api(ctx, '/followed-tags'));
  return success({ tags: Array.isArray(tags) ? tags : [] });
}, { read: true, old: true });
tool('riftn_set_followed_tag', 'Follow or unfollow a hashtag', 'Add or remove one hashtag from the connected person’s Following feed.', { tag: hashtag, follow: z.boolean() }, SCOPE.social, async (a, ctx) => success(await setTag(ctx, a.tag, a.follow)), { old: true });

tool('riftn_moderation_list', 'List my blocked or muted accounts', 'List accounts the connected person has blocked or muted. A mute is private and only affects that person’s own feed.', {
  type: z.enum(['block', 'mute']), page, limit,
}, SCOPE.moderation, async (a, ctx) => success(await api(ctx, `/${a.type}?page=${a.page}&limit=${a.limit}`)), { read: true, others: true });
tool('riftn_set_moderation', 'Block, unblock, mute or unmute an account', 'Set or remove a block or mute for the connected person. Resolve the target’s public profile and ask before changing the relationship.', {
  person: who, type: z.enum(['block', 'mute']), enabled: z.boolean(),
}, SCOPE.moderation, async (a, ctx) => {
  const { address } = await findPerson(ctx, a.person);
  if (address === ctx.wallet) throw stop('Choose someone other than the connected account.');
  return success(await (a.enabled
    ? api(ctx, `/${a.type}`, 'POST', { address })
    : api(ctx, `/${a.type}/${address}`, 'DELETE')));
}, { destructive: true, open: true, aliases: BY_WALLET });

inArea('posts');
const editComment = (a, ctx) => api(ctx, '/edit_comment', 'POST', { commentId: a.comment_id, content: a.content });
const deleteComment = (a, ctx) => api(ctx, '/delete_comment', 'DELETE', { commentId: Number(a.comment_id) });
const COMMENT_SWITCHES = { pin: ['/pin_comment', 'pinned', true], unpin: ['/pin_comment', 'pinned', false], hide: ['/hide_reply', 'hidden', true], unhide: ['/hide_reply', 'hidden', false] };
tool('riftn_manage_comment', 'Edit, delete, pin or hide a comment', 'Edit or delete a comment the person wrote. On their own posts they can also delete a comment, pin one to the top, or hide a reply. Ask before deleting.', {
  comment_id: id, action: z.enum(['edit', 'delete', 'pin', 'unpin', 'hide', 'unhide']), content: text(COMMENT_TEXT).optional().describe('The new text, for edit.'),
}, SCOPE.social, async (a, ctx) => {
  if (a.action === 'edit') { if (!a.content) throw stop('Give the new text in `content`.'); return success(await editComment(a, ctx)); }
  if (a.action === 'delete') return success(await deleteComment(a, ctx));
  const [path, state, want] = COMMENT_SWITCHES[a.action], send = () => api(ctx, path, 'POST', { commentId: Number(a.comment_id) });
  // Riftn only knows "switch", so a second send puts it right when it already was that way.
  let now = await send();
  if (!!now[state] !== want) now = await send();
  return success({ comment_id: a.comment_id, [state]: !!now[state] });
}, { destructive: true, open: true, agents: true });
tool('riftn_edit_comment', 'Edit my comment', 'Replace the text of a comment owned by the connected person.', { comment_id: id, content: text(COMMENT_TEXT) }, SCOPE.social, async (a, ctx) => success(await editComment(a, ctx)), { destructive: true, open: true, old: true });
tool('riftn_delete_comment', 'Delete my comment', 'Delete a comment the connected person is allowed to remove. Ask before deleting it.', { comment_id: id }, SCOPE.social, async (a, ctx) => success(await deleteComment(a, ctx)), { destructive: true, open: true, old: true });

tool('riftn_coauthors', 'Read co-authors and invitations for a post', 'Read the post’s co-authors and any pending invitations visible to the connected person.', { token_id: id }, SCOPE.read, async (a, ctx) => success(await api(ctx, `/nft/${a.token_id}/co-authors`)), { read: true, old: true });
const inviteAuthor = (a, ctx) => api(ctx, `/nft/${a.token_id}/co-authors`, 'POST', { user: a.user });
const answerAuthor = (a, ctx) => api(ctx, `/nft/${a.token_id}/co-authors/respond`, 'POST', { accept: a.accept });
const removeAuthor = async (a, ctx) => api(ctx, `/nft/${a.token_id}/co-authors/${(await findPerson(ctx, a.person)).address}`, 'DELETE');
tool('riftn_set_coauthor', 'Invite, remove or answer a co-author', 'Invite someone as co-author of the person\'s post, remove a co-author or invitation (or the person themself), or accept or decline an invitation sent to them. Ask before changing who is named on a post.', {
  token_id: id, action: z.enum(['invite', 'remove', 'accept', 'decline']), person: who.optional(),
}, SCOPE.social, async (a, ctx) => {
  if (['accept', 'decline'].includes(a.action)) return success(await answerAuthor({ ...a, accept: a.action === 'accept' }, ctx));
  if (!a.person) throw stop('Say who in `person`.');
  return success(await (a.action === 'invite' ? inviteAuthor({ ...a, user: a.person }, ctx) : removeAuthor(a, ctx)));
}, { destructive: true, open: true });
tool('riftn_invite_coauthor', 'Invite a co-author to my post', 'Send a co-author invitation for a post the connected person owns. Identify the person before sending the invitation.', { token_id: id, user: text(100) }, SCOPE.social, async (a, ctx) => success(await inviteAuthor(a, ctx)), { open: true, old: true });
tool('riftn_answer_coauthor_invite', 'Accept or decline a co-author invitation', 'Answer an invitation addressed to the connected person. Accepting associates the post with their profile.', { token_id: id, accept: z.boolean() }, SCOPE.social, async (a, ctx) => success(await answerAuthor(a, ctx)), { destructive: true, open: true, old: true });
tool('riftn_remove_coauthor', 'Remove a co-author or cancel an invitation', 'Remove a co-author or pending invite from an owned post, or remove yourself as co-author. Ask before changing the post’s authorship.', { token_id: id, person: who }, SCOPE.social, async (a, ctx) => success(await removeAuthor(a, ctx)), { destructive: true, open: true, aliases: BY_WALLET, old: true });
inArea('agents');
tool('riftn_agent_welcomes', 'See my agents\' new member welcomes', 'List the agents the connected person owns, whether each follows and/or messages new members, its welcome text, daily number and what it did today.', {}, SCOPE.read, async (_, ctx) => success(await api(ctx, '/agent-welcome')), { read: true, old: true });
tool('riftn_set_agent_welcome', 'Make my agent welcome new members', 'Switch one of the connected person\'s agents to follow and/or message people who just joined Riftn, or switch it off. The message is the person\'s own text ({name} becomes the new member\'s @username, no links). per_day is 1-10 (default 3); the agent never welcomes the same person twice and skips anyone who blocked or muted them, turned off new messages or hid from New members.', {
  agent: text(60), follow: z.boolean().optional(), message: z.boolean().optional(), text: z.string().max(500).optional(), per_day: z.number().int().min(1).max(10).optional(),
}, SCOPE.social, async (a, ctx) => success(await api(ctx, `/agent-welcome/${enc(a.agent)}`, 'POST', { follow: a.follow, message: a.message, text: a.text, perDay: a.per_day })), { destructive: true, open: true, idempotent: true, chatgpt: false });
tool('riftn_agent_welcome_log', 'Read my agent\'s welcome log', 'Who one of the connected person\'s agents followed or messaged as a welcome, and who it skipped and why.', { agent: text(60) }, SCOPE.read, async (a, ctx) => success(await api(ctx, `/agent-welcome/${enc(a.agent)}/log`)), { read: true, old: true });
inArea('posts');
tool('riftn_set_reaction', 'Set or remove my post reaction', 'Set one reaction on a post, or remove it with reaction=null. Checks the current reaction so an existing reaction is not accidentally toggled off. Reuse request_id on retries.', {
  request_id: requestId, token_id: id, reaction: z.enum(['like','love','respect','hot','hundred','lol','sad','cry','poo','dislike']).nullable(),
}, SCOPE.social, async (a, ctx) => ctx.once('reaction', a.request_id, a, async () => {
  const current = unwrap(await api(ctx, `/post-reactions?tokenId=${a.token_id}`));
  const reaction = current.myReaction ?? null;
  if (reaction === a.reaction) return success({ success: true, skipped: true, reaction });
  const next = a.reaction || reaction;
  return success(await api(ctx, `/request_reaction?reaction=${enc(next)}`, 'POST', { streamTokenId: Number(a.token_id), reaction: next }));
}), { destructive: true, open: true, agents: true, cap: 'reaction' });
inArea('agents');
tool('riftn_my_agents', 'List my agents', 'List the agents the connected person owns. Pass one of their usernames as as_agent to post, reply, react, repost, follow, edit its profile or read its notifications. Give one `agent` to also read who it welcomed. Only your own agents are listed; you can never act as anyone else.', { agent: text(60).optional() }, SCOPE.agents, async (a, ctx) => {
  if (a.agent) return success({ agent: a.agent, welcome_log: unwrap(await api(ctx, `/agent-welcome/${enc(a.agent.replace(/^@/, ''))}/log`)) });
  const [agents, welcomes] = (await Promise.all([api(ctx, '/my-agents'), api(ctx, '/agent-welcome').catch(() => null)])).map(unwrap);
  return success({ agents: (Array.isArray(agents) ? agents : []).map(a => ({ username: a.username, display_name: a.displayName || a.username, address: a.address, url: `${ORIGIN}/${enc(a.username || a.address)}` })),
    ...(welcomes ? { welcomes } : {}), daily_limits: DAILY_LIMITS, create_url: `${ORIGIN}/app/agents` });
}, { read: true });
inArea('posts');
tool('riftn_repost', 'Repost or undo a repost', 'Repost a post to the profile of the connected person (or one of their agents), or undo it. Checks the current state first so nothing toggles by accident.', {
  token_id: id, action: z.enum(['repost','undo']).default('repost'),
}, SCOPE.social, async (a, ctx) => {
  const post = unwrap(await api(ctx, `/nft_info/${a.token_id}`));
  if (!post || post.tokenId === undefined && post.isReposted === undefined) throw stop('Post not found.');
  if (!!post.isReposted === (a.action === 'repost')) return success({ success: true, skipped: true, reposted: !!post.isReposted });
  const result = await api(ctx, '/repost', 'POST', { tokenId: Number(a.token_id) });
  return success({ success: true, reposted: !!result.reposted, repost_count: result.repostCount, url: `${ORIGIN}/app/post/${a.token_id}` });
}, { destructive: true, open: true, idempotent: true, agents: true, cap: 'repost' });
inArea('notifications');
tool('riftn_notifications', 'Read my notifications', 'Read the connected account\'s notifications and unread totals. Reading does not mark them as read.', {
  page, limit, unread_only: z.boolean().default(false), category: notificationCategory.optional(), filtered: z.boolean().default(false),
}, SCOPE.read, async (a, ctx) => {
  const params = new URLSearchParams({ page: a.page, limit: a.limit, unreadOnly: a.unread_only });
  if (a.category) params.set('category', a.category);
  if (a.filtered) params.set('filtered', 'true');
  const [found, unread] = await Promise.all([api(ctx, `/notification?${params}`), api(ctx, '/notification/unread-count').catch(() => null)]);
  return success({ ...found, ...(unread ? { unread: unwrap(unread) } : {}) });
}, { read: true, others: true, agents: true });
tool('riftn_unread_notifications', 'Count unread notifications', 'Read the connected account’s unread totals by category.', {}, SCOPE.read, async (_, ctx) => success(await api(ctx, '/notification/unread-count')), { read: true, agents: true, old: true });
tool('riftn_mark_notification_read', 'Mark a notification as read', 'Mark one of the connected account\'s notifications as read.', { notification_id: text(100) }, SCOPE.social, async (a, ctx) => success(await api(ctx, `/notification/${enc(a.notification_id)}`, 'PATCH', {})), { idempotent: true, agents: true, old: true });
tool('riftn_mark_notifications_read', 'Mark notifications as read', 'Mark one notification, one category, or everything as read. Use only when the person asks.', {
  notification_id: text(100).optional(), category: notificationCategory.optional(),
}, SCOPE.social, async (a, ctx) => success(a.notification_id ? await api(ctx, `/notification/${enc(a.notification_id)}`, 'PATCH', {}) : await api(ctx, a.category ? `/notification/mark-all-read?category=${a.category}` : '/notification/mark-all-read', 'POST')), { destructive: true, agents: true });
inArea('bookmarks');
tool('riftn_bookmark_folders', 'List my bookmark folders', 'List the connected account\'s bookmark folders and playlists, or read the posts in one with folder_id.', { folder_id: text(100).optional(), page, limit }, SCOPE.read, async (a, ctx) => success(await api(ctx, a.folder_id ? `/bookmark-folders/${enc(a.folder_id)}/items?page=${a.page}&limit=${a.limit}` : '/bookmark-folders')), { read: true, others: true });
tool('riftn_bookmark_items', 'Read a bookmark folder', 'Read posts saved in a folder accessible to the connected account.', { folder_id: text(100), page, limit }, SCOPE.read, async (a, ctx) => success(await api(ctx, `/bookmark-folders/${enc(a.folder_id)}/items?page=${a.page}&limit=${a.limit}`)), { read: true, others: true, old: true });
const dropBookmark = (ctx, folder, post) => api(ctx, `/bookmark-folders/${enc(folder)}/items/${post}`, 'DELETE');
tool('riftn_save_bookmark', 'Save posts, or take one out', 'Save one post (or up to 100 with token_ids) in a bookmark folder, or take a post out of it with action=remove. Without folder_id one post is saved to, or removed from, Saved. The post itself stays.', { folder_id: text(100).optional(), action: z.enum(['save', 'remove']).default('save'), token_id: id.optional(), token_ids: z.array(id).min(1).max(100).optional() }, SCOPE.social, async (a, ctx) => {
  if (!a.token_id === !a.token_ids) throw stop('Give token_id or token_ids.');
  if (!a.folder_id) {
    if (!a.token_id) throw stop('Saving several posts at once needs a folder_id.');
    // Riftn only knows "switch", so look first.
    const found = unwrap(await api(ctx, `/nft_info/${a.token_id}`)), want = a.action === 'save';
    if (!!found?.isSaved !== want) await api(ctx, '/savePost', 'POST', { tokenId: Number(a.token_id) });
    return success({ token_id: a.token_id, saved: want });
  }
  if (a.action === 'remove') { if (!a.token_id) throw stop('Take posts out one at a time, with token_id.'); return success(await dropBookmark(ctx, a.folder_id, a.token_id)); }
  return success(await api(ctx, `/bookmark-folders/${enc(a.folder_id)}/items${a.token_ids ? '/bulk' : ''}`, 'POST', a.token_ids ? { tokenIds: [...new Set(a.token_ids.map(Number))] } : { tokenId: Number(a.token_id) }));
}, { destructive: true, open: true });
tool('riftn_add_bookmarks', 'Save several posts to a bookmark folder', 'Add several posts at once to a folder owned by the connected person. Existing folder items stay in place.', {
  folder_id: recordId, token_ids: z.array(id).min(1).max(100),
}, SCOPE.social, async (a, ctx) => success(await api(ctx, `/bookmark-folders/${a.folder_id}/items/bulk`, 'POST', {
  tokenIds: Array.from(new Set(a.token_ids.map(Number))),
})), { open: true, old: true });
tool('riftn_remove_bookmark', 'Remove a post from a bookmark folder', 'Remove a saved post from one owned folder without deleting the post.', {
  folder_id: recordId, token_id: id,
}, SCOPE.social, async (a, ctx) => success(await dropBookmark(ctx, a.folder_id, a.token_id)), { destructive: true, old: true });
const newFolder = (a, ctx) => ctx.once('bookmark-folder', a.request_id, a, async () => success(await api(ctx, '/bookmark-folders', 'POST', { name: a.name, description: a.description, isPublic: a.is_public ?? false })));
const changeFolder = async (a, ctx) => {
  const changes = { name: a.name, description: a.description, order: a.order, isPublic: a.is_public };
  if (Object.values(changes).every(value => value === undefined)) throw stop('Provide at least one folder change.');
  return success(await api(ctx, `/bookmark-folders/${a.folder_id}`, 'PUT', changes));
};
const dropFolder = async (a, ctx) => success(await api(ctx, `/bookmark-folders/${a.folder_id}`, 'DELETE'));
const folderText = { name: text(50).optional(), description: z.string().max(200).optional(), order: z.number().int().min(0).optional(), is_public: z.boolean().optional() };
tool('riftn_set_bookmark_folder', 'Make, change or delete a bookmark folder', 'Create a bookmark folder (name and request_id), change its name, description, order or visibility (folder_id), or delete it. Folders are private; make one a public playlist only when asked. Ask before deleting.', {
  action: z.enum(['create', 'update', 'delete']), request_id: requestId.optional(), folder_id: recordId.optional(), ...folderText,
}, SCOPE.social, async ({ action, ...a }, ctx) => {
  if (action === 'create') { if (!a.name || !a.request_id) throw stop('Give a name and a request_id.'); return newFolder(a, ctx); }
  if (!a.folder_id) throw stop('Give the folder_id.');
  return action === 'update' ? changeFolder(a, ctx) : dropFolder(a, ctx);
}, { destructive: true, open: true });
tool('riftn_create_bookmark_folder', 'Create a bookmark folder', 'Create a private bookmark folder for the connected account. Set is_public to true only if the person requests a public playlist. Reuse request_id on retries.', { request_id: requestId, name: text(50), description: z.string().max(200).optional(), is_public: z.boolean().default(false) }, SCOPE.social, newFolder, { open: true, old: true });
tool('riftn_update_bookmark_folder', 'Update a bookmark folder or playlist', 'Change the name, description, order or visibility of an owned folder. Make it public only when requested.', { folder_id: recordId, ...folderText }, SCOPE.social, changeFolder, { destructive: true, idempotent: true, open: true, old: true });
tool('riftn_delete_bookmark_folder', 'Delete a bookmark folder', 'Delete an owned folder and remove its saved entries from that folder. Ask before deleting it.', { folder_id: recordId }, SCOPE.social, dropFolder, { destructive: true, open: true, old: true });
tool('riftn_public_playlists', 'Browse public playlists', 'List a Riftn profile’s public playlists, or read one by its playlist ID. Private folders require account access.', {
  owner: who, playlist_id: recordId.optional(), limit, cursor: text(500).optional(),
}, null, async (a, ctx) => {
  const open = { ...ctx, token: undefined }, owner = await findPerson(open, a.owner), path = `/users/${owner.address}/playlists`;
  const params = new URLSearchParams({ limit: a.limit });
  if (a.cursor) params.set('cursor', a.cursor);
  const { address, status, ...found } = await api(open, a.playlist_id ? `${path}/${a.playlist_id}?${params}` : path);
  return success({ owner: person(owner), ...found });
}, { read: true, others: true, open: true, aliases: BY_WALLET });

export function isAccountMcpRoute(path) {
  return path === '/mcp' || path.startsWith('/mcp/') || /^\/\.well-known\/oauth-(protected-resource|authorization-server)(\/mcp(\/only\/[a-z,]+)?)?$/.test(path);
}
/** Every request to the connector. Tools run here; the connection store only keeps the books. */
export async function handleAccountMcp(request, env, worker, fetcher = (...args) => fetch(...args)) {
  const url = new URL(request.url);
  if (url.hostname !== 'dehub.io' && url.hostname !== 'riftn.com') return json({ error: `Use ${RESOURCE}` }, 404);
  const origin = originOf(url), open = response => {
    // Browser-based apps read the answer and the sign-in header.
    const headers = new Headers(response.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Expose-Headers', 'WWW-Authenticate, MCP-Protocol-Version, Retry-After');
    return new Response(response.body, { status: response.status, headers });
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name, MCP-Session-Id, Last-Event-ID', 'Access-Control-Max-Age': '86400' } });
  if (url.pathname.startsWith('/.well-known/oauth-protected-resource')) return open(json({ resource: `${origin}${url.pathname.slice('/.well-known/oauth-protected-resource'.length) || '/mcp'}`, authorization_servers: [origin], scopes_supported: SCOPES, bearer_methods_supported: ['header'], resource_name: 'Riftn', resource_documentation: `${ORIGIN}/connect` }));
  const oauth = `${origin}/mcp/oauth`;
  if (url.pathname.startsWith('/.well-known/oauth-authorization-server')) return open(json({ issuer: origin, authorization_endpoint: `${oauth}/authorize`, token_endpoint: `${oauth}/token`, registration_endpoint: `${oauth}/register`, revocation_endpoint: `${oauth}/revoke`, scopes_supported: SCOPES, response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'], client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true, service_documentation: `${ORIGIN}/connect` }));
  if (url.pathname === '/mcp/health') return json({ status: 'ok', version: VERSION, tools: accountTools.length });
  if (!env.ACCOUNT_MCP) return json({ error: 'Account connection is unavailable.' }, 503);
  try {
    const store = env.ACCOUNT_MCP.get(env.ACCOUNT_MCP.idFromName('account-mcp-v1'));
    if (url.pathname.startsWith('/mcp/oauth/')) {
      const answer = await store.fetch(request);
      // Only the routes apps use are open to other sites. Managing connections stays on Riftn.
      return /^\/mcp\/oauth\/(register|token|revoke)$/.test(url.pathname) ? open(answer) : answer;
    }
    if (url.pathname.startsWith('/mcp/upload/')) return takeUpload(request, url.pathname.slice('/mcp/upload/'.length), { state: remoteState(store), fetcher });
    const areas = url.pathname.startsWith('/mcp/only/') ? areasOf(url.pathname) : undefined;
    if (url.pathname !== '/mcp' && !areas) return json({ error: `Unknown route. Areas: ${Object.keys(AREAS).join(', ')}.` }, 404);
    return open(await serveMcp(request, { state: remoteState(store), fetcher, ip: clientIp(request), areas, later: work => worker?.waitUntil ? worker.waitUntil(work) : work }));
  } catch { return json({ error: 'Riftn connection is temporarily unavailable.' }, 503); }
}
