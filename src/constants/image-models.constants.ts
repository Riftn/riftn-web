import { translateCopy as _translateCopy } from '@/i18n/copy';
/**
 * Image Generation Models Configuration
 */

import { CREATOR_FAL_IMAGE_MODELS } from '../../supabase/functions/_shared/creator-fal-catalog';
import { VENICE_IMAGE_MODELS, isVeniceImage } from '../../supabase/functions/_shared/venice-catalog';

export interface ImageModel {
  id: string;
  name: string;
  description: string;
  emoji: string;
  tier: 'premium' | 'standard' | 'fast';
  /** Base cost in USD (before markup) */
  baseCostUsd: number;
  /**
   * Whether the model can take an attached image as an edit reference.
   *
   * Defaults to true. The ones set false have no edit endpoint at all, so
   * generate-image rejects the request — which, without this, only happened
   * after the DHB had already been spent.
   */
  supportsEdit?: boolean;
  requiresImage?: boolean;
  outpaint?: boolean;
}

/** Whether a reference image can be handed to this model. */
export const imageModelSupportsEdit = (model: ImageModel): boolean =>
  model.supportsEdit !== false;

/**
 * Markup for image generation: a 25% margin, price = cost / 0.75. Display only,
 * the server quotes the real charge from supabase/functions/_shared/ai-pricing.ts,
 * so keep the two in step by hand.
 */
export const IMAGE_GENERATION_MARKUP = 1 / 3;

/**
 * Calculate the final cost in USD with markup
 */
export const getImageCostUsd = (model: ImageModel): number => {
  if (isVeniceImage(model.id)) return model.baseCostUsd;
  return model.baseCostUsd * (1 + IMAGE_GENERATION_MARKUP);
};

export const IMAGE_MODELS: Record<string, ImageModel> = {
  ...Object.fromEntries(Object.entries(VENICE_IMAGE_MODELS).map(([id, model]) => [id, {
    id, name: model.name, description: 'Venice provider cost · zero Riftn markup',
    emoji: '◈', tier: 'fast' as const, baseCostUsd: model.baseCostUsd, supportsEdit: false,
  }])),
  ...CREATOR_FAL_IMAGE_MODELS,
  'iclight-v2': { ...CREATOR_FAL_IMAGE_MODELS['iclight-v2'],
    get description() { return _translateCopy('creator.relightDescription', { defaultValue: 'Relight one photo from your lighting and background description.' }); } },
  'bria-expand': { ...CREATOR_FAL_IMAGE_MODELS['bria-expand'],
    get description() { return _translateCopy('creator.expandDescription', { defaultValue: 'Generate new image borders. Optional English prompt; one source image.' }); } },
  'gemini-2.5-flash': {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    get description() { return _translateCopy("copy.f4af9ded2e84", { defaultValue: "Fast, balanced quality" }); },
    emoji: '⚡',
    tier: 'fast',
    baseCostUsd: 0.067,
  },
  'gemini-3.1-flash-image': {
    id: 'gemini-3.1-flash-image',
    name: 'Nano Banana 2',
    get description() { return _translateCopy("copy.7a403d743104", { defaultValue: "Fast brand image generation" }); },
    emoji: '🍌',
    tier: 'fast',
    baseCostUsd: 0.067,
  },
  'gemini-3-pro-image': {
    id: 'gemini-3-pro-image',
    name: 'Gemini 3 Pro',
    get description() { return _translateCopy("copy.cdb1f3a5c747", { defaultValue: "Latest, highest quality" }); },
    emoji: '✨',
    tier: 'premium',
    baseCostUsd: 0.134,
  },
  'grok-2-image': {
    id: 'grok-2-image',
    name: 'Grok Aurora',
    get description() { return _translateCopy("copy.e7f08f1acc2a", { defaultValue: "xAI image generation" }); },
    emoji: '🔮',
    tier: 'premium',
    baseCostUsd: 0.07,
  },

  // ─────────────────────────────────────────────────────────────────────────
  // Expanded catalogue, all on fal.ai.
  //
  // Prices were read off each model's own fal.ai page. Where fal bills per
  // megapixel the figure below covers a single ~1 MP image, which is what the
  // studio requests — keep the size defaults in generate-image in step with it,
  // because a 4 MP output costs fal four times what this collects.
  // ─────────────────────────────────────────────────────────────────────────
  'nano-banana-pro': {
    id: 'nano-banana-pro',
    name: 'Nano Banana Pro',
    get description() { return _translateCopy("copy.674c9031cb7a", { defaultValue: "Best-in-class text and diagrams" }); },
    emoji: '🍌',
    tier: 'premium',
    baseCostUsd: 0.15,
  },
  'nano-banana-2': {
    id: 'nano-banana-2',
    name: 'Nano Banana 2',
    get description() { return _translateCopy("copy.6e8213cac3d3", { defaultValue: "Fast, photoreal, very versatile" }); },
    emoji: '🍌',
    tier: 'standard',
    baseCostUsd: 0.12,
  },
  'seedream-v4.5': {
    id: 'seedream-v4.5',
    name: 'Seedream 4.5',
    get description() { return _translateCopy("copy.85cad149b522", { defaultValue: "Precise control and transformations" }); },
    emoji: '🌊',
    tier: 'standard',
    baseCostUsd: 0.04,
  },
  'flux-2-pro': {
    id: 'flux-2-pro',
    name: 'FLUX.2 Pro',
    get description() { return _translateCopy("copy.a52e8253b78b", { defaultValue: "Exceptional prompt adherence" }); },
    emoji: '⚡',
    tier: 'standard',
    baseCostUsd: 0.045,
  },
  'flux-kontext-max': {
    id: 'flux-kontext-max',
    name: 'FLUX Kontext Max',
    get description() { return _translateCopy("copy.b3de46c00525", { defaultValue: "Context-aware editing and style transfer" }); },
    emoji: '🎛️',
    tier: 'premium',
    baseCostUsd: 0.08,
  },
  'flux-2-flex': {
    id: 'flux-2-flex',
    name: 'FLUX.2 Flex',
    get description() { return _translateCopy("copy.8f7918a80c26", { defaultValue: "Tunable steps and guidance for fine control" }); },
    emoji: '🎚️',
    tier: 'standard',
    // $0.05 per megapixel, rounded up — the studio requests a single one.
    baseCostUsd: 0.05,
    supportsEdit: false,
  },
  'z-image-turbo': {
    id: 'z-image-turbo',
    name: 'Z-Image Turbo',
    get description() { return _translateCopy("copy.7f05ce754d0e", { defaultValue: "Near-instant drafts at the lowest price here" }); },
    emoji: '🪄',
    tier: 'fast',
    // $0.005 per megapixel; rounded up to stay clear of the rounding boundary.
    baseCostUsd: 0.006,
    supportsEdit: false,
  },
  'recraft-v4.1': {
    id: 'recraft-v4.1',
    name: 'Recraft V4.1',
    get description() { return _translateCopy("copy.b9bc1ba02125", { defaultValue: "Brand-grade illustration and layout" }); },
    emoji: '🎨',
    tier: 'standard',
    baseCostUsd: 0.035,
    supportsEdit: false,
  },
  'recraft-v4.1-vector': {
    id: 'recraft-v4.1-vector',
    name: 'Recraft Vector',
    get description() { return _translateCopy("copy.0f2a22d8a443", { defaultValue: "True SVG logos and icons" }); },
    emoji: '📐',
    tier: 'standard',
    baseCostUsd: 0.08,
    supportsEdit: false,
  },
  'ideogram-v3': {
    id: 'ideogram-v3',
    name: 'Ideogram V3',
    get description() { return _translateCopy("copy.b5893515b61f", { defaultValue: "Strongest typography in a poster" }); },
    emoji: '🔤',
    tier: 'standard',
    baseCostUsd: 0.06,
  },
  'qwen-image': {
    id: 'qwen-image',
    name: 'Qwen Image',
    get description() { return _translateCopy("copy.fc6ec390be63", { defaultValue: "Cheapest solid all-rounder" }); },
    emoji: '🪶',
    tier: 'fast',
    baseCostUsd: 0.03,
  },
  'grok-imagine': {
    id: 'grok-imagine',
    name: 'Grok Imagine',
    get description() { return _translateCopy("copy.0459220de3f8", { defaultValue: "Expressive, high-contrast, bold" }); },
    emoji: '🔮',
    tier: 'fast',
    baseCostUsd: 0.022,
  },
};

export const IMAGE_MODEL_OPTIONS = Object.values(IMAGE_MODELS);
export type ImageModelKey = keyof typeof IMAGE_MODELS;
