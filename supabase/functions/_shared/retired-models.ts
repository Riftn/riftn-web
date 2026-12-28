/**
 * Models whose maker switched them off, and the closest one that still runs.
 *
 * An id in here must not be offered, and must be refused before anything is
 * charged: the maker accepts nothing sent to it. Saved projects, shared links
 * and older apps can still name one, so the replacement is what they open with.
 */
export const RETIRED_MODELS: Record<string, { name: string; replacement: string }> = {
  // Tripo switched v2.5 off on 1 December 2026. 3.1 costs the same.
  'tripo-2.5': { name: 'Tripo 2.5', replacement: 'tripo-3.1' },
  'hidream-i1-dev': { name: 'HiDream I1 Dev', replacement: 'hidream-i1-full' },
  'sd-3.5-medium': { name: 'Stable Diffusion 3.5 Medium', replacement: 'sd-3.5-large' },
  'lumina-2': { name: 'Lumina Image 2', replacement: 'hidream-i1-full' },
  'qwen-image-max': { name: 'Qwen Image Max', replacement: 'qwen-image-3' },
  'luma-ray2': { name: 'Luma Ray 2', replacement: 'luma-ray3.2' },
  'luma-ray2-flash': { name: 'Luma Ray 2 Flash', replacement: 'luma-ray3.2' },
};

/**
 * Models that are down at their maker but not gone, and the one to use meanwhile.
 *
 * Hidden and refused like the ones above. Delete the line and the model is back
 * everywhere: `npm run check:creator-models` says when it answers again.
 */
export const PAUSED_MODELS: Record<string, { name: string; replacement: string }> = {
  // Luma's status page: down for maintenance since 26 December 2026.
  'luma-ray3.2': { name: 'Luma Ray 3.2', replacement: 'kling-o3-pro' },
};

const has = (models: object, id: string) => Object.prototype.hasOwnProperty.call(models, id);

/** A catalogue without the models that are paused. */
export function withoutPaused<T>(models: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(models).filter(([id]) => !has(PAUSED_MODELS, id)));
}

/** The id to use for a saved one: itself, or what replaces it. A replacement can be paused too. */
export function currentModelId(id: string): string {
  const live = has(RETIRED_MODELS, id) ? RETIRED_MODELS[id].replacement : id;
  return has(PAUSED_MODELS, live) ? PAUSED_MODELS[live].replacement : live;
}

/** What to say when a retired or paused id is asked for, or null when the id is fine. */
export function retiredModelMessage(id: string | undefined): string | null {
  if (id && has(PAUSED_MODELS, id)) return `${PAUSED_MODELS[id].name} is down at its maker right now. Pick another model. Nothing was charged.`;
  if (!id || !has(RETIRED_MODELS, id)) return null;
  return `${RETIRED_MODELS[id].name} was switched off by its maker. Pick another model. Nothing was charged.`;
}
