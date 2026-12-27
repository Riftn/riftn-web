/**
 * The light a match is played in. Every mood is a full art direction: sky
 * colours, the key light, ambient level, haze, rain and the rift's own colour.
 * A room picks one from its seed, so everybody in it sees the same city.
 *
 * Colours are linear RGB in the renderer's own units; the camera exposure is
 * fixed (see render), so what is written here is what lands on screen.
 */
export const MOODS = {
  dusk: {
    label: 'Neon dusk',
    zenith: [0.022, 0.035, 0.125],
    mid: [0.11, 0.05, 0.25],
    horizon: [0.9, 0.27, 0.16],
    cloud: [0.62, 0.2, 0.32],
    rift: [0.2, 0.85, 1.0],
    riftEdge: [1.0, 0.18, 0.75],
    key: { dir: [0.62, 0.42, 0.66], color: [1.0, 0.55, 0.42], intensity: 3.0 },
    ambient: [0.4, 0.38, 0.85],
    ambientLevel: 0.72,
    fog: [0.2, 0.075, 0.23],
    fogDensity: 0.0048,
    stars: 0.35,
    clouds: 0.55,
    rain: 0,
    wet: 0.55,
    exposure: 1.15,
  },
  storm: {
    label: 'Rift storm',
    zenith: [0.035, 0.05, 0.075],
    mid: [0.07, 0.12, 0.15],
    horizon: [0.14, 0.31, 0.33],
    cloud: [0.2, 0.31, 0.36],
    rift: [1.0, 0.36, 0.12],
    riftEdge: [1.0, 0.08, 0.1],
    key: { dir: [-0.5, 0.62, 0.45], color: [0.55, 0.85, 1.0], intensity: 1.9 },
    ambient: [0.35, 0.66, 0.8],
    ambientLevel: 0.95,
    fog: [0.09, 0.16, 0.19],
    fogDensity: 0.0078,
    stars: 0,
    clouds: 0.95,
    rain: 1,
    wet: 1,
    exposure: 1.3,
  },
  night: {
    label: 'Neon midnight',
    zenith: [0.006, 0.011, 0.04],
    mid: [0.02, 0.028, 0.105],
    horizon: [0.13, 0.085, 0.3],
    cloud: [0.06, 0.05, 0.17],
    rift: [0.95, 0.25, 1.0],
    riftEdge: [0.25, 0.4, 1.0],
    key: { dir: [0.36, 0.72, -0.5], color: [0.5, 0.64, 1.0], intensity: 1.5 },
    ambient: [0.36, 0.42, 1.0],
    ambientLevel: 0.72,
    fog: [0.06, 0.05, 0.16],
    fogDensity: 0.0056,
    stars: 1,
    clouds: 0.38,
    rain: 0.35,
    wet: 0.9,
    exposure: 1.45,
  },
  dawn: {
    label: 'Cold dawn',
    zenith: [0.1, 0.23, 0.5],
    mid: [0.33, 0.47, 0.67],
    horizon: [1.15, 0.72, 0.42],
    cloud: [1.0, 0.76, 0.66],
    rift: [0.35, 1.0, 0.9],
    riftEdge: [0.45, 0.35, 1.0],
    key: { dir: [-0.6, 0.5, 0.62], color: [1.0, 0.72, 0.46], intensity: 7.2 },
    ambient: [0.55, 0.74, 1.0],
    ambientLevel: 1.5,
    fog: [0.42, 0.42, 0.5],
    fogDensity: 0.0042,
    stars: 0,
    clouds: 0.5,
    rain: 0,
    wet: 0.4,
    exposure: 1.02,
  },
};

export const MOOD_ORDER = ['dusk', 'night', 'storm', 'dawn'];

/** The mood that fits an hour of the day, for callers that think in hours. */
export function moodForHour(h) {
  if (h >= 5 && h < 12) return 'dawn';
  if (h >= 12 && h < 16) return 'storm';
  if (h >= 16 && h < 20.5) return 'dusk';
  return 'night';
}
