import { describe, expect, it } from 'vitest';
import { buildModel3dInput } from '../../supabase/functions/_shared/model3d-input';
import { PAUSED_MODELS, RETIRED_MODELS, currentModelId, retiredModelMessage } from '../../supabase/functions/_shared/retired-models';
import { CREATOR_FAL_IMAGE_MODELS, CREATOR_FAL_VIDEO_MODELS } from '../../supabase/functions/_shared/creator-fal-catalog';
import { quotePriceDhb } from '../../supabase/functions/_shared/ai-pricing';
import { IMAGE_MODELS } from '@/constants/image-models.constants';
import { VIDEO_MODELS } from '@/constants/video-models.constants';
import { MODEL3D_MODELS } from '@/constants/model3d-models.constants';
import { MODEL3D_PRESETS } from '@/lib/creator/presets';
import fixture from './fixtures/provider-schema-20261026.json';

type Field = { type?: string; enum?: unknown[]; anyOf?: Field[]; minimum?: number; maximum?: number; maxLength?: number };
const contracts = fixture as unknown as Record<string, { input: { required?: string[]; properties: Record<string, Field> } }>;

function fits(value: unknown, field: Field): boolean {
  if (field.anyOf) return field.anyOf.some((option) => fits(value, option));
  if (field.enum && !field.enum.includes(value)) return false;
  if (field.type === 'boolean') return typeof value === 'boolean';
  if (field.type === 'integer') return Number.isInteger(value) && (value as number) >= (field.minimum ?? -Infinity) && (value as number) <= (field.maximum ?? Infinity);
  if (field.type === 'string') return typeof value === 'string' && value.length <= (field.maxLength ?? Infinity);
  return field.type !== 'null' || value === null;
}
function expectAccepted(appId: string, input: Record<string, unknown>) {
  const { required = [], properties } = contracts[appId].input;
  for (const key of required) expect(input[key], `${appId} needs ${key}`).toBeDefined();
  for (const [key, value] of Object.entries(input)) {
    expect(properties[key], `${appId} has no field ${key}`).toBeDefined();
    expect(fits(value, properties[key]), `${appId}.${key} = ${JSON.stringify(value)}`).toBe(true);
  }
}

describe('Tripo 3.1', () => {
  const image = 'https://media.example/start.png';
  for (const textureQuality of ['none', 'standard', 'HD'] as const) {
    it(`sends only what Tripo accepts, texture ${textureQuality}`, () => {
      const request = { prompt: 'A brass lantern', textureQuality, pbr: true, faceLimit: 20000, quad: true, seed: 7, negativePrompt: 'blur' };
      expectAccepted('tripo3d/h3.1/text-to-3d', buildModel3dInput('tripo-3.1', 'tripo3d/h3.1/text-to-3d', request, undefined));
      expectAccepted('tripo3d/h3.1/image-to-3d', buildModel3dInput('tripo-3.1', 'tripo3d/h3.1/image-to-3d', request, image));
    });
  }

  it('never turns on a texture that was not paid for', () => {
    const plain = buildModel3dInput('tripo-3.1', 'tripo3d/h3.1/image-to-3d', { textureQuality: 'none', pbr: true }, image);
    expect(plain).toMatchObject({ texture: false, pbr: false });
    expect(plain).not.toHaveProperty('texture_quality');
    expect(buildModel3dInput('tripo-3.1', 'tripo3d/h3.1/image-to-3d', { textureQuality: 'HD' }, image)).toMatchObject({ texture: true, texture_quality: 'detailed' });
  });

  it('shortens a prompt Tripo would refuse', () => {
    const input = buildModel3dInput('tripo-3.1', 'tripo3d/h3.1/text-to-3d', { prompt: 'a'.repeat(3000), negativePrompt: 'b'.repeat(3000) }, undefined);
    expectAccepted('tripo3d/h3.1/text-to-3d', input);
  });

  it('costs what 2.5 cost, so older apps show the right price', () => {
    for (const quality of ['none', 'standard', 'HD'] as const) {
      expect(quotePriceDhb('model3d', 'tripo-3.1', { quality })).toBe(quotePriceDhb('model3d', 'tripo-2.5', { quality }));
    }
  });
});

describe('models their makers switched off, or that are down there', () => {
  const offered = { ...IMAGE_MODELS, ...VIDEO_MODELS, ...MODEL3D_MODELS, ...CREATOR_FAL_IMAGE_MODELS, ...CREATOR_FAL_VIDEO_MODELS };
  for (const [id, { name }] of Object.entries({ ...RETIRED_MODELS, ...PAUSED_MODELS })) {
    it(`${name} is not offered, and its stand-in is`, () => {
      expect(offered).not.toHaveProperty([id]);
      expect(offered).toHaveProperty([currentModelId(id)]);
      expect(retiredModelMessage(id)).toContain(name);
    });
  }

  it('says which of the two it is', () => {
    expect(retiredModelMessage('tripo-2.5')).toContain('switched off by its maker');
    for (const [id, { name }] of Object.entries(PAUSED_MODELS)) expect(retiredModelMessage(id)).toBe(`${name} is down at its maker right now. Pick another model. Nothing was charged.`);
  });

  it('leaves every other id alone', () => {
    expect(currentModelId('nano-banana-2')).toBe('nano-banana-2');
    expect(currentModelId('constructor')).toBe('constructor');
    expect(retiredModelMessage('nano-banana-2')).toBeNull();
    expect(retiredModelMessage(undefined)).toBeNull();
  });

  it('no 3D preset points at one', () => {
    for (const preset of MODEL3D_PRESETS) expect(MODEL3D_MODELS).toHaveProperty([preset.model!]);
  });
});
