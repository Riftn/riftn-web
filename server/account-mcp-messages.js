import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, enc, findPerson, id, inArea, nameOf, page, query, requestId, riftnDb, stop, success, text, tool, unwrap, uuid, when, who } from './account-mcp-kit.js';
import { only, person, picture } from './account-mcp-shape.js';

/** Private messages, notes and group chats. Encrypted chats stay on the person's own devices. */

const chatId = z.string().regex(/^[a-f0-9]{24}$/i).describe('From riftn_chats.');
const sealed = content => typeof content === 'string' && content.startsWith('e2e:');
const LOCKED = 'Encrypted. Open it in Riftn.';
const link = chat => `${ORIGIN}/app/messages/${chat}`;
const message = m => only({
  message_id: String(m._id), from: person(m.sender), mine: m.author === 'me' || undefined, sent_at: m.createdAt, edited: m.isEdited || undefined,
  text: sealed(m.content) ? LOCKED : m.content, attachments: m.lock ? undefined : (m.mediaUrls || []).map(item => only({ type: item.type, url: sealed(m.content) ? undefined : picture(item.url) })),
  locked: m.lock ? 'Paid message. Unlock it in Riftn.' : undefined, voice_seconds: m.voiceDuration || undefined, tip_tokens: m.tipAmount || undefined,
  reply_to: m.replyTo?._id ? String(m.replyTo._id) : undefined,
});
const chatOf = (dm, prefs) => {
  const last = dm.messages?.at(-1), pref = prefs.get(String(dm._id)) || {};
  return only({ chat_id: String(dm._id), with: (dm.participants || []).map(p => person(p.participant)), unread: dm.unreadCount || undefined, last_message_at: dm.lastMessageAt,
    last_message: last && message(last), request: dm.isRequest || undefined, encrypted: !!pref.encryptedAt || undefined, muted: !!pref.mutedUntil || undefined, archived: !!pref.archivedAt || undefined, url: link(dm._id) });
};
const chatPrefs = async ctx => new Map((unwrap(await api(ctx, '/dm/chat-prefs')) || []).map(row => [String(row.conversationId), row]));
/** The chat with a person, opened when there is none yet. */
async function openChat(ctx, a) {
  if (!a.chat_id === !a.to) throw stop('Say who gets the message: `to` or `chat_id`.');
  let chat = a.chat_id, to;
  if (a.to) {
    to = await findPerson(ctx, a.to);
    if (to.address === ctx.wallet) throw stop('You can’t message yourself.');
    chat = String((await api(ctx, '/dm/create', 'POST', { recipientAddress: to.address })).data?._id || '');
    if (!chat) throw stop('Could not open that chat.');
  }
  if ((await chatPrefs(ctx)).get(chat)?.encryptedAt) throw stop('This chat is encrypted, so only Riftn on the person\'s own device can write in it.', { url: link(chat) });
  return { chat, to };
}

inArea('messages');
tool('riftn_chats', 'List my chats', 'List private chats, newest first, with the last message and how many are unread. `requests` lists first messages from people the person does not follow. `scheduled` lists messages still waiting to be sent.', {
  unread_only: z.boolean().default(false), requests: z.boolean().default(false), scheduled: z.boolean().default(false), search: text(60).optional().describe('Part of a name or @username.'), limit: z.number().int().min(1).max(50).default(20),
}, SCOPE.messages, async (a, ctx) => {
  if (a.scheduled) {
    const waiting = unwrap(await api(ctx, '/dm/scheduled'));
    return success({ scheduled: (Array.isArray(waiting) ? waiting : []).map(row => only({ scheduled_id: row._id, chat_id: row.dmId, text: sealed(row.content) ? LOCKED : row.content, send_at: row.sendAt, status: row.status, problem: row.failureReason })) });
  }
  const [chats, prefs] = await Promise.all([api(ctx, `/dm/contacts/${ctx.wallet}`), chatPrefs(ctx)]), wanted = a.search?.replace(/^@/, '').toLowerCase();
  const rows = (Array.isArray(chats) ? chats : []).map(dm => chatOf(dm, prefs)).filter(chat => (!a.unread_only || chat.unread) && !!chat.request === a.requests
    && (!wanted || (chat.with || []).some(p => `${p?.username ?? ''} ${p?.display_name ?? ''}`.toLowerCase().includes(wanted))))
    .sort((x, y) => Date.parse(y.last_message_at || 0) - Date.parse(x.last_message_at || 0));
  return success({ chats: rows.slice(0, a.limit), more: rows.length > a.limit });
}, { read: true, others: true, agents: true });

tool('riftn_read_chat', 'Read a chat', 'Read the messages in one private chat, oldest first. `skip` goes further back. Does not mark it as read.', {
  chat_id: chatId, skip: z.number().int().min(0).max(5000).default(0), limit: z.number().int().min(1).max(50).default(20), search: text(100).optional(),
}, SCOPE.messages, async (a, ctx) => {
  const rows = (await api(ctx, `/dm/messages/${a.chat_id}?${query({ skip: a.skip, limit: a.limit, q: a.search })}`)).messages || [];
  return success({ chat_id: a.chat_id, messages: rows.map(message), more: rows.length === a.limit, url: link(a.chat_id) });
}, { read: true, others: true, agents: true });

tool('riftn_send_message', 'Send a private message', 'Send a text, or share a post, to a person or into a chat, now or at a later time. Ask first unless the person gave the exact words and who gets them. Reuse request_id on retries.', {
  request_id: requestId, to: who.optional(), chat_id: chatId.optional(), text: text(4000).optional(), token_id: id.optional().describe('A post to share.'), reply_to: z.string().regex(/^[a-f0-9]{24}$/i).optional().describe('The message_id this answers.'), send_at: when.optional(),
}, SCOPE.messages, async (a, ctx) => ctx.once('message', a.request_id, a, async () => {
  if (!a.text && !a.token_id) throw stop('Give the text, or the token_id of a post to share.');
  if (a.send_at && Date.parse(a.send_at) <= Date.now()) throw stop('send_at must be in the future.');
  if (a.send_at && a.token_id) throw stop('A post is shared right away. For later, send its link as text.');
  const { chat, to } = await openChat(ctx, a), body = { dmId: chat, content: a.text, replyTo: a.reply_to };
  if (a.token_id) {
    await api(ctx, '/dm/forward', 'POST', { conversationId: chat, tokenId: Number(a.token_id) });
    // The post is there now, so a problem with the words must not send it again.
    const said = a.text && await api(ctx, '/dm/quick-reply', 'POST', body).then(() => null, error => `The post was shared, but not the text: ${error.message}`);
    return success(only({ chat_id: chat, to: to && nameOf(to), sent: true, shared_post: a.token_id, problem: said, url: link(chat) }));
  }
  const done = unwrap(await (a.send_at ? api(ctx, '/dm/scheduled', 'POST', { ...body, sendAt: a.send_at }) : api(ctx, '/dm/quick-reply', 'POST', body)));
  return success(only({ chat_id: chat, to: to && nameOf(to), sent: !a.send_at && done.status === 'sent' || undefined, status: a.send_at ? 'scheduled' : done.status, message_id: done.messageId, scheduled_id: a.send_at ? done._id : undefined, send_at: done.sendAt, url: link(chat) }));
}), { destructive: true, open: true, agents: true, cap: 'message' });

tool('riftn_cancel_message', 'Cancel a scheduled message', 'Delete a private message before it is sent.', { scheduled_id: z.string().regex(/^[a-f0-9]{24}$/i) }, SCOPE.messages, async (a, ctx) => {
  await api(ctx, `/dm/scheduled/${a.scheduled_id}`, 'DELETE');
  return success({ cancelled: true, scheduled_id: a.scheduled_id });
}, { destructive: true, idempotent: true, agents: true });

tool('riftn_update_chat', 'Mute, archive, pin or mark a chat', 'Change how one chat behaves for the connected person only. `unread: false` marks it as read. `accept_request` lets a new person into the inbox.', {
  chat_id: z.union([chatId, z.string().regex(/^community:[0-9a-f-]{36}$/i)]), pinned: z.boolean().optional(), archived: z.boolean().optional(), muted: z.boolean().optional(), unread: z.boolean().optional(), accept_request: z.literal(true).optional(),
}, SCOPE.messages, async (a, ctx) => {
  const change = only({ pinned: a.pinned, archived: a.archived, unread: a.unread, accepted: a.accept_request });
  if (a.muted !== undefined) change.mutedUntil = a.muted ? 'forever' : null;
  if (!Object.keys(change).length) throw stop('Say what to change.');
  await api(ctx, `/dm/chat-prefs/${enc(a.chat_id)}`, 'POST', change);
  if (a.unread === false && !a.chat_id.startsWith('community:')) {
    const last = (await api(ctx, `/dm/messages/${a.chat_id}?limit=1`)).messages?.at(-1);
    if (last) await api(ctx, `/dm/read-position/${a.chat_id}`, 'POST', { messageId: String(last._id), at: last.createdAt });
  }
  return success({ saved: true, chat_id: a.chat_id });
}, { destructive: true, idempotent: true, agents: true });

tool('riftn_notes', 'Read notes', 'Notes are short lines above Messages that stay for 24 hours. Reads yours and the ones of people you follow.', {}, SCOPE.messages, async (_, ctx) => {
  const row = unwrap(await api(ctx, '/notes')), song = s => s && `${s.title}${s.artist ? ` by ${s.artist}` : ''}`;
  const note = entry => entry?.note && only({ note_id: entry.note.id, from: person(entry.author), text: entry.note.text, place: entry.note.location, song: song(entry.note.song), likes: entry.note.likeCount, until: entry.note.expiresAt });
  return success({ mine: note(row?.mine) || null, notes: (row?.notes || []).map(note).filter(Boolean) });
}, { read: true, others: true });
tool('riftn_set_note', 'Put up or remove my note', 'Put up a note for 24 hours, for the people who follow you. It replaces the one you had. Leave everything out to take your note down.', {
  text: text(60).optional(), place: text(40).optional(),
}, SCOPE.messages, async (a, ctx) => {
  if (!a.text && !a.place) { await api(ctx, '/notes', 'DELETE'); return success({ removed: true }); }
  await api(ctx, '/notes', 'POST', { text: a.text, location: a.place });
  return success(only({ posted: true, text: a.text, place: a.place, hours: 24 }));
}, { destructive: true, open: true, idempotent: true });

// ── Group, channel and community chats ─────────────────────────────────────

const line = m => only({ message_id: m.id, from: only({ username: m.username, display_name: m.display_name }), text: m.content, picture: m.image_url, reply_to: m.reply_to_id, sent_at: m.created_at, pinned: m.pinned_at ? true : undefined });
tool('riftn_community_chat', 'Read a community chat', 'Read the newest messages in the chat of a community, group or channel. Private ones open for members only. `before` goes further back.', {
  community_id: uuid, before: z.object({ message_id: uuid, sent_at: when }).strict().optional().describe('The oldest message you already have.'), limit: z.number().int().min(1).max(50).default(30),
}, SCOPE.messages, async (a, ctx) => {
  const { db } = await riftnDb(ctx);
  const found = await db('rpc/community_chat_page_v1', 'POST', { _community_id: a.community_id, _before_at: a.before?.sent_at ?? null, _before_id: a.before?.message_id ?? null, _anchor_id: null, _limit: a.limit });
  const rows = Array.isArray(found) ? found : found?.messages ?? found?.rows ?? [];
  return success({ community_id: a.community_id, messages: rows.map(line).sort((x, y) => Date.parse(x.sent_at) - Date.parse(y.sent_at)) });
}, { read: true, others: true });
tool('riftn_send_community_message', 'Write in a community chat', 'Send a message into the chat of a community, group or channel the person is a member of. Everyone in it can read it. Reuse request_id on retries.', {
  request_id: requestId, community_id: uuid, text: text(2000), reply_to: uuid.optional(),
}, SCOPE.messages, async (a, ctx) => ctx.once('community-message', a.request_id, a, async () => {
  const { db } = await riftnDb(ctx), me = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  const [saved] = await db('community_chat_messages', 'POST', { community_id: a.community_id, wallet_address: ctx.wallet, username: me?.username ?? null, display_name: me?.displayName ?? null, avatar_url: me?.avatarImageUrl ?? null,
    content: a.text, message_type: 'text', reply_to_id: a.reply_to ?? null, reactions: {} });
  return success({ sent: true, message_id: saved?.id, community_id: a.community_id });
}), { destructive: true, open: true, cap: 'message' });
tool('riftn_public_chat', 'Read the public chat', 'Read the newest messages in Riftn\'s Public Chat, or in the chat of one live.', {
  post: id.optional().describe('The token_id of a live, for the chat of that live.'), limit: z.number().int().min(1).max(50).default(30),
}, null, async (a, ctx) => {
  const found = await api(ctx, `/livechat/messages?${query({ limit: a.limit, roomId: a.post && `stream:${a.post}` })}`);
  return success({ messages: (found.messages || []).map(m => only({ message_id: m.id, from: person(m.sender), text: m.content, sent_at: m.createdAt })), sign_in_for_more: found.signInRequired || undefined });
}, { read: true, others: true, open: true });
