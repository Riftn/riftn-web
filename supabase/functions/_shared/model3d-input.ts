/** What a 3D job sends to its maker, per model family. Pure, so the contract is testable. */
export interface Model3dInputRequest {
  prompt?: string;
  referenceImageUrls?: string[];
  negativePrompt?: string;
  textureQuality?: 'none' | 'standard' | 'HD';
  pbr?: boolean;
  faceLimit?: number;
  quad?: boolean;
  seed?: number;
  /** Rodin only. Everything else always returns GLB. */
  exportFormat?: 'glb' | 'usdz' | 'fbx' | 'obj' | 'stl';
}

/** Tripo reads at most this many characters of a prompt and refuses a longer one, after payment. */
const TRIPO_TEXT_LIMIT = 1024;

export function buildModel3dInput(
  modelKey: string,
  appId: string,
  req: Model3dInputRequest,
  imageUrl: string | undefined,
): Record<string, unknown> {
  const textured = req.textureQuality !== 'none';

  switch (modelKey) {
    case 'tripo-3.1': {
      const shared: Record<string, unknown> = {
        texture: textured,
        ...(textured ? { texture_quality: req.textureQuality === 'HD' ? 'detailed' : 'standard' } : {}),
        // Tripo turns textures (and their price) back on when pbr is true.
        pbr: textured ? req.pbr !== false : false,
        ...(req.faceLimit ? { face_limit: req.faceLimit } : {}),
        ...(req.quad ? { quad: true } : {}),
        ...(req.seed !== undefined ? { model_seed: req.seed } : {}),
      };
      if (appId.endsWith('/image-to-3d')) {
        return {
          ...shared,
          image_url: imageUrl,
          texture_alignment: 'original_image',
          orientation: 'align_image',
        };
      }
      return {
        ...shared,
        prompt: req.prompt?.slice(0, TRIPO_TEXT_LIMIT),
        ...(req.negativePrompt ? { negative_prompt: req.negativePrompt.slice(0, TRIPO_TEXT_LIMIT) } : {}),
      };
    }

    case 'hunyuan3d-v2':
      return {
        input_image_url: imageUrl,
        textured_mesh: textured,
        ...(req.seed !== undefined ? { seed: req.seed } : {}),
      };

    case 'trellis':
      return {
        image_url: imageUrl,
        // 512 / 1024 / 2048: step down when the creator asked for no texture so
        // the mesh comes back faster and smaller.
        texture_size: req.textureQuality === 'HD' ? 2048 : textured ? 1024 : 512,
        ...(req.seed !== undefined ? { seed: req.seed } : {}),
      };

    case 'rodin-hyper3d': {
      // Rodin takes a list, and reads prompt and images together when both are
      // present, so this endpoint covers both modes without branching on one.
      const images = [
        ...(imageUrl ? [imageUrl] : []),
        ...(req.referenceImageUrls ?? []),
      ].slice(0, 5);
      return {
        ...(req.prompt ? { prompt: req.prompt } : {}),
        ...(images.length ? { input_image_urls: images } : {}),
        geometry_file_format: req.exportFormat ?? 'glb',
        material: textured && req.pbr !== false ? 'PBR' : 'Shaded',
        quality: req.textureQuality === 'HD' ? 'high' : 'medium',
        tier: 'Regular',
      };
    }

    default:
      throw new Error(`No input builder for model ${modelKey}`);
  }
}
