/**
 * The light a match is played in. Every mood is a full art direction: sky
 * colours, the key light, ambient level, haze, rain, how strong the breeze is
 * and how much of the sun you can see in the air. A room picks one from its
 * seed, so everybody in it stands in the same weather.
 *
 * Colours are linear RGB in the renderer's own units; the camera exposure is
 * fixed (see render), so what is written here is what lands on screen.
 */
export const MOODS = {
  gold: {
    label: 'Golden morning',
    zenith: [0.2, 0.3, 0.42],
    mid: [0.55, 0.56, 0.5],
    horizon: [1.35, 1.0, 0.62],
    cloud: [1.25, 1.02, 0.78],
    key: { dir: [0.46, 0.5, -0.72], color: [1.0, 0.8, 0.5], intensity: 8.6 },
    ambient: [0.8, 0.85, 0.88],
    ambientLevel: 3.6,
    fog: [0.7, 0.64, 0.46],
    fogDensity: 0.0031,
    shafts: 1,
    stars: 0,
    clouds: 0.42,
    rain: 0,
    wet: 0.62,
    wind: 1,
    pollen: 1,
    exposure: 0.98,
  },
  mist: {
    label: 'After the rain',
    zenith: [0.3, 0.36, 0.38],
    mid: [0.42, 0.48, 0.47],
    horizon: [0.62, 0.67, 0.62],
    cloud: [0.6, 0.66, 0.64],
    key: { dir: [-0.5, 0.66, 0.42], color: [0.86, 0.96, 0.92], intensity: 2.6 },
    ambient: [0.72, 0.9, 0.86],
    ambientLevel: 2.3,
    fog: [0.36, 0.42, 0.39],
    fogDensity: 0.0092,
    shafts: 0.5,
    stars: 0,
    clouds: 0.95,
    rain: 0.55,
    wet: 1,
    wind: 1.5,
    pollen: 0.15,
    birds: false,
    exposure: 1.16,
  },
  dusk: {
    label: 'Last light',
    zenith: [0.09, 0.12, 0.24],
    mid: [0.36, 0.25, 0.29],
    horizon: [1.5, 0.62, 0.24],
    cloud: [1.2, 0.48, 0.28],
    key: { dir: [-0.78, 0.27, -0.56], color: [1.0, 0.52, 0.24], intensity: 7.4 },
    ambient: [0.62, 0.62, 0.86],
    ambientLevel: 2.8,
    fog: [0.46, 0.28, 0.21],
    fogDensity: 0.0038,
    shafts: 1.15,
    stars: 0.15,
    clouds: 0.55,
    rain: 0,
    wet: 0.55,
    wind: 0.8,
    pollen: 1.2,
    exposure: 1.06,
  },
  moon: {
    label: 'Under the moon',
    zenith: [0.012, 0.022, 0.042],
    mid: [0.032, 0.054, 0.078],
    horizon: [0.085, 0.13, 0.15],
    cloud: [0.1, 0.14, 0.165],
    key: { dir: [0.42, 0.62, 0.52], color: [0.6, 0.8, 1.0], intensity: 1.9 },
    ambient: [0.4, 0.62, 0.8],
    ambientLevel: 1.5,
    fog: [0.055, 0.085, 0.1],
    fogDensity: 0.005,
    shafts: 0.8,
    stars: 1,
    clouds: 0.35,
    rain: 0,
    wet: 0.8,
    wind: 0.65,
    pollen: 2.4,
    birds: false,
    exposure: 1.5,
  },
};

export const MOOD_ORDER = ['gold', 'mist', 'dusk', 'moon'];

/** The mood that fits an hour of the day, for callers that think in hours. */
export function moodForHour(h) {
  if (h >= 5 && h < 13) return 'gold';
  if (h >= 13 && h < 16.5) return 'mist';
  if (h >= 16.5 && h < 21) return 'dusk';
  return 'moon';
}
