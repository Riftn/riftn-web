/**
 * Glass theme pool light: the ripple pattern seen on the floor of a pool,
 * drawn as two layers of the same tiling caustic at different scales.
 * Used by components/app/GlassBackground.tsx; the app draws the same shader.
 */
export const POOL_LIGHT_VERTEX = `attribute vec2 position;
varying vec2 uv0;
void main() { uv0 = position * .5 + .5; gl_Position = vec4(position, 0., 1.); }`;

export const POOL_LIGHT_FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 uv0;
uniform float time;
uniform vec2 offset;
uniform float aspect;
uniform float zoom;
uniform float gain;
uniform vec3 accent;
const float TAU = 6.28318530718;
float caustic(vec2 uv, float t) {
  vec2 p = mod(uv * TAU, TAU) - 250.;
  vec2 i = p;
  float c = 1.;
  float inten = .005;
  for (int n = 0; n < 5; n++) {
    float tt = t * (1. - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 5.;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.);
}
void main() {
  vec2 uv = vec2(uv0.x * aspect, uv0.y) * zoom + offset;
  float light = caustic(uv, time) * .55 + caustic(uv * .62 + vec2(.31, .17), time * .7 + 4.) * .5;
  float top = mix(.55, 1., smoothstep(0., 1., uv0.y));
  vec3 colour = mix(accent * vec3(.7, .99, 1.), vec3(.86, 1., 1.), clamp(light * 1.4, 0., 1.)) * light * top;
  gl_FragColor = vec4(colour * 1.5 * gain, 1.);
}`;

/** Ripple speed: calm drift, up to four times faster while the page scrolls (px/s). */
export function poolLightSpeed(scrollPxPerSecond: number): number {
  return 1 + Math.min(3, Math.abs(scrollPxPerSecond) / 700);
}
