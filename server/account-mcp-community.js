import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, enc, inArea, media, requestId, riftnDb, stop, success, text, tool, unwrap, uuid, when } from './account-mcp-kit.js';
import { only } from './account-mcp-shape.js';

/** Communities, events, proposals and the Build board. */

const cut = (value, max) => typeof value === 'string' && value.length > max ? `${value.slice(0, max)}…` : value;
const like = value => `ilike.${enc(`*${value.replace(/[%*_(),."\\]/g, ' ').trim()}*`)}`;
const REFUSED = {
  entry_payment_required: 'This community has an entry price. Pay it with riftn_prepare_payment first.',
  holder_gate_required: 'Only people who hold this community\'s token can join.',
};
/** Turns the codes the database answers with into words. */
const plain = async work => {
  try { return await work; } catch (error) {
    const known = Object.keys(REFUSED).find(code => error.message.includes(code));
    throw known ? stop(REFUSED[known]) : error;
  }
};
const community = (c, joined) => only({ community_id: c.id, name: c.name, kind: c.kind, about: cut(c.description, 400), members: c.member_count, private: c.is_private || undefined,
  entry_tokens: Number(c.entry_price) || undefined, holders_only: c.holder_gate_token ? true : undefined, membership: joined?.status === 'pending' ? 'asked to join' : joined?.role, url: `${ORIGIN}/app/communities/${c.slug}` });

inArea('communities');
tool('riftn_communities', 'Find communities', 'Search communities, groups and channels, list the ones the person is in with `mine`, or read one with its rules by community_id or slug.', {
  search: text(60).optional(), mine: z.boolean().default(false), community: text(100).optional().describe('One community: its community_id, slug or link.'), limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(5000).default(0),
}, SCOPE.read, async (a, ctx) => {
  const { db } = await riftnDb(ctx);
  const joined = new Map((await db(`community_members?select=community_id,role,status&wallet_address=eq.${ctx.wallet}&limit=500`)).map(row => [row.community_id, row]));
  if (a.community) {
    const key = a.community.replace(/^https:\/\/[^/]+\/(app\/)?communities\//, '').split(/[?#/]/)[0];
    const [found] = await db(`communities?select=*&${uuid.safeParse(key).success ? 'id' : 'slug'}=eq.${enc(key)}`);
    if (!found) throw stop('Community not found.');
    return success(only({ ...community(found, joined.get(found.id)), about: found.description, rules: (Array.isArray(found.rules) ? found.rules : []).map(rule => typeof rule === 'string' ? rule : only({ title: rule.title, text: rule.description ?? rule.text })), slow_mode_seconds: found.slow_mode_seconds || undefined }));
  }
  const ids = [...joined.keys()];
  if (a.mine && !ids.length) return success({ communities: [] });
  const rows = await db(`communities?select=id,name,slug,description,kind,is_private,member_count,entry_price,holder_gate_token&order=member_count.desc,id&limit=${a.limit}&offset=${a.offset}${a.search ? `&name=${like(a.search)}` : ''}${a.mine ? `&id=in.(${ids.join(',')})` : '&kind=neq.group'}`);
  return success({ communities: rows.map(row => community(row, joined.get(row.id))), more: rows.length === a.limit });
}, { read: true, others: true });
tool('riftn_join_community', 'Join or leave a community', 'Join a community or channel, ask to join a private one, or leave it. One with an entry price is joined with riftn_prepare_payment.', {
  community_id: uuid, action: z.enum(['join', 'leave']).default('join'),
}, SCOPE.community, async (a, ctx) => {
  const { db } = await riftnDb(ctx), mine = `community_members?community_id=eq.${a.community_id}&wallet_address=eq.${ctx.wallet}`;
  const [[found], [member]] = await Promise.all([db(`communities?select=id,name,slug,is_private,entry_price,kind,member_count&id=eq.${a.community_id}`), db(`${mine}&select=role,status`)]);
  if (!found) throw stop('Community not found.');
  if (a.action === 'leave') {
    if (!member) return success({ left: true, skipped: true, community: found.name });
    if (member.role === 'owner') throw stop('The owner can’t leave. Hand it over in the community settings first.');
    if (!(await db(mine, 'DELETE'))?.length) throw stop('Could not leave this community.');
    return success({ left: true, community: found.name });
  }
  if (!member) await plain(db('community_members', 'POST', { community_id: found.id, wallet_address: ctx.wallet, role: 'member', status: found.is_private ? 'pending' : 'active' }, 'return=minimal'));
  const status = member?.status ?? (found.is_private ? 'pending' : 'active');
  if (status === 'banned') throw stop('You can’t join this community.');
  return success({ joined: status === 'active', ...(status === 'pending' ? { status: 'The admins decide about your request.' } : {}), community: found.name, url: `${ORIGIN}/app/communities/${found.slug}` });
}, { destructive: true, open: true, idempotent: true });
tool('riftn_create_community', 'Create a community', 'Start a community, a group chat or a channel owned by the connected person. An entry price is paid in Tokens by everyone who joins. Reuse request_id on retries.', {
  request_id: requestId, name: text(60), about: text(1000).optional(), kind: z.enum(['community', 'group', 'channel']).default('community'), is_private: z.boolean().default(false), entry_tokens: z.number().int().min(1).max(1_000_000).optional(), picture_url: media.optional(), rules: z.array(text(300)).max(20).optional(),
}, SCOPE.community, async (a, ctx) => ctx.once('community', a.request_id, a, async () => {
  const { db } = await riftnDb(ctx), base = a.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `c-${a.request_id.slice(0, 8)}`;
  const taken = new Set((await db(`communities?select=slug&slug=like.${enc(`${base}*`)}&limit=200`)).map(row => row.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}${n}`;
  const [made] = await db('communities', 'POST', { name: a.name, slug, description: a.about ?? null, avatar_url: a.picture_url ?? null, creator_wallet_address: ctx.wallet, is_private: a.is_private, rules: (a.rules ?? []).map(rule => ({ title: rule, description: '' })),
    ...(a.kind === 'community' ? {} : { kind: a.kind }), ...(a.entry_tokens ? { entry_price: a.entry_tokens } : {}) });
  return success({ created: true, ...community(made, { role: 'owner' }) });
}), { open: true });

const event = (e, mine) => only({ event_id: e.id, title: e.title, about: cut(e.description, 600), starts_at: e.starts_at, ends_at: e.ends_at, place: e.location, host: e.creator_username && `@${e.creator_username}`, going: e.going_count, interested: e.interested_count,
  ticket_tokens: Number(e.gate_fee) || undefined, private: e.is_private || undefined, community_id: e.community_id, my_answer: mine, url: `${ORIGIN}/app/events/${e.event_number}` });
tool('riftn_events', 'Find events', 'List upcoming events, soonest first, search them, or list the ones the person made or answered with `mine`.', {
  search: text(60).optional(), mine: z.boolean().default(false), community_id: uuid.optional(), include_past: z.boolean().default(false), limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(5000).default(0),
}, SCOPE.read, async (a, ctx) => {
  const { db } = await riftnDb(ctx), answers = new Map((await db(`community_event_rsvps?select=event_id,status&wallet_address=eq.${ctx.wallet}&limit=500`)).map(row => [row.event_id, row.status]));
  const now = new Date(Date.now() - 3 * 3600_000).toISOString();
  const rows = await db(`community_events?select=*&order=starts_at.${a.include_past ? 'desc' : 'asc'},id&limit=${a.limit}&offset=${a.offset}${a.include_past ? '' : `&starts_at=gte.${enc(now)}`}${a.search ? `&title=${like(a.search)}` : ''}${a.community_id ? `&community_id=eq.${a.community_id}` : ''}${a.mine ? `&or=(creator_wallet_address.eq.${ctx.wallet}${answers.size ? `,id.in.(${[...answers.keys()].join(',')})` : ''})` : ''}`);
  return success({ events: rows.map(row => event(row, answers.get(row.id))), more: rows.length === a.limit });
}, { read: true, others: true });
tool('riftn_rsvp_event', 'Answer an event', 'Say you are going or interested, or take your answer back. An event with a ticket price is paid with riftn_prepare_payment first. A private event asks the host.', {
  event_id: uuid, answer: z.enum(['going', 'interested', 'remove']),
}, SCOPE.community, async (a, ctx) => {
  const { db } = await riftnDb(ctx), [found] = await db(`community_events?select=*&id=eq.${a.event_id}`);
  if (!found) throw stop('Event not found.');
  const mine = `community_event_rsvps?event_id=eq.${a.event_id}&wallet_address=eq.${ctx.wallet}`, [known] = await db(`${mine}&select=status`);
  if (a.answer === 'remove') { if (known) await db(mine, 'DELETE'); return success({ removed: true, event: found.title }); }
  if (known?.status === 'approved') return success({ answer: 'approved', skipped: true, event: found.title });
  if (Number(found.gate_fee) > 0 && a.answer === 'going' && known?.status !== 'going') throw stop(`This event needs a ticket for ${Number(found.gate_fee).toLocaleString('en-US')} Tokens. Buy it with riftn_prepare_payment (event_ticket).`);
  const status = found.is_private && ctx.wallet !== found.creator_wallet_address ? 'pending' : a.answer;
  await db('community_event_rsvps?on_conflict=event_id,wallet_address', 'POST', { event_id: a.event_id, wallet_address: ctx.wallet, status }, 'resolution=merge-duplicates,return=minimal');
  return success({ answer: status, ...(status === 'pending' ? { message: 'The host decides about your request.' } : {}), event: found.title, starts_at: found.starts_at, url: `${ORIGIN}/app/events/${found.event_number}` });
}, { destructive: true, open: true, idempotent: true });
tool('riftn_create_event', 'Create an event', 'Put up an event others can see and answer. A ticket price is paid in Tokens. Reuse request_id on retries.', {
  request_id: requestId, title: text(120), about: text(3000).optional(), starts_at: when, ends_at: when.optional(), place: text(200).optional().describe('An address, a link or "Online".'), community_id: uuid.optional(), ticket_tokens: z.number().int().min(1).max(1_000_000).optional(), is_private: z.boolean().default(false), cover_url: media.optional(),
}, SCOPE.community, async (a, ctx) => ctx.once('event', a.request_id, a, async () => {
  if (Date.parse(a.starts_at) <= Date.now()) throw stop('starts_at must be in the future.');
  if (a.ends_at && Date.parse(a.ends_at) <= Date.parse(a.starts_at)) throw stop('ends_at must be after starts_at.');
  const { db } = await riftnDb(ctx), me = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  const [made] = await db('community_events', 'POST', only({ title: a.title, description: a.about, starts_at: a.starts_at, ends_at: a.ends_at, location: a.place, community_id: a.community_id, gate_fee: a.ticket_tokens, is_private: a.is_private, cover_image_url: a.cover_url,
    creator_wallet_address: ctx.wallet, creator_username: me?.username, creator_avatar: me?.avatarImageUrl }));
  return success({ created: true, ...event(made) });
}), { open: true });
tool('riftn_cancel_event', 'Cancel my event', 'Delete an event the person made. Everyone who answered loses it. Ask before cancelling.', { event_id: uuid }, SCOPE.community, async (a, ctx) => {
  const { db } = await riftnDb(ctx), gone = await db(`community_events?id=eq.${a.event_id}&creator_wallet_address=eq.${ctx.wallet}`, 'DELETE');
  if (!gone?.length) throw stop('That is not one of your events.');
  return success({ cancelled: true, event: gone[0].title });
}, { destructive: true, open: true });

tool('riftn_proposals', 'Read proposals', 'Read what members are voting on and how it stands. A vote is signed by the person\'s own wallet, so voting happens in Riftn.', {
  status: z.enum(['open', 'decided']).default('open'), search: text(60).optional(), limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(5000).default(0),
}, null, async (a, ctx) => {
  const { db } = await riftnDb({ ...ctx, token: '' });
  const rows = await db(`governance_proposals?select=*&status=${a.status === 'open' ? 'eq.open' : 'in.(completed,passed,rejected)'}&order=created_at.desc&limit=${a.limit}&offset=${a.offset}${a.search ? `&title=${like(a.search)}` : ''}`);
  return success({ proposals: rows.map(p => only({ proposal_id: p.id, number: p.proposal_number, title: p.title, text: cut(p.description, 1500), by: p.author_username && `@${p.author_username}`, status: p.status, votes: p.vote_count, for: p.like_count, against: p.dislike_count, options: p.options, option_votes: p.option_tallies, ends_at: p.voting_ends_at, url: `${ORIGIN}/app/governance/${p.proposal_number ?? p.id}` })), more: rows.length === a.limit });
}, { read: true, others: true, open: true });

// ── The Build board: what members ask for ───────────────────────────────────

const KINDS = ['new_feature', 'bug_fix', 'ui_ux', 'performance', 'integration', 'other'];
const STATUS = { open: ['open', 'under_review'], queued: ['planned', 'in_progress'], shipped: ['shipped', 'completed'], declined: ['declined'] };
const wish = (r, vote) => only({ board_request_id: r.id, title: r.title, text: cut(r.description, 1200), kind: r.category, status: Object.keys(STATUS).find(key => STATUS[key].includes(r.status)) ?? r.status, note: r.status_note, by: r.author_username && `@${r.author_username}`, votes: r.vote_count, comments: r.comment_count,
  my_vote: vote === 1 ? 'up' : vote === -1 ? 'down' : undefined, private: r.is_private || undefined, asked_at: r.created_at, url: `${ORIGIN}/build?request=${r.id}` });
tool('riftn_build_board', 'Read the Build board', 'Read what members asked Riftn to build or fix, with votes and status. One board_request_id also gives its comments.', {
  status: z.enum(['open', 'queued', 'shipped', 'declined']).default('open'), sort: z.enum(['most_voted', 'newest']).default('newest'), search: text(60).optional(), mine: z.boolean().default(false), board_request_id: uuid.optional(), limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(5000).default(0),
}, SCOPE.read, async (a, ctx) => {
  const { db } = await riftnDb(ctx);
  const rows = await db(`feature_requests?select=*&${a.board_request_id ? `id=eq.${a.board_request_id}` : `order=${a.sort === 'newest' ? 'created_at' : 'vote_count'}.desc,id&limit=${a.limit}&offset=${a.offset}${a.mine ? `&author_wallet_address=eq.${ctx.wallet}` : `&status=in.(${STATUS[a.status].join(',')})`}${a.search ? `&title=${like(a.search)}` : ''}`}`);
  if (a.board_request_id && !rows.length) throw stop('Request not found.');
  const votes = new Map(rows.length ? (await db(`feature_request_votes?select=feature_request_id,vote_type&wallet_address=eq.${ctx.wallet}&feature_request_id=in.(${rows.map(row => row.id).join(',')})`)).map(row => [row.feature_request_id, row.vote_type]) : []);
  if (!a.board_request_id) return success({ requests: rows.map(row => wish(row, votes.get(row.id))), more: rows.length === a.limit });
  const comments = await db(`feature_request_comments?select=id,username,content,parent_id,created_at&feature_request_id=eq.${a.board_request_id}&order=created_at&limit=200`);
  return success({ ...wish({ ...rows[0] }, votes.get(rows[0].id)), text: rows[0].description, conversation: comments.map(c => only({ comment_id: c.id, by: c.username && `@${c.username}`, text: c.content, reply_to: c.parent_id, at: c.created_at })) });
}, { read: true, others: true });
tool('riftn_request_feature', 'Ask Riftn to build or fix something', 'Post a request or a bug report on the Build board, where members vote and the team answers. Search the board for the same idea first. Reuse request_id on retries.', {
  request_id: requestId, title: text(140), text: text(4000), kind: z.enum(KINDS).default('new_feature'), is_private: z.boolean().default(false).describe('Only the person and the team can read it.'), picture_urls: z.array(media).max(6).optional(),
}, SCOPE.community, async (a, ctx) => ctx.once('build-request', a.request_id, a, async () => {
  const { db } = await riftnDb(ctx), me = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  const [made] = await db('feature_requests', 'POST', { title: a.title, description: a.text, category: a.kind, author_wallet_address: ctx.wallet, author_username: me?.username ?? null, author_avatar: me?.avatarImageUrl ?? null, image_url: a.picture_urls?.[0] ?? null,
    ...(a.picture_urls?.length ? { image_urls: a.picture_urls } : {}), ...(a.is_private ? { is_private: true } : {}) });
  return success({ posted: true, ...wish(made) });
}), { open: true });
tool('riftn_answer_request', 'Vote or comment on the Build board', 'Vote a request up or down, take the vote back, or write a comment under it. Reuse request_id on retries.', {
  request_id: requestId, board_request_id: uuid.describe('From riftn_build_board.'), vote: z.enum(['up', 'down', 'none']).optional(), comment: text(2000).optional(), reply_to: uuid.optional(),
}, SCOPE.community, async (a, ctx) => ctx.once('build-answer', a.request_id, a, async () => {
  if (!a.vote && !a.comment) throw stop('Give a vote or a comment.');
  const { db } = await riftnDb(ctx), done = { board_request_id: a.board_request_id };
  if (a.vote === 'none') await db(`feature_request_votes?feature_request_id=eq.${a.board_request_id}&wallet_address=eq.${ctx.wallet}`, 'DELETE');
  else if (a.vote) await db('feature_request_votes?on_conflict=feature_request_id,wallet_address', 'POST', { feature_request_id: a.board_request_id, wallet_address: ctx.wallet, vote_type: a.vote === 'up' ? 1 : -1 }, 'resolution=merge-duplicates,return=minimal');
  if (a.vote) done.vote = a.vote;
  if (a.comment) {
    const me = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
    const [made] = await db('feature_request_comments', 'POST', { feature_request_id: a.board_request_id, wallet_address: ctx.wallet, username: me?.username ?? null, avatar: me?.avatarImageUrl ?? null, content: a.comment, parent_id: a.reply_to ?? null });
    done.comment_id = made?.id;
  }
  return success({ done: true, ...done });
}), { open: true, cap: 'comment' });
