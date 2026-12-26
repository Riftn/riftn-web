import { z } from 'zod/v3';
import { IMAGE_COST_USD, VIDEO_COST_USD, MODEL3D_COST_USD, TOOL_COST_USD, quotePriceDhb, dhbToUsd } from '../supabase/functions/_shared/ai-pricing.ts';
import { CREATOR_FAL_VIDEO_MODELS } from '../supabase/functions/_shared/creator-fal-catalog.ts';
import { ORIGIN, SCOPE, SUPABASE, edge, inArea, media, readBytes, requestId, stop, success, text, tool, uuid } from './account-mcp-kit.js';

/** Creator Studio: prices, new pictures, videos, music and 3D, and the library. */

const AUDIO = ['ace-step', 'minimax-music', 'dia-tts'];
const KINDS = ['image', 'video', 'model3d', 'audio'];
const ENDPOINTS = { image: 'generate-image', video: 'generate-video', model3d: 'generate-3d', audio: 'fal-ai-tools' };
const freeImage = a => a.kind === 'image' && IMAGE_COST_USD[a.model_id] <= 0.02;
const priceKind = kind => kind === 'audio' ? 'tool' : kind;
const quote = async (ctx, a) => {
  // 1,000 Tokens are 1 dollar, so the server's in-app price is already in Tokens.
  const { priceDhb, priceUsd } = await edge(ctx, 'ai-quote', { kind: priceKind(a.kind), modelId: a.model_id, durationSeconds: a.duration_seconds, quality: a.quality });
  return { price_tokens: priceDhb, price_usd: priceUsd };
};
const output = data => {
  const shown = Object.fromEntries(['imageUrl', 'videoUrl', 'audioUrl', 'modelUrl', 'previewImageUrl', 'transcript', 'text', 'status', 'error', 'libraryId', 'paymentRestored', 'savePending'].filter(k => data?.[k] !== undefined).map(k => [k, data[k]]));
  if (shown.imageUrl?.startsWith('data:')) { delete shown.imageUrl; shown.savePending = true; }
  return { ...shown, creator_url: `${ORIGIN}/creator` };
};

async function generate(a, ctx) {
  if (a.payment !== 'free' && !((await quote(ctx, a)).price_tokens <= a.max_tokens)) throw stop('The current price exceeds the agreed maximum. Get a new quote and agreement before submitting a new request.');
  const endpoint = ENDPOINTS[a.kind], save = job => ctx.op('putJob', { id: a.request_id, job: { endpoint, ...job } });
  const body = { clientJobId: a.request_id, model: a.model_id, prompt: a.prompt,
    ...(a.kind === 'audio' ? { tool: a.model_id } : {}),
    ...(a.source_image ? { sourceImage: a.source_image } : {}),
    ...(a.aspect_ratio ? { aspectRatio: a.aspect_ratio } : {}),
    ...(a.resolution ? { resolution: a.resolution } : {}),
    ...(a.quality ? { textureQuality: a.quality } : {}),
    ...(a.duration_seconds ? { duration: a.kind === 'video' ? `${a.duration_seconds}s` : a.duration_seconds } : {}),
    ...(a.payment === 'free' ? { useFree: true } : { paySource: 'credits', txHash: 'credits' }),
  };
  await save({ status: 'submitting' });
  try {
    const data = await edge(ctx, endpoint, body);
    // Free images have no paid-job journal. Save them through the same private
    // library protocol as both apps, so creations from a chat survive.
    if (a.payment === 'free' && data.imageUrl) {
      try { await saveImage(a, data, ctx); } catch { data.savePending = true; }
    }
    const status = data.predictionId || data.requestId ? 'processing' : 'succeeded';
    // A picture inside the answer itself is too large to remember here.
    await save({ status, data: data.imageUrl?.startsWith('data:') ? { ...data, imageUrl: undefined, savePending: true } : data });
    return success({ job_id: a.request_id, ...output(data), status });
  } catch (error) {
    // A dropped answer can follow a render that did start. Never start a second
    // paid job to find out what happened to the first one.
    await save({ status: 'unknown', error: error.message });
    throw error;
  }
}
async function saveImage(a, data, ctx) {
  const prepared = await edge(ctx, 'creator-library', { action: 'prepare', id: a.request_id,
    metadata: { kind: 'image', prompt: a.prompt, model: a.model_id, modelName: a.model_id, createdAt: Date.now() } });
  if (!prepared.saved) {
    let bytes, type;
    if (data.imageUrl.startsWith('data:')) {
      const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(data.imageUrl);
      if (!match || match[2].length > 20 * 1048576) throw new Error('Invalid generated image');
      type = match[1]; bytes = Uint8Array.from(atob(match[2]), c => c.charCodeAt(0));
    } else {
      // This address is returned by our generation service, never a tool input.
      const url = new URL(data.imageUrl);
      if (url.protocol !== 'https:') throw new Error('Invalid generated image');
      const response = await ctx.fetch(url.href, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
      type = response.headers.get('Content-Type') || '';
      if (!response.ok || !type.startsWith('image/')) throw new Error('Could not save generated image');
      bytes = await readBytes(response, 15 * 1048576, type);
    }
    if (prepared.path !== `${ctx.wallet}/${a.request_id}/original` || typeof prepared.token !== 'string') throw new Error('Invalid library upload');
    const upload = await ctx.fetch(`${SUPABASE}/storage/v1/object/upload/sign/creator-assets/${prepared.path}?token=${encodeURIComponent(prepared.token)}`, {
      method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'true' }, body: bytes, redirect: 'manual', signal: AbortSignal.timeout(60000),
    });
    if (!upload.ok) throw new Error('Library upload failed');
    await edge(ctx, 'creator-library', { action: 'complete', id: a.request_id });
  }
  const library = await edge(ctx, 'creator-library', { action: 'list', offset: 0 });
  const asset = library.jobs?.find(job => job.id === a.request_id);
  if (!asset?.url) throw new Error('Saved image is not available yet');
  data.imageUrl = asset.url; data.libraryId = a.request_id;
}

inArea('media');
tool('dehub_creator_models', 'Explore Creator Studio models', 'List image, video, audio and 3D models with their current prices, from the same catalogue as the app. Quote the chosen options before generating.', { kind: z.enum(KINDS) }, null, async a => {
  const costs = a.kind === 'image' ? IMAGE_COST_USD : a.kind === 'video' ? VIDEO_COST_USD : a.kind === 'model3d' ? MODEL3D_COST_USD : Object.fromEntries(AUDIO.map(key => [key, TOOL_COST_USD[key]]));
  return success({ kind: a.kind, models: Object.keys(costs).map(model_id => {
    const v = CREATOR_FAL_VIDEO_MODELS[model_id];
    const price = quotePriceDhb(priceKind(a.kind), model_id, v ? { durationSeconds: v.defaultDuration } : {});
    return { model_id, price_tokens: price, price_usd: price === null ? null : dhbToUsd(price),
      ...(v ? { name: v.name, supports: v.supports, default_duration: v.defaultDuration, min_duration: v.minDuration, max_duration: v.maxDuration, allowed_durations: v.allowedDurations, aspect_ratios: v.aspectRatios, resolutions: v.resolutions } : {}),
      free_starter_eligible: freeImage({ kind: a.kind, model_id }) };
  }), creator_url: `${ORIGIN}/creator` });
}, { read: true });
tool('dehub_quote_generation', 'Price a new picture, video, song or 3D model', 'Get the current price before making something in Creator Studio. Makes and charges nothing.', {
  kind: z.enum(KINDS), model_id: text(150), duration_seconds: z.number().min(1).max(600).optional(), quality: z.enum(['none', 'standard', 'HD']).optional(),
}, null, async (a, ctx) => success(await quote(ctx, a)), { read: true });
tool('dehub_generate_content', 'Make something in Creator Studio', 'Make an image, video, 3D model or song in the connected person\'s Creator Studio. Quote first and get their agreement to the price. It is paid from their Creator Studio balance (`credits`), or free for an eligible starter image. Top the balance up with dehub_prepare_payment, kind studio_balance. Queued jobs return at once. Never publish the result unless asked. Reuse request_id on retries.', {
  request_id: requestId, kind: z.enum(KINDS), model_id: text(150), prompt: text(10000), payment: z.enum(['credits', 'free']),
  max_tokens: z.number().finite().min(0).describe('The highest price in Tokens the person agreed to after seeing the quote. Use 0 for a free image.'),
  source_image: media.optional(), aspect_ratio: z.enum(['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']).optional(),
  duration_seconds: z.number().int().min(1).max(600).optional(), resolution: text(30).optional(),
  quality: z.enum(['none', 'standard', 'HD']).optional().describe('3D texture quality. Must match the quote.'),
}, SCOPE.generate, async (a, ctx) => {
  if (a.payment === 'free' && !freeImage(a)) throw stop('Only eligible starter image models are free.');
  if (a.kind === 'audio' && !AUDIO.includes(a.model_id)) throw stop('Choose an audio model from dehub_creator_models.');
  if (quotePriceDhb(priceKind(a.kind), a.model_id, { durationSeconds: a.duration_seconds }) === null) throw stop('Unknown model. Read dehub_creator_models first.');
  return ctx.once('generation', a.request_id, a, () => generate(a, ctx));
}, { destructive: true, aliases: { max_price_dhb: 'max_tokens' } });
tool('dehub_generation_status', 'Check one of my Creator Studio jobs', 'Read a job started through this connection. If it is still running, return that and don\'t keep asking. Never starts or charges another job.', { job_id: uuid }, SCOPE.read, async (a, ctx) => {
  const job = await ctx.op('job', { id: a.job_id });
  if (!job) throw stop('No job with this ID belongs to this account connection.');
  if (job.status !== 'processing') return success({ job_id: a.job_id, ...output(job.data), status: job.status, ...(job.error ? { error: job.error } : {}) });
  const { requestId: request, appId, statusUrl, responseUrl, predictionId, provider, falAppId } = job.data;
  const data = await edge(ctx, job.endpoint, job.endpoint === ENDPOINTS.audio ? { requestId: request, appId, statusUrl, responseUrl } : { predictionId, provider, falAppId });
  if (['succeeded', 'failed', 'canceled', 'cancelled'].includes(data.status)) await ctx.op('putJob', { id: a.job_id, job: { ...job, status: data.status, data } });
  return success({ job_id: a.job_id, status: 'processing', ...output(data) });
}, { read: true });
tool('dehub_creator_library', 'Read my Creator library', 'Read the connected person\'s saved images, videos, audio and 3D models. Media links run out; read the library again when needed.', {
  offset: z.number().int().min(0).max(10000).default(0), favorites: z.boolean().optional(), hidden: z.boolean().optional(),
}, SCOPE.read, async (a, ctx) => success(await edge(ctx, 'creator-library', { action: 'list', offset: a.offset, favorites: a.favorites, hidden: a.hidden })), { read: true });
