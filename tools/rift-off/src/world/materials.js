import * as THREE from 'three';
import { floraMaterial } from './flora.js';
import { growth, HALF } from './cover.js';

/**
 * WORLD: the materials the shared library does not have.
 *
 *   leaf ivy vine fern flower   living things, see flora.js
 *   hollow                      the dark inside of a building
 *   glass_old                   what is left in the window frames
 *   poster                      faded paper and paint
 *   makeSoil                    asphalt and paving that turns to earth and moss
 *                               where things grow, with standing water in dips
 */
/** Which materials bend in the wind, [grass, leaf], for the depth pass. */
export const SWAY = { leaf: [0, 0.075], ivy: [0, 0.012], vine: [0, 0.05], fern: [0.12, 0], flower: [0.3, 0] };

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};

/** Faded adverts, stencils and road signs in one 4x2 sheet. */
function drawPosters(rng) {
  const [c, g] = canvas(1024, 512);
  const F = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  const P = [
    ['#9c5a3a', '#e8d9b4', 'SUNNY', 'SIDE COLA'],
    ['#3f6a74', '#e9e0c6', 'CITY', 'LINE 4'],
    ['#c9b98f', '#5b3b2c', 'STAY', 'INDOORS'],
    ['#54633f', '#e3d7a8', 'GARDEN', 'WEEK'],
    ['#b8912f', '#2a2620', 'NO WAY', 'THROUGH'],
    ['#7b3730', '#eadfc8', 'EVACUATION', 'POINT B'],
    ['#d8cfb6', '#41585c', 'HOTEL', 'MERIDIAN'],
    ['#2f4038', '#d9caa0', 'LIBRARY', 'OPEN LATE'],
  ];
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  P.forEach(([bg, fg, a, b], i) => {
    const x = (i % 4) * 256;
    const y = Math.floor(i / 4) * 256;
    g.save();
    g.beginPath();
    g.rect(x, y, 256, 256);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(x, y, 256, 256);
    g.fillStyle = fg;
    g.beginPath();
    if (i % 3 === 0) g.arc(x + 128, y + 92, 58, 0, 7);
    else if (i % 3 === 1) for (let k = 0; k < 5; k++) g.rect(x + 40 + k * 38, y + 40 + k * 10, 24, 110 - k * 14);
    else {
      g.moveTo(x + 128, y + 26);
      g.lineTo(x + 206, y + 142);
      g.lineTo(x + 50, y + 142);
    }
    g.fill();
    g.font = `800 48px ${F}`;
    g.fillText(a, x + 128, y + 180, 226);
    g.font = `600 27px ${F}`;
    g.fillText(b, x + 128, y + 222, 220);
    // sun, rain and thirty years
    for (let k = 0; k < 60; k++) {
      g.fillStyle = `rgba(${rng.float() < 0.5 ? '205,195,170' : '60,52,40'},${rng.range(0.05, 0.3)})`;
      const w = rng.range(4, 60);
      g.fillRect(x + rng.float() * 256, y + rng.float() * 256, w * 0.3, w * 1.6);
    }
    g.restore();
  });
  return c;
}

export class WorldMaterials {
  constructor(ctx, rng) {
    this.map = new Map();
    const add = (k, m) => {
      m.name = k;
      this.map.set(k, m);
      return m;
    };
    add('leaf', floraMaterial('leaf', { leaf: SWAY.leaf[1], through: 1.25 }));
    add('ivy', floraMaterial('ivy', { leaf: SWAY.ivy[1], through: 0.45, rough: 0.5 }));
    add('vine', floraMaterial('vine', { leaf: SWAY.vine[1], through: 1 }));
    add('fern', floraMaterial('fern', { grass: SWAY.fern[0], through: 1 }));
    add('flower', floraMaterial('flower', { grass: SWAY.flower[0], through: 0.8 }));
    add('hollow', new THREE.MeshStandardMaterial({ color: 0x171512, roughness: 1, metalness: 0, envMapIntensity: 0.25 }));
    add('glass_old', new THREE.MeshStandardMaterial({ color: 0x3c4640, roughness: 0.16, metalness: 0.25, envMapIntensity: 1.3 }));
    const [t] = [new THREE.CanvasTexture(drawPosters(rng))];
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    add('poster', new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));

    // What grows where, for the soil: r how much, g how tall.
    const N = 160;
    const d = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const g = growth(((i + 0.5) / N - 0.5) * 2 * (HALF + 2), ((j + 0.5) / N - 0.5) * 2 * (HALF + 2));
      const k = (j * N + i) * 4;
      d[k] = Math.round(g.d * 255);
      d[k + 1] = Math.round(g.tall * 255);
      d[k + 3] = 255;
    }
    const s = new THREE.DataTexture(d, N, N);
    s.magFilter = s.minFilter = THREE.LinearFilter;
    s.needsUpdate = true;
    this.soil = { value: s };
  }

  dispose() {
    for (const m of this.map.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.map.clear();
    this.soil.value.dispose();
  }
}

/** Moss on masonry: green on whatever faces up, damp streaks of it below. */
export function makeMossy(mat) {
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        float mH( vec3 p ) { return fract( sin( dot( p, vec3( 41.3, 289.1, 113.7 ) ) ) * 43758.5453 ); }
        float mN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          vec4 a = vec4( mH( i ), mH( i + vec3( 1, 0, 0 ) ), mH( i + vec3( 0, 1, 0 ) ), mH( i + vec3( 1, 1, 0 ) ) );
          vec4 b = vec4( mH( i + vec3( 0, 0, 1 ) ), mH( i + vec3( 1, 0, 1 ) ), mH( i + vec3( 0, 1, 1 ) ), mH( i + vec3( 1, 1, 1 ) ) );
          a = mix( a, b, f.z ); a.xy = mix( a.xy, a.zw, f.y ); return mix( a.x, a.y, f.x ); }`
      )
      .replace(
        '#include <lights_physical_fragment>',
        `{
          vec3 mp = vOwWPos;
          float a = mN( mp * vec3( 0.55, 0.22, 0.55 ) );
          float b = mN( mp * vec3( 2.6, 1.1, 2.6 ) );
          float g = mN( mp * 13.0 );
          float up = clamp( vOwWNrm.y, 0.0, 1.0 );
          float low = exp( - max( mp.y, 0.0 ) * 0.5 );
          float k = smoothstep( 0.62, 0.86, a * 0.52 + b * 0.3 + g * 0.12 + up * 0.4 + low * 0.08 );
          vec3 moss = mix( vec3( 0.035, 0.062, 0.014 ), vec3( 0.105, 0.14, 0.03 ), g * 0.6 + b * 0.4 );
          diffuseColor.rgb = mix( diffuseColor.rgb, moss, k * 0.88 );
          roughnessFactor = mix( roughnessFactor, 0.96, k );
        }
        #include <lights_physical_fragment>`
      );
  };
  mat.customProgramCacheKey = function () {
    return 'mossy' + (key ? key.call(this) : '');
  };
  return mat;
}

/**
 * Ground on a library material: earth and moss creep over it where the grass
 * map says something grows, and the lowest spots hold still water.
 */
export function makeSoil(mat, amount, wetness, soil) {
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.uWet = wetness;
    sh.uniforms.uSoil = soil;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWet;
        uniform sampler2D uSoil;
        float wH( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
        float wN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( wH( i ), wH( i + vec2( 1, 0 ) ), f.x ), mix( wH( i + vec2( 0, 1 ) ), wH( i + vec2( 1, 1 ) ), f.x ), f.y ); }`
      )
      .replace(
        '#include <lights_physical_fragment>',
        `{
          vec2 wp = vOwWPos.xz;
          float n0 = wN( wp * 0.33 ), n1 = wN( wp * 1.1 + 9.0 ), n2 = wN( wp * 3.7 ), n3 = wN( wp * 17.0 );
          float n = n0 * 0.62 + n1 * 0.28 + n2 * 0.1;
          vec2 grown = texture2D( uSoil, wp / ${(2 * (HALF + 2)).toFixed(1)} + 0.5 ).rg;
          float up = smoothstep( 0.4, 0.8, vOwWNrm.y );
          float earth = smoothstep( 0.18, 0.62, grown.r * 0.8 + ( n1 - 0.5 ) * 0.55 + ( n2 - 0.5 ) * 0.4 + n0 * 0.16 ) * up;
          float lum = dot( diffuseColor.rgb, vec3( 0.33 ) );
          vec3 dirt = mix( vec3( 0.055, 0.04, 0.022 ), vec3( 0.12, 0.088, 0.05 ), n3 * 0.6 + n2 * 0.4 ) * ( 0.7 + lum * 2.2 );
          vec3 moss = mix( vec3( 0.028, 0.058, 0.012 ), vec3( 0.075, 0.115, 0.022 ), n3 * 0.5 + n1 * 0.5 );
          vec3 soilC = mix( dirt, moss, smoothstep( 0.35, 0.7, n2 * 0.5 + grown.r * 0.5 + ( n1 - 0.5 ) * 0.4 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, soilC, earth );
          roughnessFactor = mix( roughnessFactor, 0.95, earth );
          float w = uWet * ${amount.toFixed(2)};
          float puddle = smoothstep( 0.735 - 0.2 * w, 0.775 - 0.2 * w, n - grown.g * 0.18 ) * up;
          float shore = smoothstep( 0.66 - 0.2 * w, 0.76 - 0.2 * w, n - grown.g * 0.18 ) * up;
          diffuseColor.rgb *= mix( 1.0, 0.55, shore );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.016, 0.01 ), puddle * 0.85 );
          roughnessFactor = mix( mix( roughnessFactor, 0.45, shore * 0.6 ), 0.035, puddle );
          normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), puddle * 0.985 ) );
        }
        #include <lights_physical_fragment>`
      );
  };
  mat.customProgramCacheKey = function () {
    return `soil${amount}` + (key ? key.call(this) : '');
  };
  return mat;
}
