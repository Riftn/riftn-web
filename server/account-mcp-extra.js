import { z } from 'zod/v3';
import { ORIGIN, SCOPE, amount, api, enc, id, inArea, limit, page, query, recordId, requestId, riftnDb, stop, success, text, tool, unwrap } from './account-mcp-kit.js';
import { only, person } from './account-mcp-shape.js';

/** The rest of what people do in Riftn: quizzes, imports from other sites, things for sale, jobs and invites. */

const postUrl = tokenId => `${ORIGIN}/app/post/${tokenId}`;

// ── Around a post ───────────────────────────────────────────────────────────

inArea('posts');
tool('riftn_post_people', 'See who reacted to, quoted or made a post', 'List the people who reacted to one of the person\'s own posts (with each reaction), the posts that quote any post, or its co-authors and open invitations.', {
  token_id: id, show: z.enum(['reactions', 'quotes', 'coauthors']).default('reactions'), page, limit,
}, SCOPE.read, async (a, ctx) => {
  if (a.show === 'coauthors') return success(await api(ctx, `/nft/${a.token_id}/co-authors`));
  if (a.show === 'quotes') { const found = await api(ctx, `/quotes?${query({ tokenId: a.token_id, page: a.page, limit: a.limit })}`); return success({ quotes: found.result ?? [], total: found.pagination?.totalCount }); }
  const found = await api(ctx, `/post-likers?${query({ tokenId: a.token_id, page: a.page - 1, limit: a.limit })}`);
  return success(only({ people: (found.data || []).map(row => only({ ...person(row), reaction: row.reaction, at: row.likedAt })), counts: found.reactionCounts, total: found.pagination?.totalCount, more: found.pagination?.hasMore,
    note: found.canViewLikers === false ? 'Only the person who made a post can see who reacted.' : undefined }));
}, { read: true, others: true, agents: true });
tool('riftn_less_like_this', 'See less of something', 'Tell Riftn to show the person less like a post: just that post, everything from its creator, or one of its topics. undo=true takes it back.', {
  token_id: id, less_of: z.enum(['post', 'creator', 'topic']).default('post'), topic: text(60).optional(), undo: z.boolean().default(false),
}, SCOPE.profile, async (a, ctx) => {
  if (a.less_of === 'topic' && !a.topic && !a.undo) throw stop('Say which topic of the post.');
  const done = await api(ctx, '/not_interested', 'POST', { tokenId: Number(a.token_id), undo: a.undo, scope: a.less_of, topic: a.topic });
  return success(only({ token_id: a.token_id, less_like_this: !!done.notInterested, less_of: done.scope, topic: done.topic }));
}, { idempotent: true });

const question = z.object({ question: text(300), answers: z.array(text(120)).min(2).max(4), right_answer: z.number().int().min(0).max(3).describe('Zero-based index.') }).strict();
const quizView = quiz => only({ token_id: String(quiz.tokenId), topic: quiz.topic, points_per_question: quiz.pointsPerQuestion, people_played: quiz.attempts, is_mine: quiz.isCreator || undefined, day_streak: quiz.streak || undefined,
  questions: (quiz.questions || []).map((q, index) => only({ index, question: q.q, answers: q.options, right_answer: q.answer })), my_result: quiz.mine && only({ correct: quiz.mine.correct, total: quiz.mine.total, points: quiz.mine.points, answers: quiz.mine.answers }), url: postUrl(quiz.tokenId) });
tool('riftn_quiz', 'Read the quiz on a post', 'Read the questions of a quiz. The right answers only show after the person played it, or when it is their own.', { token_id: id }, SCOPE.read, async (a, ctx) => success(quizView((await api(ctx, `/quiz/${a.token_id}`)).quiz)), { read: true, others: true });
tool('riftn_answer_quiz', 'Play a quiz', 'Send the person\'s own answers to a quiz, one per question in order. A quiz can be played once, so let the person choose the answers and never answer for them.', {
  token_id: id, answers: z.array(z.number().int().min(0).max(3)).min(1).max(10).describe('Zero-based index of each answer.'),
}, SCOPE.social, async (a, ctx) => {
  const done = await api(ctx, `/quiz/${a.token_id}/answer`, 'POST', { answers: a.answers });
  return success(only({ correct: done.correct, total: done.total, points: done.points, badge_bonus: done.multiplier, day_streak: done.streak, questions: (done.questions || []).map((q, i) => ({ question: q.q, right_answer: q.options?.[q.answer], my_answer: q.options?.[a.answers[i]] })) }));
}, { destructive: true });
tool('riftn_create_quiz', 'Add a quiz to my post', 'Put a quiz of 1 to 10 questions on a post the person owns. Followers earn points for right answers. One new quiz a day; it can be corrected until someone has played it.', {
  token_id: id, topic: text(200), questions: z.array(question).min(1).max(10), points_per_question: z.number().int().min(1).max(100).default(10),
}, SCOPE.social, async (a, ctx) => {
  const wrong = a.questions.findIndex(q => q.right_answer >= q.answers.length);
  if (wrong >= 0) throw stop(`right_answer of question ${wrong + 1} is not one of its answers.`);
  const made = await api(ctx, '/quiz', 'POST', { tokenId: Number(a.token_id), topic: a.topic, pointsPerQuestion: a.points_per_question, questions: a.questions.map(q => ({ q: q.question, options: q.answers, answer: q.right_answer })) });
  return success({ saved: true, ...quizView(made.quiz) });
}, { destructive: true, open: true });

// ── Bringing in posts from other sites ──────────────────────────────────────

inArea('media');
const OWNER = 'Only for work the person made or may use: ask them, and send i_own_this=true only after they say so.';
const importView = job => only({ job_id: String(job.jobId), title: job.title, from: job.sourceLabel ?? (job.guid ? 'Podcast' : undefined), link: job.url, state: job.state, percent: job.percent, problem: job.failedReason, waiting: job.rateLimited || undefined,
  token_id: job.result?.createdTokenId && String(job.result.createdTokenId), url: job.result?.createdTokenId ? postUrl(job.result.createdTokenId) : undefined, can_cancel: job.canCancel || undefined });
tool('riftn_import_post', 'Bring a video, song or podcast over from another site', `Copy the person's own work from YouTube, TikTok, Instagram, X, Twitch, SoundCloud, Vimeo and more to Riftn, as a new post. Give a link; for a podcast give the feed link and which episodes. ${OWNER} It runs in the background; see riftn_imports. Reuse request_id on retries.`, {
  request_id: requestId, link: z.string().url().max(2000), kind: z.enum(['video', 'audio', 'image', 'podcast']).optional(), i_own_this: z.boolean(), title: text(140).optional(), about: text(2000).optional(), category: text(100).default('General'),
  episodes: z.array(text(500)).min(1).max(20).optional().describe('Episode IDs from riftn_look_up_link, for a podcast.'),
}, SCOPE.social, async (a, ctx) => {
  if (!a.i_own_this) throw stop('Ask the person whether this is their own work, or whether they may use it. Without that it can’t be brought over.');
  if (a.kind === 'podcast' && !a.episodes) throw stop('Say which episodes. Read them with riftn_look_up_link.');
  return ctx.once('import', a.request_id, a, async () => {
    const made = a.kind === 'podcast'
      ? await api(ctx, '/podcast_import', 'POST', { feedUrl: a.link, guids: a.episodes, ownershipConfirmed: true })
      : await api(ctx, '/youtube_import', 'POST', only({ url: a.link, ownershipConfirmed: true, mediaKind: a.kind, name: a.title, description: a.about, category: [a.category], chainId: 8453, streamInfo: { isLockContent: false, isPayPerView: false, isAddBounty: false }, idempotencyKey: a.request_id }));
    return success(only({ started: true, job_id: made.jobId && String(made.jobId), episodes: made.jobs?.map(job => ({ episode: job.guid, job_id: String(job.jobId) })), message: 'It is on its way. It becomes a post by itself in a few minutes.' }));
  });
}, { open: true, cap: 'post', chatgpt: false });
tool('riftn_look_up_link', 'See what a link holds before bringing it over', 'Read the title, text and length of a video or song on another site, or the episodes of a podcast feed. Brings nothing over.', {
  link: z.string().url().max(2000), kind: z.enum(['post', 'podcast']).default('post'),
}, SCOPE.read, async (a, ctx) => {
  if (a.kind === 'podcast') {
    const { show = {}, episodes = [] } = await api(ctx, '/podcast_import/preview', 'POST', { feedUrl: a.link });
    return success(only({ podcast: show.title, by: show.author, about: show.description?.slice(0, 600), episodes: episodes.slice(0, 100).map(e => only({ episode: e.guid, title: e.title, published: e.publishedAt, seconds: e.durationSec, already_here: e.alreadyImported || undefined })) }));
  }
  const found = await api(ctx, '/youtube_import/preview', 'POST', { url: a.link });
  return success(only({ title: found.title, about: found.description?.slice(0, 2000), seconds: found.durationSeconds, from: found.sourceLabel, can_import: found.media, live_now: found.isLive || undefined, unavailable: found.unavailable }));
}, { read: true, others: true, open: true, chatgpt: false });
tool('riftn_imports', 'See what I am bringing over', 'How far the person\'s imports from other sites are.', {}, SCOPE.read, async (_, ctx) => {
  const [posts, podcasts] = await Promise.all([api(ctx, '/youtube_import'), api(ctx, '/podcast_import')]);
  return success({ imports: [...(posts.imports || []), ...(podcasts.imports || [])].sort((x, y) => (y.queuedAt || 0) - (x.queuedAt || 0)).slice(0, 50).map(importView) });
}, { read: true, chatgpt: false });
tool('riftn_cancel_import', 'Stop an import', 'Stop bringing over a video or song that has not finished yet.', { job_id: recordId }, SCOPE.social, async (a, ctx) => {
  await api(ctx, `/youtube_import/${enc(a.job_id)}/cancel`, 'POST', {});
  return success({ cancelled: true, job_id: a.job_id });
}, { destructive: true, idempotent: true, chatgpt: false });

// ── For sale, jobs and invites ──────────────────────────────────────────────

inArea('shop');
tool('riftn_market', 'See usernames and posts for sale', 'Usernames people sell, or whole posts for a fixed price or in an auction. Buy with riftn_prepare_payment, kind username or post_sale.', {
  kind: z.enum(['usernames', 'posts']), search: text(60).optional(), sort: z.enum(['newest', 'price_low', 'price_high']).default('newest'), max_tokens: z.number().positive().optional(), page, limit,
}, null, async (a, ctx) => {
  const open = { ...ctx, token: '' };
  if (a.kind === 'usernames') {
    const found = unwrap(await api(open, `/username_market/listings?${query({ search: a.search, sort: a.sort === 'newest' ? '' : a.sort === 'price_low' ? 'price_asc' : 'price_desc', maxPriceDhb: a.max_tokens, page: a.page, limit: a.limit })}`));
    return success(only({ usernames: (found.listings || []).map(row => only({ sale_id: row.id, username: row.username, tokens: row.priceDhb, about: row.description, seller: row.seller?.displayName })), total: found.total, url: `${ORIGIN}/usernames` }));
  }
  const { sales = [] } = await api(open, `/fraction-sales?${query({ status: 'live', limit: a.limit })}`);
  return success({ posts: sales.filter(row => !a.max_tokens || amount(row.buyNowPrice ?? row.minNextBid) <= a.max_tokens).map(row => only({ sale_id: row.id, token_id: String(row.tokenId), title: row.post?.name, sold_by: row.mode === 'auction' ? 'auction' : 'fixed price', buy_now_tokens: amount(row.buyNowPrice) || undefined, next_bid_tokens: amount(row.minNextBid) || undefined, bids: row.bidCount, ends_at: row.endsAt, url: postUrl(row.tokenId) })) });
}, { read: true, others: true, chatgpt: false });

inArea('explore');
const jobView = job => only({ job_id: job.id, title: job.title, place: job.location, where: job.workplace, type: job.employment, pay: job.salary, about: job.description, open_until: job.expiresAt, needs_video: job.riftnInterview || undefined });
tool('riftn_jobs', 'Find a job', 'Companies that are hiring on Riftn, the open jobs of one company, and which jobs the person already applied for.', { company: text(120).optional().describe('The company slug.') }, SCOPE.read, async (a, ctx) => {
  const [found, applied] = await Promise.all([api(ctx, `/careers/companies${a.company ? `/${enc(a.company)}` : ''}`).then(unwrap), api(ctx, '/careers/applied').then(unwrap).catch(() => [])]);
  if (!a.company) return success({ companies: (found || []).map(row => ({ company: row.slug, name: row.name, website: row.domain, open_jobs: row.openRoles })), jobs_applied_for: applied?.length || 0, url: `${ORIGIN}/jobs` });
  return success({ company: found.slug, name: found.name, website: found.domain, jobs: (found.jobs || []).map(job => ({ ...jobView(job), ...(applied?.includes?.(job.id) ? { already_applied: true } : {}) })), url: `${ORIGIN}/careers/${enc(found.slug)}` });
}, { read: true, others: true });
tool('riftn_apply_job', 'Apply for a job', 'Send the person\'s application to a company. Show them the full text first; it can be sent once per job.', {
  job_id: recordId, name: text(80), message: z.string().trim().min(10).max(2000), link: z.string().url().max(300).optional().describe('An https link to their work or CV.'),
}, SCOPE.profile, async (a, ctx) => {
  await api(ctx, `/careers/jobs/${enc(a.job_id)}/apply`, 'POST', only({ name: a.name, message: a.message, link: a.link }));
  return success({ applied: true, job_id: a.job_id });
}, { destructive: true, open: true, cap: 'message' });

inArea('account');
tool('riftn_my_invites', 'See my invite link and rewards', 'The person\'s invite link, who joined with it, and the Tokens it earned.', {}, SCOPE.read, async (_, ctx) => {
  const { db } = await riftnDb(ctx), mine = `owner_address=eq.${ctx.wallet}`;
  const [codes, joined, earned] = await Promise.all([db(`affiliate_codes?select=code&${mine}&active=eq.true&order=created_at.asc&limit=1`), db(`affiliate_referrals?select=referred_address,created_at&${mine}&order=created_at.desc&limit=500`), api(ctx, '/app-tokens/affiliate-earnings').catch(() => null)]);
  return success(only({ link: codes?.[0] ? `${ORIGIN}/r/${codes[0].code}` : undefined, people_joined: joined?.length ?? 0, last_joined_at: joined?.[0]?.created_at, tokens_earned: earned ? amount(earned.total) : undefined, from_people_you_invited: earned ? amount(earned.l1) : undefined, from_people_they_invited: earned ? amount(earned.l2) : undefined,
    note: codes?.[0] ? undefined : 'Open the page below once to get a link.', url: `${ORIGIN}/affiliate` }));
}, { read: true });

// ── Deciding together, and playing ──────────────────────────────────────────

inArea('communities');
tool('riftn_ban_votes', 'See ban appeals the community decides', 'People who were banned can ask the community to let them back. Lists open or closed appeals with what they say, why they were banned, and how the vote stands.', {
  status: z.enum(['open', 'closed']).default('open'), page, limit,
}, SCOPE.read, async (a, ctx) => {
  const found = await api(ctx, `/decentralized-moderation/appeals?${query({ status: a.status, page: a.page, limit: a.limit })}`);
  return success({ appeals: (found.result || []).map(({ user, ...row }) => ({ ...row, user: person(user) })), url: `${ORIGIN}/moderation` });
}, { read: true, others: true });
tool('riftn_vote_ban', 'Vote on a ban appeal', 'Vote to unban someone or keep the ban, or take the vote back with choice=null. Counts by badge. The choice is the person\'s own; never suggest one.', {
  appeal_id: recordId, choice: z.enum(['unban', 'keep']).nullable(),
}, SCOPE.community, async (a, ctx) => success(unwrap(await api(ctx, `/decentralized-moderation/appeals/${enc(a.appeal_id)}/vote`, 'POST', { choice: a.choice }))), { destructive: true, open: true, idempotent: true });

inArea('explore');
const player = row => row && (row.username ? `@${row.username}` : row.displayName || 'someone');
const chessView = game => only({ game_id: game.id, state: game.status, white: player(game.white), black: player(game.black), challenged_by: game.status === 'pending' ? player(game.createdBy) : undefined, i_play: { w: 'white', b: 'black' }[game.you], my_turn: game.yourTurn, position_fen: game.fen, moves: game.moves?.join(' '), in_check: game.inCheck || undefined,
  can_move: game.legal?.map(m => m.from + m.to + (m.promotion ?? '')).join(' '), move_before: game.moveDeadline, draw_offered: game.drawOfferBy ? true : undefined, result: game.result, ended_by: game.endReason, url: `${ORIGIN}/arcade/correspondence-chess?game=${game.id}` });
tool('riftn_chess', 'See my chess games', 'The person\'s games on Riftn and open challenges, or one game with its position and the moves they can make.', { game_id: recordId.optional() }, SCOPE.read, async (a, ctx) => {
  if (a.game_id) return success(chessView((await api(ctx, `/games/chess/${enc(a.game_id)}`)).game));
  const found = await api(ctx, '/games/chess');
  return success({ my_turn: found.myTurn, games: (found.games || []).slice(0, 20).map(chessView), open_challenges: (found.open || []).slice(0, 10).map(chessView) });
}, { read: true, others: true });
const CHESS = ['new', 'accept', 'decline', 'move', 'offer_draw', 'accept_draw', 'decline_draw', 'resign'];
tool('riftn_play_chess', 'Play chess on Riftn', 'Start a game against the computer or challenge someone, answer a challenge, make the move the person chose, offer a draw or resign. Against another person, never pick moves for them.', {
  action: z.enum(CHESS), game_id: recordId.optional(), against: text(100).default('computer').describe('For a new game: a @username, `computer` or `anyone`.'), level: z.enum(['easy', 'normal', 'strong']).default('normal'), color: z.enum(['white', 'black', 'random']).default('random'),
  move: z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/).optional().describe('From and to square, like e2e4, plus the new piece for a promotion, like e7e8q.'),
}, SCOPE.social, async (a, ctx) => {
  if (a.action === 'new') return success(chessView((await (a.against === 'computer' ? api(ctx, '/games/chess/computer', 'POST', { level: a.level, color: a.color }) : api(ctx, '/games/chess', 'POST', only({ opponent: a.against === 'anyone' ? undefined : a.against.replace(/^@/, ''), color: a.color })))).game));
  if (!a.game_id) throw stop('Give the game_id.');
  if (a.action === 'move' && !a.move) throw stop('Say the move, like e2e4.');
  const at = `/games/chess/${enc(a.game_id)}/`, [path, body] = { accept: ['accept'], decline: ['decline'], resign: ['resign'], move: ['move', a.move && { from: a.move.slice(0, 2), to: a.move.slice(2, 4), promotion: a.move[4] }], offer_draw: ['draw', { action: 'offer' }], accept_draw: ['draw', { action: 'accept' }], decline_draw: ['draw', { action: 'decline' }] }[a.action];
  return success(chessView((await api(ctx, at + path, 'POST', body ?? {})).game));
}, { destructive: true, open: true });
