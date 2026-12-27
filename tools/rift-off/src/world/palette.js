/**
 * WORLD: the surface palette.
 *
 * Library materials, tinted into one cold, dark, wet city. The colour in this
 * game comes from light (neon, screens, the tear), never from the walls, so
 * everything here stays close to neutral. `surface` is the physics and impact
 * tag. Custom materials (facades, neon, screens) live in materials.js.
 */
const W = [0.2, 0.55, 0.5, 0.5];

export const PALETTE = {
  wall: {
    name: 'concrete',
    surface: 'concrete',
    opts: { vertexMasks: true, tint: 0x6c7385, scale: 2.6, weather: W },
  },
  wall_dark: {
    name: 'concrete',
    surface: 'concrete',
    opts: { vertexMasks: true, tint: 0x3f4557, scale: 2.4, weather: W },
  },
  pave: {
    name: 'concrete_floor',
    surface: 'concrete',
    opts: { vertexMasks: true, tint: 0x5a6070, scale: 2.4, weather: [0.1, 0.4, 0.3, 0.6] },
    wet: 0.75,
  },
  road: {
    name: 'asphalt',
    surface: 'concrete',
    opts: { vertexMasks: true, tint: 0x4a4e5c, scale: 3.2, weather: [0.08, 0.35, 0.3, 0.5] },
    wet: 1,
  },
  panel: {
    name: 'metal_painted',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0x3a4660, scale: 1.7, weather: W },
  },
  panel_dark: {
    name: 'metal_painted',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0x20242f, scale: 1.5, weather: W },
  },
  panel_white: {
    name: 'metal_painted',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0xc7ccd6, scale: 1.6, weather: [0.2, 0.45, 0.5, 0.5] },
  },
  panel_orange: {
    name: 'metal_painted',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0xd0562a, scale: 1.6, weather: [0.25, 0.45, 0.5, 0.5] },
  },
  panel_teal: {
    name: 'metal_painted',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0x1f7f8c, scale: 1.6, weather: [0.25, 0.45, 0.5, 0.5] },
  },
  steel: {
    name: 'metal_brushed',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0x8b93a3, scale: 0.9 },
  },
  corrugated: {
    name: 'corrugated',
    surface: 'metal',
    opts: { vertexMasks: true, tint: 0x59657d, scale: 1.4, weather: W },
  },
  rubber: { name: 'rubber', surface: 'rubber', opts: { vertexMasks: true, scale: 0.6 } },
};
