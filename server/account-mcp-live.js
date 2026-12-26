import { z } from 'zod/v3';
import { ORIGIN, SCOPE, api, enc, file, findPerson, id, inArea, inlineImage, limit, media, requestId, riftnDb, stop, success, text, tool, unwrap, uuid, when, who } from './account-mcp-kit.js';
import { only, person, picture } from './account-mcp-shape.js';
import { momentSong, song } from './account-mcp-songs.js';

/** Lives, stages and moments. Going on air needs a camera or a microphone, so that part stays in the app. */

const recordOf = z.string().regex(/^[a-f0-9]{24}$/i);
const liveUrl = tokenId => tokenId ? `${ORIGIN}/app/post/${tokenId}` : undefined;
const show = s => only({ stream_id: s._id, token_id: s.tokenId && String(s.tokenId), title: s.title, about: s.description?.slice(0, 300), host: person(s.account), on_air: s.status === 'LIVE', watching: s.viewerCount, views: s.totalViews, likes: s.postLikes ?? s.likes,
  started_at: s.startedAt, planned_for: s.scheduledFor ?? s.scheduledAt, category: s.categories, url: liveUrl(s.tokenId) });
const stage = s => only({ stage_id: s.id, title: s.title, about: s.description, host: s.host_username && `@${s.host_username}`, status: s.status, starts_at: s.scheduled_at, started_at: s.status === 'scheduled' ? undefined : s.started_at, ended_at: s.ended_at,
  listening: s.status === 'live' ? s.listener_count + s.speaker_count : undefined, listens: s.total_listens || undefined, recording: s.recording_url || undefined, topic: s.topic, url: `${ORIGIN}/app/stages/${s.short_id}` });

inArea('live');
tool('dehub_lives', 'See who is live', 'List lives that are on air now and audio stages that are live, planned or recorded. With a stream_id it reads one live: who is watching, top supporters and the recap.', {
  show: z.enum(['now', 'planned', 'recordings']).default('now'), person: who.optional().describe('Only this host. Needed for lives that are planned.'), stream_id: recordOf.optional(), limit,
}, null, async (a, ctx) => {
  const open = { ...ctx, token: '' };
  if (a.stream_id) {
    const [recap, audience] = await Promise.all([api(open, `/live/${a.stream_id}/recap`), api(open, `/live/${a.stream_id}/audience`).catch(() => ({}))]);
    return success(only({ stream_id: a.stream_id, token_id: recap.tokenId && String(recap.tokenId), title: recap.title, on_air: recap.status === 'LIVE', host: person(recap.creator), started_at: recap.startedAt, ended_at: recap.endedAt, minutes: Math.round((recap.durationSec || 0) / 60),
      watching: audience.watching, here: (audience.here || []).slice(0, 20).map(person), peak: recap.peakViewers, views: recap.totalViews, tips: recap.tips, top_supporters: (recap.topTippers || []).map(t => only({ ...person(t), tokens: t.total ?? t.amount })), new_followers: recap.newFollowers, chat: recap.chat, reactions: recap.reactions, url: liveUrl(recap.tokenId) }));
  }
  const host = a.person && (await findPerson(open, a.person)).address, { db } = await riftnDb(open);
  const [state, order] = { now: ['live', 'started_at.desc'], planned: ['scheduled', 'scheduled_at.asc'], recordings: ['ended', 'started_at.desc'] }[a.show];
  const streams = a.show === 'recordings' || (a.show === 'planned' && !host) ? [] : await api(open, host ? `/live/user/${host}${a.show === 'planned' ? '/scheduled' : ''}` : `/live?limit=${a.limit}`);
  const stages = await db(`audio_spaces?select=*&status=eq.${state}&order=${order}&limit=${a.limit}${host ? `&host_wallet_address=ilike.${host}` : ''}${a.show === 'recordings' ? '&recording_url=not.is.null' : a.show === 'planned' ? `&scheduled_at=gte.${enc(new Date(Date.now() - 3600_000).toISOString())}` : ''}`);
  return success({ lives: (Array.isArray(streams) ? streams : unwrap(streams)?.items ?? []).filter(s => a.show !== 'now' || s.status === 'LIVE').map(show), stages: stages.map(stage) });
}, { read: true, others: true, open: true });
tool('dehub_schedule_stage', 'Plan or cancel a stage', 'Plan an audio stage for later, so people can set a reminder. The host opens Riftn to start it. With cancel_stage_id it deletes a planned stage of the person. Reuse request_id on retries.', {
  request_id: requestId, title: text(100).optional(), about: text(500).optional(), starts_at: when.optional(), cover_url: media.optional(), cancel_stage_id: uuid.optional(),
}, SCOPE.community, async (a, ctx) => ctx.once('stage', a.request_id, a, async () => {
  const { db } = await riftnDb(ctx);
  if (a.cancel_stage_id) {
    if (!(await db(`audio_spaces?id=eq.${a.cancel_stage_id}&status=eq.scheduled&host_wallet_address=ilike.${ctx.wallet}`, 'DELETE'))?.length) throw stop('That is not one of your planned stages.');
    return success({ cancelled: true, stage_id: a.cancel_stage_id });
  }
  if (!a.title || !a.starts_at) throw stop('Give a title and starts_at.');
  if (Date.parse(a.starts_at) <= Date.now()) throw stop('starts_at must be in the future.');
  const me = unwrap(await api(ctx, `/account_info/${ctx.wallet}`));
  const [made] = await db('audio_spaces', 'POST', { channel_name: `stage_${Date.now()}_${a.request_id.slice(0, 6)}`, title: a.title, description: a.about ?? null, host_wallet_address: ctx.wallet, host_username: me?.username ?? null, host_avatar: me?.avatarImageUrl ?? null,
    status: 'scheduled', scheduled_at: a.starts_at, cover_image_url: a.cover_url ?? null, speaker_count: 0, listener_count: 0 });
  return success({ planned: true, ...stage(made) });
}), { destructive: true, open: true });
tool('dehub_stage_reminder', 'Remind me of a stage', 'Get a notification when a planned stage starts, or switch that off.', { stage_id: uuid, remind: z.boolean().default(true) }, SCOPE.community, async (a, ctx) => {
  const { db } = await riftnDb(ctx), mine = `stage_reminders?space_id=eq.${a.stage_id}&wallet_address=eq.${ctx.wallet}`;
  if (!a.remind) await db(mine, 'DELETE');
  else if (!(await db(`${mine}&select=id`)).length) await db('stage_reminders', 'POST', { space_id: a.stage_id, wallet_address: ctx.wallet }, 'return=minimal');
  return success({ stage_id: a.stage_id, remind: a.remind });
}, { idempotent: true });

const moment = m => only({ moment_id: m.id, kind: m.type, caption: m.caption, picture: picture(m.posterUrl || (m.type === 'photo' ? m.mediaUrl : '')), video: m.type === 'video' ? picture(m.mediaUrl) : undefined, song: m.song && `${m.song.title}${m.song.artist ? ` by ${m.song.artist}` : ''}`, post: m.postTokenId ? String(m.postTokenId) : undefined,
  seen: m.viewed || undefined, liked: m.liked || undefined, comments: m.commentCount || undefined, views: m.viewCount, likes: m.likeCount, audience: m.audience === 'everyone' ? undefined : m.audience, posted_at: m.createdAt, until: m.expiresAt, url: `${ORIGIN}/app/moment/${m.id}` });
tool('dehub_moments', 'See moments', 'Moments are photos and short videos that stay up for a day. Lists the ones the person can see, one person\'s moments, or the comments on one moment.', {
  person: who.optional(), moment_id: recordOf.optional().describe('Read the comments on this one.'), limit,
}, SCOPE.read, async (a, ctx) => {
  if (a.moment_id) {
    const found = unwrap(await api(ctx, `/stories/${a.moment_id}/comments`));
    return success({ moment_id: a.moment_id, comments: (found.items ?? found.comments ?? []).map(c => only({ comment_id: c.id, from: person(c.author ?? c.user), text: c.text, at: c.createdAt })) });
  }
  if (a.person) { const found = unwrap(await api(ctx, `/stories/user/${(await findPerson(ctx, a.person)).address}`)); return success({ person: person(found.author), moments: (found.items || []).map(moment) }); }
  const { shelf = [] } = unwrap(await api(ctx, '/stories/shelf'));
  return success({ people: shelf.slice(0, a.limit).map(row => only({ ...person(row.author), mine: row.own || undefined, all_seen: row.seen, moments: row.items.map(moment) })) });
}, { read: true, others: true });
tool('dehub_create_moment', 'Post a moment', 'Put up a photo moment, or share a post as a moment, for 6, 12 or 24 hours. Use one picture source or token_id. Reuse request_id on retries.', {
  request_id: requestId, picture_url: media.optional(), image_data_url: z.string().max(5_600_030).optional(), token_id: id.optional().describe('Share this post.'), caption: text(300).optional(), audience: z.enum(['everyone', 'followers', 'close_friends']).default('everyone'), hours: z.union([z.literal(6), z.literal(12), z.literal(24)]).default(24), seconds: z.number().int().min(1).max(60).default(8).describe('How long a photo shows.'), allow_replies: z.boolean().default(true), song,
}, SCOPE.social, async (a, ctx) => ctx.once('moment', a.request_id, a, async () => {
  if ([a.picture_url, a.image_data_url, a.token_id].filter(Boolean).length !== 1) throw stop('Use one of picture_url, image_data_url or token_id.');
  const form = new FormData();
  for (const [key, value] of Object.entries(only({ type: a.token_id ? undefined : 'photo', postTokenId: a.token_id, caption: a.caption, audience: a.audience, expiresInHours: a.hours, photoDurationSeconds: a.token_id ? undefined : a.seconds, allowReplies: a.allow_replies, song: a.song && momentSong(a.song) }))) form.set(key, String(value));
  if (!a.token_id) form.append('file', a.picture_url ? await file(ctx, a.picture_url, 'image') : inlineImage(a.image_data_url), 'moment.jpg');
  const made = unwrap(await api(ctx, a.audience === 'close_friends' ? '/stories/custom-audience' : '/stories', 'POST', form));
  return success({ posted: true, ...moment(made?.story ?? made) });
}), { open: true, cap: 'post' });
tool('dehub_moment_action', 'Like, answer or delete a moment', 'Like a moment, write a comment under it, or delete one of your own.', {
  moment_id: recordOf, action: z.enum(['like', 'unlike', 'comment', 'delete']), text: text(500).optional(),
}, SCOPE.social, async (a, ctx) => {
  if (a.action === 'delete') { await api(ctx, `/stories/${a.moment_id}`, 'DELETE'); return success({ deleted: true, moment_id: a.moment_id }); }
  if (a.action === 'comment') {
    if (!a.text) throw stop('Write the comment in `text`.');
    const made = unwrap(await api(ctx, `/stories/${a.moment_id}/comments`, 'POST', { text: a.text }));
    return success(only({ commented: true, moment_id: a.moment_id, comment_id: made?.id ?? made?.comment?.id }));
  }
  await api(ctx, `/stories/${a.moment_id}/like`, 'POST', { liked: a.action === 'like' });
  return success({ moment_id: a.moment_id, liked: a.action === 'like' });
}, { destructive: true, open: true, cap: 'comment' });
