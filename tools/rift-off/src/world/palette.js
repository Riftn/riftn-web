/**
 * WORLD: the surface palette.
 *
 * Library materials, tinted into a city that has stood empty for a lifetime:
 * bleached concrete, soft brick, paint that has given up to rust. Colour comes
 * from what grows on it. `surface` is the physics and impact tag. Living things
 * and the odd ones out are in materials.js.
 */
const W = [0.35, 0.75, 0.7, 0.6];
const m = (name, surface, tint, scale, more = {}) => ({ name, surface, opts: { vertexMasks: true, tint, scale, weather: W, ...more } });

export const PALETTE = {
  concrete: { ...m('concrete', 'concrete', 0xb3a997, 2.6), moss: true },
  concrete_dark: { ...m('concrete', 'concrete', 0x7d766a, 2.4), moss: true },
  concrete_pale: { ...m('concrete', 'concrete', 0xcfc6b2, 2.8), moss: true },
  plaster: { ...m('plaster', 'plaster', 0xc7b594, 2.2), moss: true },
  plaster_blue: { ...m('plaster', 'plaster', 0x9fb0a8, 2.2), moss: true },
  brick: { ...m('brick', 'concrete', 0xc8a58e, 1.35), moss: true },
  inside: m('plaster', 'plaster', 0x8f866f, 2.2, { weather: [0.3, 0.4, 0.4, 0.8] }),
  slab: { ...m('concrete_floor', 'concrete', 0xa39b8a, 2.4, { weather: [0.1, 0.4, 0.3, 0.6] }), wet: 0.7 },
  road: { ...m('asphalt', 'concrete', 0x8f8b80, 3.2, { weather: [0.08, 0.35, 0.3, 0.5] }), wet: 1 },
  rubble: m('gravel', 'dirt', 0xb5a88f, 1.6),
  earth: m('dirt', 'dirt', 0x8a7a55, 2.5),
  rust: m('metal_rust', 'metal', 0xb9a08c, 1.2),
  steel_old: m('metal_painted', 'metal', 0x6a675d, 1.5, { weather: [0.5, 0.8, 0.8, 0.6] }),
  paint_teal: m('metal_painted', 'metal', 0x7fa39d, 1.3, { weather: [0.6, 0.9, 0.8, 0.6], wearColor: 0x6e3a20, wearMaterial: [0.85, 0.1, 0, 0.9] }),
  paint_red: m('metal_painted', 'metal', 0x9c5038, 1.3, { weather: [0.6, 0.9, 0.8, 0.6], wearColor: 0x5a2e1a, wearMaterial: [0.85, 0.1, 0, 0.9] }),
  paint_cream: m('metal_painted', 'metal', 0xc9bd9a, 1.3, { weather: [0.6, 0.9, 0.8, 0.6], wearColor: 0x74402a, wearMaterial: [0.85, 0.1, 0, 0.9] }),
  corrugated: m('corrugated', 'metal', 0x9a8a78, 1.4),
  wood: { ...m('wood', 'wood', 0xb09a78, 1.6), moss: true },
  bark: { ...m('wood', 'wood', 0x6e6250, 0.8), moss: true },
  rubber: { name: 'rubber', surface: 'rubber', opts: { vertexMasks: true, scale: 0.6 } },
  cloth: m('fabric', 'fabric', 0xa89f84, 0.7),
};
