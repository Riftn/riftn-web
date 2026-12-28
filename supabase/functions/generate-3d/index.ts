/**
 * 3D mesh generation.
 * ===================
 * Same contract as generate-video: POST a job to get a ticket, POST the ticket
 * to poll it. The client's poller is shared between the two, so the response
 * shape here deliberately mirrors that one — `predictionId` / `provider` /
 * `falAppId` going out, `status` plus an asset url coming back.
 *
 * Every model runs on fal.ai's queue API. The field names differ per family and
 * are NOT interchangeable (image_url vs input_image_url vs input_image_urls), so
 * each one gets an explicit builder rather than a shared spread.
 */
// corsHeaders is the shared list — the only one that names x-wallet-address and
// x-dehub-token, which chargeForJob requires and the browser will not send
// unless the preflight says they are allowed. A local copy silently drops them.
import { corsHeaders, rateLimitByIp } from '../_shared/auth.ts';
import { recordGeneration, settleGeneration } from '../_shared/generation-jobs.ts';
import { authorizeGenerationPoll } from '../_shared/generation-poll-auth.ts';
import { chargeForJob } from '../_shared/ai-payment-guard.ts';
import { falQueueUrls, readFalQueue } from '../_shared/fal-queue.ts';
import { buildModel3dInput, type Model3dInputRequest } from '../_shared/model3d-input.ts';
import { currentModelId } from '../_shared/retired-models.ts';

type Mode = 'text-to-3d' | 'image-to-3d';

interface Model3dConfig {
  name: string;
  supports: readonly Mode[];
  /** fal.ai app id for the text path, when the model has one. */
  falTextModel?: string;
  /** fal.ai app id for the image path, when the model has one. */
  falImageModel?: string;
}

const MODEL3D_MODELS: Record<string, Model3dConfig> = {
  'tripo-3.1': {
    name: 'Tripo 3.1',
    supports: ['text-to-3d', 'image-to-3d'],
    falTextModel: 'tripo3d/h3.1/text-to-3d',
    falImageModel: 'tripo3d/h3.1/image-to-3d',
  },
  'hunyuan3d-v2': {
    name: 'Hunyuan3D 2.0',
    supports: ['image-to-3d'],
    falImageModel: 'fal-ai/hunyuan3d/v2',
  },
  trellis: {
    name: 'TRELLIS',
    supports: ['image-to-3d'],
    falImageModel: 'fal-ai/trellis',
  },
  'rodin-hyper3d': {
    name: 'Rodin (Hyper3D)',
    // One endpoint serves both paths; it reads `prompt`, `input_image_urls` or both.
    supports: ['text-to-3d', 'image-to-3d'],
    falTextModel: 'fal-ai/hyper3d/rodin',
    falImageModel: 'fal-ai/hyper3d/rodin',
  },
};

interface Generate3dRequest extends Model3dInputRequest {
  model: string;
  /** Public https URL of the reference image. Data URLs are staged client-side. */
  sourceImage?: string;
}

interface Generate3dResponse {
  modelUrl?: string;
  /** Provider-rendered preview still, when one comes back. Free thumbnail. */
  previewImageUrl?: string;
  predictionId?: string;
  provider?: string;
  falAppId?: string;
  /** fal's own queue URLs from the submit response, stored on the ticket for polling. */
  statusUrl?: string;
  responseUrl?: string;
  status: 'starting' | 'processing' | 'succeeded' | 'failed';
  error?: string;
  /** Why it was refused: the site's own word for it, and fal's, kept with the job. */
  reason?: string;
  providerError?: { type: string; message: string };
}

// ─── fal.ai queue helpers (same shape as generate-video) ───

async function falSubmit(
  falKey: string,
  appId: string,
  input: Record<string, unknown>,
): Promise<{ request_id: string; status_url?: string; response_url?: string }> {
  const res = await fetch(`https://queue.fal.run/${appId}`, {
    method: 'POST',
    headers: { Authorization: `Key ${falKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`fal.ai submit error (${res.status}): ${text}`);
  }
  return res.json();
}

/**
 * Pull the mesh URL out of a fal.ai result.
 *
 * The families disagree on the key: Tripo, TRELLIS and Rodin use `model_mesh`,
 * Hunyuan3D returns `model_glb` (and `model_glb_pbr` when textured) alongside
 * `model_mesh`. Prefer the textured PBR variant when the provider produced one,
 * since that is what the creator paid the texture surcharge for.
 */
function extractMeshUrl(result: Record<string, unknown>): string | undefined {
  const asFile = (v: unknown): string | undefined => {
    if (!v) return undefined;
    if (typeof v === 'string') return v;
    if (typeof v === 'object' && v !== null) {
      const url = (v as { url?: unknown }).url;
      if (typeof url === 'string') return url;
    }
    return undefined;
  };

  return (
    asFile(result.model_glb_pbr) ??
    asFile(result.model_mesh) ??
    asFile(result.model_glb) ??
    asFile(result.model) ??
    undefined
  );
}

/** Provider-rendered turntable still, where offered. Used as the library thumbnail. */
function extractPreviewUrl(result: Record<string, unknown>): string | undefined {
  const rendered = result.rendered_image;
  if (rendered && typeof rendered === 'object') {
    const url = (rendered as { url?: unknown }).url;
    if (typeof url === 'string') return url;
  }
  return undefined;
}

// ─── Handler ───

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();

    // ─── Status check ───
    //
    // Polls get their own, far larger bucket. They share an endpoint with
    // submissions but not a cost: a single paid mesh takes 1-5 minutes and
    // polls every 5-15s, so charging polls to the 10/hour generation budget
    // would exhaust it inside a minute and abandon a render already paid for.
    if (body.predictionId) {
      const pollLimited = await rateLimitByIp(req, 'generate-3d-status', {
        limit: 600,
        windowMs: 60 * 60 * 1000,
      });
      if (pollLimited) return pollLimited;
      const authorized = await authorizeGenerationPoll(req, 'generate-3d', body.predictionId);
      if (!authorized.ok) return authorized.response;
      const ticket = authorized.ticket;
      if (['succeeded', 'failed', 'canceled', 'cancelled'].includes(ticket.result?.status)) {
        return await settleGeneration('generate-3d', body.predictionId, new Response(JSON.stringify(ticket.result), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }));
      }
      return await settleGeneration('generate-3d', body.predictionId, await handleStatusCheck(body.predictionId, ticket.provider_app, ticket.result));
    }

    // ─── New generation ───
    const request = body as Generate3dRequest;
    const { prompt, sourceImage } = request;
    // Apps from before December still ask for Tripo 2.5, which its maker switched
    // off. 3.1 costs the same, so they get it.
    const model = currentModelId(request.model);

    if (!model || !MODEL3D_MODELS[model]) {
      throw new Error(`Invalid model. Available: ${Object.keys(MODEL3D_MODELS).join(', ')}`);
    }

    const config = MODEL3D_MODELS[model];
    const mode: Mode = sourceImage ? 'image-to-3d' : 'text-to-3d';

    if (!config.supports.includes(mode)) {
      const needed = mode === 'image-to-3d' ? 'cannot use a reference image' : 'needs a reference image';
      return new Response(
        JSON.stringify({ error: `${config.name} ${needed}.`, status: 'failed' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    if (mode === 'text-to-3d' && !prompt?.trim()) {
      throw new Error('Describe what to model, or attach an image.');
    }

    const FAL_KEY = Deno.env.get('FAL_KEY');
    if (!FAL_KEY) throw new Error('FAL_KEY is not configured');

    const appId = mode === 'image-to-3d' ? config.falImageModel : config.falTextModel;
    if (!appId) throw new Error(`${config.name} has no endpoint for ${mode}`);

    // Texturing is billed by the provider as a multiplier, so the quote has to
    // see the quality the caller actually asked for.
    const charged = await chargeForJob(req, {
      kind: 'model3d',
      modelId: model,
      body,
      actionType: 'generate-3d',
      rateLimit: { limit: 20, windowMs: 60 * 60 * 1000 },
      quality: request.textureQuality ?? 'standard',
    });
    if (!charged.ok) return charged.response;

    const input = buildModel3dInput(model, appId, request, sourceImage);
    console.log(`[3d] Submitting to ${appId}`, JSON.stringify(input).substring(0, 400));

    let submitted;
    try {
      submitted = await falSubmit(FAL_KEY, appId, input);
    } catch (providerError) {
      await charged.refund();
      throw providerError;
    }
    console.log(`[3d] Queued: ${submitted.request_id}`);

    const response: Generate3dResponse = {
      status: 'starting',
      predictionId: submitted.request_id,
      provider: 'fal',
      falAppId: appId,
      statusUrl: submitted.status_url,
      responseUrl: submitted.response_url,
    };

    return await recordGeneration(charged, new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    }));
  } catch (error) {
    console.error('Error in generate-3d:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message, status: 'failed' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function handleStatusCheck(
  requestId: string,
  falAppId?: string,
  stored?: { statusUrl?: unknown; responseUrl?: unknown } | null,
) {
  const FAL_KEY = Deno.env.get('FAL_KEY');
  if (!FAL_KEY) throw new Error('FAL_KEY is not configured');

  // No default app id: unlike video there is no single dominant endpoint, and
  // guessing one would poll a different queue and never resolve.
  if (!falAppId) throw new Error('falAppId is required to check a 3D render');

  const urls = falQueueUrls(falAppId, requestId, stored);
  const reading = await readFalQueue(FAL_KEY, urls);

  const response: Generate3dResponse = {
    status: reading.status,
    predictionId: requestId,
    provider: 'fal',
    falAppId,
    ...(reading.status === 'succeeded' && { modelUrl: extractMeshUrl(reading.result), previewImageUrl: extractPreviewUrl(reading.result) }),
    ...(reading.status === 'failed' && { error: reading.error, reason: reading.reason, providerError: reading.providerError }),
  };

  return new Response(JSON.stringify(response), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
