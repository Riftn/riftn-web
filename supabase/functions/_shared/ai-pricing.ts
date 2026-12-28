/**
 * AI generation pricing — the authoritative copy.
 * ==============================================
 * What a job costs is decided here, on the server, and the client is told the
 * answer rather than working it out for itself.
 *
 * That split matters. The client constants under src/constants/*.constants.ts
 * still carry a baseCostUsd for each model, but those numbers are display
 * metadata now: nothing charges from them. A Deno-style `.ts` import cannot be
 * pulled into src without tripping `allowImportingTsExtensions` in the build,
 * and CI here runs tsc only — it never runs vitest — so a "keep these two
 * tables in sync" test would sit there unexecuted while the tables drifted.
 * Quoting from one side removes the question.
 *
 * Prices are in DHB. Retail is provider cost / (1 - MARGIN), converted at the
 * gateway peg, which makes 1,000 DHB = $1 of generation.
 */

import { CREATOR_FAL_IMAGE_MODELS, ALL_CREATOR_FAL_VIDEO_MODELS } from './creator-fal-catalog.ts';

/** Sale price of one DHB, matching the fiat gateway peg. */
export const DHB_USD_PEG = 0.001;

/** Share of every sale kept as margin. The same on every model, no exceptions. */
export const MARGIN = 0.25;

/**
 * The margin expressed as a markup over provider cost: price = cost / 0.75.
 *
 * It only holds while each cost entry below is the CEILING of what the routed
 * provider can bill for that model across the options the composer exposes. A
 * cheaper pick widens the margin; nothing may take the price below it. Costs
 * were read off the providers' own price pages on 24 Dec 2026.
 */
export const MARKUP = 1 / (1 - MARGIN) - 1;

export type JobKind = 'image' | 'video' | 'model3d' | 'tool' | 'dub';
export type TextureQuality = 'none' | 'standard' | 'HD';

/** Provider cost per image, in USD, at the size the generation function requests. */
export const IMAGE_COST_USD: Record<string, number> = {
  ...Object.fromEntries(Object.values(CREATOR_FAL_IMAGE_MODELS).map(m => [m.id, m.baseCostUsd])),
  'z-image-turbo': 0.006,
  'gemini-3.1-flash-image': 0.067,
  'gemini-2.5-flash': 0.067, // served by gemini-3.1-flash-image
  'qwen-image': 0.03, // an edit; text to image is $0.02
  'grok-imagine': 0.022,
  'flux-2-pro': 0.045, // output plus one reference; text to image is $0.03
  'recraft-v4.1': 0.035,
  'seedream-v4.5': 0.04,
  'flux-2-flex': 0.05,
  'grok-2-image': 0.07,
  'ideogram-v3': 0.06,
  'gemini-3-pro-image': 0.134,
  'nano-banana-2': 0.12, // 2K
  'flux-kontext-max': 0.08,
  'recraft-v4.1-vector': 0.08,
  'nano-banana-pro': 0.15, // 1K/2K
};

/**
 * Provider cost per video. `perSecond` bills by duration where the provider
 * does; the rest charge a flat rate whatever the length. `lengths` are the only
 * clips a provider renders: a request in between is snapped down by
 * generate-video, so it is billed at the length it gets. `minSeconds` is the
 * shortest clip where any length goes.
 *
 * Each rate is the most expensive tier the composer can reach: 1080p where it
 * is offered, sound on where the model has it.
 */
export const VIDEO_COST_USD: Record<string, { base: number; perSecond?: number; minSeconds?: number; lengths?: number[] }> = {
  ...Object.fromEntries(Object.values(ALL_CREATOR_FAL_VIDEO_MODELS).map(m => [m.id, { base: m.baseCostUsd, perSecond: m.perSecondCostUsd, minSeconds: m.minDuration }])),
  'ltx-video': { base: 0.085 },
  'ltx-13b': { base: 0.1, perSecond: 0.02 },
  'pixverse-v5': { base: 0.4 }, // 5s at 1080p or 8s at 720p, whichever is picked
  'minimax-video': { base: 0.5 },
  'kling-2.5-turbo': { base: 0.35, perSecond: 0.07, lengths: [5, 10] },
  'veo-3.1-fast': { base: 0.6, perSecond: 0.15, lengths: [4, 6, 8] },
  'hailuo-2.3-fast': { base: 0.33 },
  'hailuo-2.3': { base: 0.49 },
  'kling-3.0-standard': { base: 0.63, perSecond: 0.126, minSeconds: 3 },
  'runway-gen4': { base: 0.5, perSecond: 0.05, lengths: [5, 10] },
  'wan-2.5': { base: 0.75, perSecond: 0.15, lengths: [5, 10, 15] },
  'wan-2.6': { base: 0.75, perSecond: 0.15, lengths: [5, 10, 15] },
  'seedance-1.5-pro': { base: 0.6, perSecond: 0.12, minSeconds: 2 },
  'kling-3.0': { base: 0.84, perSecond: 0.168, minSeconds: 3 },
  'seedance-2.0-fast': { base: 1.2095, perSecond: 0.2419, minSeconds: 4 },
  'seedance-2.0': { base: 1.517, perSecond: 0.3034, minSeconds: 4 },
  'kling-2.6-pro': { base: 0.7, perSecond: 0.14, lengths: [5, 10] },
  'veo-3.1': { base: 1.6, perSecond: 0.4, lengths: [4, 6, 8] },
  'seedance-2.5': { base: 2.365, perSecond: 0.473, minSeconds: 4 },
};

/**
 * Provider cost per mesh. Texturing is billed separately by every provider, so
 * quality carries a multiplier rather than a flat surcharge.
 */
export const MODEL3D_COST_USD: Record<
  string,
  { base: number; textured?: number; hd?: number }
> = {
  'hunyuan3d-v2': { base: 0.16, textured: 3 },
  'trellis': { base: 0.02 },
  'tripo-3.1': { base: 0.25, textured: 1.4, hd: 1.8 }, // $0.20 / $0.30 / $0.40 plus $0.05 for quads
  'tripo-2.5': { base: 0.25, textured: 1.4, hd: 1.8 }, // switched off by Tripo; older apps still ask for its price and get 3.1
  'rodin-hyper3d': { base: 0.4 },
};

/** Provider cost per single-shot tool run (audio, upscale, matting, STT). */
export const TOOL_COST_USD: Record<string, number> = {
  'birefnet': 0.02,
  'whisper': 0.03,
  'dia-tts': 0.04, // the id apps send for speech; runs on Gemini TTS now, about $0.03 a minute from January 2027
  'aura-sr': 0.04,
  'ace-step': 0.05,
  'creative-upscaler': 0.08,
  'minimax-music': 0.03,
  // Cloning a host's voice for stage dubbing. Unlike everything else in this
  // table the provider does not bill per call — ElevenLabs instant cloning is
  // included in the plan. What it consumes is a VOICE SLOT, and the plan has a
  // fixed number of them held for as long as the voice exists. So the basis
  // here is one slot's share of the subscription, not an API line item, and it
  // is charged once per wallet: the clone is cached in custom_voices and every
  // later stage reuses it, so charging again would be charging for nothing.
  'voice-clone': 1.0,
  // ── ElevenLabs studio audio ────────────────────────────────────────────────
  // Metered by length rather than by call, so each of these is the cost of ONE
  // unit and the caller passes `quantity`. The numbers are the conservative
  // per-tier conversions from audio-models.constants.ts, which is where they
  // were already being used to price the client paywall.
  //
  // Only music is charged today. It is the one whose billable quantity the
  // function derives itself — the length is a number in the body and it is
  // clamped before it is priced. The other two are metered by the duration of
  // an UPLOAD, which cannot be measured server-side yet: a caller-declared
  // length is not chargeable, and file size cannot stand in for it because a
  // low-bitrate recording is long and small at once. They are authenticated
  // and rate-limited in the meantime, and pricing them is deleting one line
  // once that measurement exists.
  'elevenlabs-music': 0.04, // per 10s of track
  'elevenlabs-voice-changer': 0.06, // per minute of source
  'elevenlabs-dub': 0.3, // per minute of source
};


/**
 * Live stage dubbing, billed per second of wall-clock listening.
 *
 * The unit is time, not characters, because that is what the listener buys —
 * a minute of hearing the room in their language. Provider cost is ElevenLabs
 * Flash v2.5 over the speech actually spoken in that minute, measured at 840
 * characters a minute on the 19 Aug Town Hall plus ~10% expansion into most
 * target languages.
 *
 * One entry, not two. An earlier draft split cloned and neutral voices at a
 * tenth of the price, which only holds if the neutral tier runs on a different
 * provider — and it does not. Synthesising a stock ElevenLabs voice costs what
 * synthesising a cloned one costs, so charging less for it would be charging
 * below cost. Which voice a stage actually uses is reported to the client for
 * display, and changes nothing about the bill.
 *
 * At 60 seconds this is 124 DHB.
 */
export const DUB_COST_USD: Record<string, { perSecond: number }> = {
  'dub-live': { perSecond: 0.0925 / 60 },
};

export interface QuoteOptions {
  /** Video length in seconds, for the models that bill per second. */
  durationSeconds?: number;
  /** Texture quality, for 3D. */
  quality?: TextureQuality;
  /** Images per run — the studio composer batches up to 4. */
  quantity?: number;
}

/** The clip length the provider renders, and bills, for a requested one. */
function billedSeconds(entry: { minSeconds?: number; lengths?: number[] }, seconds: number): number {
  if (!entry.lengths) return Math.max(seconds, entry.minSeconds ?? 0);
  return Math.max(entry.lengths[0], ...entry.lengths.filter((length) => length <= seconds));
}

/** Provider cost in USD for one job, before markup. */
export function providerCostUsd(kind: JobKind, modelId: string, opts: QuoteOptions = {}): number | null {
  switch (kind) {
    case 'image': {
      const cost = IMAGE_COST_USD[modelId];
      return cost === undefined ? null : cost;
    }
    case 'dub': {
      const entry = DUB_COST_USD[modelId];
      if (!entry) return null;
      // Always time-based: the caller buys a block of seconds, never a job.
      const seconds = opts.durationSeconds ?? 0;
      return seconds > 0 ? entry.perSecond * seconds : null;
    }
    case 'tool': {
      const cost = TOOL_COST_USD[modelId];
      return cost === undefined ? null : cost;
    }
    case 'video': {
      const entry = VIDEO_COST_USD[modelId];
      if (!entry) return null;
      if (entry.perSecond && opts.durationSeconds) {
        return entry.perSecond * billedSeconds(entry, opts.durationSeconds);
      }
      return entry.base;
    }
    case 'model3d': {
      const entry = MODEL3D_COST_USD[modelId];
      if (!entry) return null;
      const quality = opts.quality ?? 'standard';
      const multiplier =
        quality === 'none' ? 1 : quality === 'HD' ? (entry.hd ?? entry.textured ?? 1) : (entry.textured ?? 1);
      return entry.base * multiplier;
    }
    default:
      return null;
  }
}

/** Whole DHB, rounded up, without floating point noise adding one. */
function wholeDhb(usd: number): number {
  return Math.ceil(Number((usd / DHB_USD_PEG).toFixed(6)));
}

/**
 * What to charge for one job, in DHB.
 *
 * Returns null for an unknown model rather than 0, so an unrecognised id fails
 * the generation instead of quietly making it free.
 */
export function quotePriceDhb(kind: JobKind, modelId: string, opts: QuoteOptions = {}): number | null {
  const cost = providerCostUsd(kind, modelId, opts);
  if (cost === null || !Number.isFinite(cost) || cost <= 0) return null;

  const quantity = Math.max(1, Math.floor(opts.quantity ?? 1));
  // Images in a batch are separate jobs, each drawn at its own rounded price,
  // so the batch quote is exactly the sum of its parts. Other quantities
  // (seconds of music, minutes of audio) are one job and round once.
  if (kind === "image") return wholeDhb(cost * (1 + MARKUP)) * quantity;
  return wholeDhb(cost * (1 + MARKUP) * quantity);
}

/** Convenience for surfaces that want to show the dollar value of a balance. */
export function dhbToUsd(dhb: number): number {
  return dhb * DHB_USD_PEG;
}
