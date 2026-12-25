import { describe, expect, it, vi } from 'vitest';
import {
  DHB_USD_PEG, IMAGE_COST_USD, MARGIN, MODEL3D_COST_USD, TOOL_COST_USD, VIDEO_COST_USD, providerCostUsd, quotePriceDhb,
} from '../../supabase/functions/_shared/ai-pricing';
import { FREE_IMAGE_MODELS } from '../../supabase/functions/_shared/ai-free';
import { isVeniceImage, isVeniceVideo } from '../../supabase/functions/_shared/venice-catalog';
import { AI_TOOL_MODELS, getToolCostUsd } from '../constants/ai-tools.constants';
import { IMAGE_MODELS, getImageCostUsd } from '../constants/image-models.constants';
import { MODEL3D_MODELS, getModel3dCostUsd } from '../constants/model3d-models.constants';
import { VIDEO_MODELS, getVideoCostUsd } from '../constants/video-models.constants';

vi.mock('../../supabase/functions/_shared/auth.ts', () => ({ serviceClient: () => null }));

const margin = (priceDhb: number, costUsd: number) => 1 - costUsd / (priceDhb * DHB_USD_PEG);
/** The screen shows dollars, the server charges whole DHB: they may differ by the rounding only. */
const expectSamePrice = (screenUsd: number, priceDhb: number | null, id: string) => {
  expect(priceDhb, id).not.toBeNull();
  expect(Math.ceil(Number((screenUsd / DHB_USD_PEG).toFixed(6))), id).toBe(priceDhb);
};
const lengths = (id: string) => {
  const model = VIDEO_MODELS[id];
  if (model.allowedDurations) return model.allowedDurations;
  if (!model.minDuration || !model.maxDuration) return [undefined];
  return Array.from({ length: model.maxDuration - model.minDuration + 1 }, (_, i) => model.minDuration! + i);
};

describe('every generation keeps a 25% margin', () => {
  it('on every image and tool', () => {
    for (const id of Object.keys(IMAGE_COST_USD)) {
      expect(margin(quotePriceDhb('image', id)!, IMAGE_COST_USD[id]), id).toBeGreaterThanOrEqual(MARGIN - 1e-9);
    }
    for (const id of Object.keys(TOOL_COST_USD)) {
      expect(margin(quotePriceDhb('tool', id)!, TOOL_COST_USD[id]), id).toBeGreaterThanOrEqual(MARGIN - 1e-9);
    }
  });

  it('on every video length, and bills a too short request at the shortest clip', () => {
    for (const [id, entry] of Object.entries(VIDEO_COST_USD)) {
      for (let seconds = 1; seconds <= 30; seconds++) {
        // Provider rate by the rendered length: snapped down, never under the shortest.
        const rendered = entry.lengths
          ? [...entry.lengths].reverse().find((length) => length <= seconds) ?? entry.lengths[0]
          : Math.max(seconds, entry.minSeconds ?? 0);
        const cost = entry.perSecond ? entry.perSecond * rendered : entry.base;
        const price = quotePriceDhb('video', id, { durationSeconds: seconds })!;
        expect(margin(price, cost), `${id} ${seconds}s`).toBeGreaterThanOrEqual(MARGIN - 1e-9);
      }
    }
    expect(quotePriceDhb('video', 'veo-3.1', { durationSeconds: 1 })).toBe(quotePriceDhb('video', 'veo-3.1', { durationSeconds: 4 }));
    expect(quotePriceDhb('video', 'veo-3.1', { durationSeconds: 5 })).toBe(quotePriceDhb('video', 'veo-3.1', { durationSeconds: 4 }));
    expect(quotePriceDhb('video', 'veo-3.1', { durationSeconds: 8 })).toBe(4267);
  });

  it('on every 3D texture quality', () => {
    for (const id of Object.keys(MODEL3D_COST_USD)) {
      for (const quality of ['none', 'standard', 'HD'] as const) {
        const cost = providerCostUsd('model3d', id, { quality })!;
        expect(margin(quotePriceDhb('model3d', id, { quality })!, cost), id).toBeGreaterThanOrEqual(MARGIN - 1e-9);
      }
    }
  });

  it('never adds a whole DHB for floating point noise', () => {
    expect(quotePriceDhb('image', 'nano-banana-pro')).toBe(200);
    expect(quotePriceDhb('image', 'nano-banana-2')).toBe(160);
  });
});

describe('the screens show what the server charges', () => {
  it('for images, 3D and tools', () => {
    for (const model of Object.values(IMAGE_MODELS)) {
      if (!isVeniceImage(model.id)) expectSamePrice(getImageCostUsd(model), quotePriceDhb('image', model.id), model.id);
    }
    for (const model of Object.values(MODEL3D_MODELS)) {
      for (const quality of ['none', 'standard', 'HD'] as const) {
        expectSamePrice(getModel3dCostUsd(model, quality), quotePriceDhb('model3d', model.id, { quality }), `${model.id} ${quality}`);
      }
    }
    for (const model of Object.values(AI_TOOL_MODELS)) {
      expectSamePrice(getToolCostUsd(model), quotePriceDhb('tool', model.id), model.id);
    }
  });

  it('for every video length on offer', () => {
    for (const model of Object.values(VIDEO_MODELS)) {
      if (isVeniceVideo(model.id)) continue;
      for (const durationSeconds of lengths(model.id)) {
        expectSamePrice(getVideoCostUsd(model, durationSeconds), quotePriceDhb('video', model.id, { durationSeconds }), `${model.id} ${durationSeconds}s`);
      }
    }
  });
});

it('keeps the free starter pictures', () => {
  expect(FREE_IMAGE_MODELS).toEqual(expect.arrayContaining([
    'z-image-turbo', 'gemini-3.1-flash-image', 'gemini-2.5-flash', 'qwen-image', 'grok-imagine', 'flux-2-klein-4b', 'flux-2-klein-9b',
  ]));
});
