// The engine uses top-level await. This runs after init, before the first
// scheduled frame, without modifying the vendored engine or its random stream.
import './assets/index-BJyUOg76.js';

// Use a circular domain so the rock strata meet across north. Both the dome
// and the reflection probe sample the same ridges. Work only near the horizon.
const skyline = `
  if (rayDir.y < 0.34 && rayDir.y > -0.08) {
    vec2 bearing = normalize(rayDir.xz);
    float y = rayDir.y;
    float massif = skRidge2(bearing * 4.7 + 11.0, 5);
    float farPeak = 0.025 + 0.305 * massif;
    float nearPeak = 0.012 + 0.19 * skRidge2(bearing * 8.1 - 3.7, 4);
    float distant = smoothstep(-0.002, 0.002, farPeak - y);
    float closeRange = smoothstep(-0.002, 0.002, nearPeak - y);
    float dust = 1.0 - smoothstep(0.0, 0.18, y);
    float day = smoothstep(-0.08, 0.16, uSunDir.y);
    float rim = pow(max(0.0, cosS), 8.0) * day;
    vec3 air = skRolloff(ambHor);
    vec3 rock = air * mix(vec3(0.28, 0.34, 0.48), vec3(0.39, 0.34, 0.32), day);
    // Oblique gullies break up the faces below the crest.
    float folds = skRidge2(bearing * 46.0 + vec2(y * 6.0, -y * 4.0), 3);
    rock *= 0.65 + 0.58 * folds;
    rock += air * vec3(0.49, 0.26, 0.12) * rim;
    vec3 haze = air * vec3(0.82, 0.89, 1.0);
    vec3 ranges = mix(col, mix(rock, haze, 0.52 + dust * 0.35), distant);
    ranges = mix(ranges, mix(rock * 0.68, haze, 0.12 + dust * 0.45), closeRange);
    col = mix(col, ranges, smoothstep(-0.08, 0.0, y));
  }
`;

const finish = `
  // Split tone after the display LUT. Preserve blacks and specular whites.
  float brightness = dot(disp, vec3(0.2126, 0.7152, 0.0722));
  float mid = 4.0 * brightness * (1.0 - brightness);
  vec3 tint = mix(vec3(-0.027, 0.009, 0.036), vec3(0.038, 0.013, -0.025),
                  smoothstep(0.19, 0.75, brightness));
  disp = clamp(mix(vec3(brightness), disp, 1.08) + mid * tint, 0.0, 1.0);
`;

function landscape(engine) {
  const sky = engine.ctx.peek('sky');
  const render = engine.ctx.peek('render');
  if (!sky?.dome || !render?.composite || engine.config.deterministic) return;
  const end = 'return max( col, vec3( 0.0 ) );';
  const grade = 'disp = mix( disp, graded, uGrade.y );';
  const composite = render.composite.material;
  const skies = [sky.dome.material, sky.dome.envMaterial];
  // Leave future builds with different shaders on the stock pipeline.
  if (!skies.every(mat => mat.fragmentShader.includes('vec3 skSample( vec3 rayDir, int quality )') &&
      mat.fragmentShader.lastIndexOf(end) > mat.fragmentShader.indexOf('vec3 skSample(')) ||
      !composite.fragmentShader.includes(grade)) return;

  for (const mat of skies) {
    const at = mat.fragmentShader.lastIndexOf(end);
    mat.fragmentShader = mat.fragmentShader.slice(0, at) + skyline + mat.fragmentShader.slice(at);
    mat.needsUpdate = true;
  }
  composite.fragmentShader = composite.fragmentShader.replace(grade, grade + finish)
    // FXAA tiers already sample all four neighbours. Recover fine detail
    // using the existing luminance and contrast guards before antialiasing.
    .replace('float amount = uGrade.z', 'float amount = max(0.18, uGrade.z)')
    .replace('if ( uGrade.z > 0.001 )', '');
  composite.needsUpdate = true;

  const dusk = sky.hour >= 17 && sky.hour < 20;
  const night = sky.hour >= 20 || sky.hour < 6;
  sky.setWeather({
    cloudCoverage: night ? 0.22 : dusk ? 0.46 : 0.39,
    cirrusCoverage: dusk ? 0.44 : 0.31,
    cirrusOpacity: dusk ? 0.52 : 0.36,
    horizonMurk: night ? 0.08 : 0.18,
    fogDensity: night ? 0.82 : dusk ? 1.14 : 0.94,
    shaftGain: dusk ? 3.5 : 2.8,
  });
  Object.assign(render.settings, {
    chromatic: 0, grain: night ? 0.003 : 0.005, vignette: 0.16,
    bloomStrength: night ? 0.18 : 0.16, sharpen: 0.36,
    shutter: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.19,
    skyFill: 0.37, groundFill: 0.019, interiorIndirect: 0.046,
    aoRadius: 1.15, aoIntensity: 1.28,
  });
  render._applySettings();
}

if (window.__ENGINE__) landscape(window.__ENGINE__);
