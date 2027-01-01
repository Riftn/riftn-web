import * as THREE from 'three';

/**
 * Weapon and glove materials. One physically based shader with a drawn surface
 * on top: brushed and rusted steel, wood grain, woven tape, creased leather. The
 * pattern is worked out from the position on the part itself, so there are no
 * texture files and nothing stretches. The baked vertex masks (edge wear, grime,
 * occlusion) are mixed in last, so edges go bright and gaps go dark.
 */

/** Share of the sky a shouldered weapon sees. */
export const ENV_OCCLUSION = 0.85;

/** Which pattern a material gets. */
const PLAIN = 0;
const STEEL = 1;
const WOOD = 2;
const CLOTH = 3;
const LEATHER = 4;
const PAINT = 5;

const DEFS = {
  steel: { color: 0x5a5853, roughness: 0.44, metalness: 0.85, edge: 0.7, kind: STEEL, amount: 0.35 },
  dark: { color: 0x37373a, roughness: 0.48, metalness: 0.7, edge: 0.75, kind: STEEL, amount: 0.22 },
  metal: { color: 0x8a867d, roughness: 0.34, metalness: 0.95, edge: 0.4, kind: STEEL, amount: 0.2 },
  rust: { color: 0x5e4634, roughness: 0.82, metalness: 0.35, edge: 0.5, kind: STEEL, amount: 1 },
  brass: { color: 0xb58a42, roughness: 0.34, metalness: 0.95, edge: 0.35, kind: STEEL, amount: 0.12 },
  wood: { color: 0x5d4431, roughness: 0.56, metalness: 0, edge: 0.55, kind: WOOD, amount: 1 },
  wood_dark: { color: 0x3b2b20, roughness: 0.6, metalness: 0, edge: 0.6, kind: WOOD, amount: 1 },
  tape: { color: 0xa39674, roughness: 0.92, metalness: 0, edge: 0.3, kind: CLOTH, amount: 1 },
  tape_dark: { color: 0x34352f, roughness: 0.88, metalness: 0, edge: 0.45, kind: CLOTH, amount: 0.9 },
  cord: { color: 0x8c7a55, roughness: 0.95, metalness: 0, edge: 0.4, kind: CLOTH, amount: 0.7 },
  paint: { color: 0x5b6a5a, roughness: 0.6, metalness: 0.1, edge: 0.9, kind: PAINT, amount: 1 },
  paint_red: { color: 0x7e3a29, roughness: 0.6, metalness: 0.1, edge: 0.9, kind: PAINT, amount: 1 },
  petal: { color: 0xf0b62a, roughness: 0.8, metalness: 0, edge: 0 },
  stem: { color: 0x5d7a2c, roughness: 0.8, metalness: 0, edge: 0 },
  rubber: { color: 0x1b1a18, roughness: 0.88, metalness: 0, edge: 0.3, kind: LEATHER, amount: 0.6 },
  glove: { color: 0x59564e, roughness: 0.8, metalness: 0, edge: 0.5, kind: LEATHER, amount: 1 },
  glove_pad: { color: 0x3b2c20, roughness: 0.66, metalness: 0, edge: 0.55, kind: LEATHER, amount: 1 },
  glove_seam: { color: 0x9a8a66, roughness: 0.8, metalness: 0, edge: 0.2 },
  sleeve: { color: 0x525041, roughness: 0.94, metalness: 0, edge: 0.4, kind: CLOTH, amount: 0.8 },
  cavity: { color: 0x070706, roughness: 1, metalness: 0, edge: 0 },
  optic_tube: { color: 0x0b0b0a, roughness: 0.9, metalness: 0, edge: 0, side: THREE.DoubleSide },
};

const PATTERN = /* glsl */ `
  uniform float uEdge;
  uniform vec2 uKind;
  varying vec3 vPart;
  float gunHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
  float gunNoise( vec3 x ) {
    vec3 i = floor( x ), f = fract( x );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( gunHash( i ), gunHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( gunHash( i + vec3( 0, 1, 0 ) ), gunHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                mix( mix( gunHash( i + vec3( 0, 0, 1 ) ), gunHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( gunHash( i + vec3( 0, 1, 1 ) ), gunHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }
  float gunH = 0.0;
  float gunRough = 0.0;
  float gunBare = 0.0;
`;

const SURFACE = /* glsl */ `
  float wear = clamp( vColor.r, 0.0, 1.0 ) * uEdge;
  vec3 pt = vPart;                       // millimetres
  float px = length( fwidth( pt ) );     // how big a pixel is on the part
  float fine = 1.0 - smoothstep( 0.35, 1.3, px );
  float mid = 1.0 - smoothstep( 1.2, 4.0, px );
  vec3 col = diffuseColor.rgb;
  if ( uKind.x < 0.5 ) {
  } else if ( uKind.x < 1.5 ) {
    float blot = gunNoise( pt * 0.075 ) * 0.6 + gunNoise( pt * 0.24 ) * 0.4;
    float speck = gunNoise( pt * 1.1 );
    float rust = smoothstep( 0.78 - uKind.y * 0.5, 0.95 - uKind.y * 0.42, blot + ( speck - 0.5 ) * 0.28 + vColor.g * 0.22 );
    float lines = gunNoise( vec3( pt.x * 2.2, pt.y * 2.2, pt.z * 0.07 ) );
    col *= 0.86 + 0.28 * mix( 0.5, lines, mid );
    col = mix( col, mix( vec3( 0.105, 0.052, 0.028 ), vec3( 0.235, 0.118, 0.058 ), speck ), rust * 0.9 );
    gunRough = rust * 0.4 + ( lines - 0.5 ) * 0.16;
    gunBare = rust;
    gunH = ( rust * speck * 0.35 + ( lines - 0.5 ) * 0.05 ) * fine;
  } else if ( uKind.x < 2.5 ) {
    float bend = gunNoise( pt * vec3( 0.05, 0.05, 0.012 ) ) * 26.0;
    float ringv = sin( ( pt.y * 0.9 + pt.x * 0.35 + bend ) * 1.05 );
    float grain = gunNoise( vec3( pt.x * 1.6, pt.y * 1.6, pt.z * 0.09 ) );
    float pores = smoothstep( 0.62, 0.85, gunNoise( vec3( pt.x * 4.0, pt.y * 4.0, pt.z * 0.22 ) ) ) * fine;
    float dirt = gunNoise( pt * 0.045 );
    col *= mix( 0.66, 1.24, smoothstep( -0.9, 0.9, ringv ) ) * ( 0.82 + 0.36 * grain ) * ( 0.72 + 0.5 * dirt );
    col *= 1.0 - pores * 0.4;
    gunH = ( ringv * 0.05 + grain * 0.1 - pores * 0.2 ) * mid;
    gunRough = ( grain - 0.5 ) * 0.2;
  } else if ( uKind.x < 3.5 ) {
    // a plain weave: threads over and under, laid slanted on the part
    vec2 q = vec2( pt.z + pt.y * 0.35, pt.y + pt.x * 0.8 - pt.z * 0.35 ) * 3.0;
    float over = sin( q.x ) * sin( q.y );
    float stain = gunNoise( pt * 0.08 ) * 0.65 + gunNoise( pt * 0.4 ) * 0.35;
    col *= ( 0.62 + 0.72 * stain ) * ( 1.0 + over * 0.16 * fine );
    gunH = ( over * 0.09 + gunNoise( pt * 0.5 ) * 0.5 ) * fine + gunNoise( pt * 0.22 ) * 0.5 * mid;
    gunH *= uKind.y;
  } else if ( uKind.x < 4.5 ) {
    float big = gunNoise( pt * 0.16 );
    float cells = gunNoise( pt * 0.9 ) * 0.6 + gunNoise( pt * 2.1 ) * 0.4;
    float crease = pow( 1.0 - abs( gunNoise( pt * vec3( 0.35, 0.35, 0.62 ) ) * 2.0 - 1.0 ), 9.0 );
    col *= ( 0.7 + 0.55 * big ) * ( 0.86 + 0.28 * cells );
    col *= 1.0 - crease * 0.4 * mid;
    gunH = ( cells * 0.22 * fine - crease * 0.3 * mid ) * uKind.y;
    gunRough = ( 0.5 - big ) * 0.24;
  } else {
    // old paint: chips to steel at the edges and in blotches
    float chip = smoothstep( 0.6, 0.68, gunNoise( pt * 0.2 ) * 0.62 + gunNoise( pt * 0.8 ) * 0.3 + wear * 0.45 );
    float fade = gunNoise( pt * 0.05 );
    col *= 0.78 + 0.4 * fade;
    col = mix( col, vec3( 0.13, 0.085, 0.055 ), chip );
    gunH = -chip * 0.25 * mid;
    gunRough = chip * 0.15;
    wear *= 1.0 - chip;
  }
  diffuseColor.rgb = mix( col, col * 1.45 + 0.05, wear * ( 1.0 - gunBare ) );
  diffuseColor.rgb *= 1.0 - 0.55 * clamp( vColor.g, 0.0, 1.0 );
  diffuseColor.rgb *= 1.0 - 0.62 * clamp( vColor.b, 0.0, 1.0 );
`;

const BUMP = /* glsl */ `
  #include <normal_fragment_maps>
  if ( uKind.x > 0.5 ) {
    vec3 sx = dFdx( - vViewPosition ) * 1000.0;
    vec3 sy = dFdy( - vViewPosition ) * 1000.0;
    vec3 r1 = cross( sy, normal );
    vec3 r2 = cross( normal, sx );
    float det = dot( sx, r1 ) * faceDirection;
    vec3 grad = sign( det ) * ( dFdx( gunH ) * r1 + dFdy( gunH ) * r2 );
    normal = normalize( abs( det ) * normal - clamp( grad, -abs( det ), abs( det ) ) );
  }
`;

export class WeaponMaterials {
  constructor(ctx) {
    this.ctx = ctx;
    this.lib = ctx.peek('materials');
    this.cache = new Map();
  }

  get(key) {
    let m = this.cache.get(key);
    if (m) return m;
    if (key === 'glass') m = this._glass();
    else if (key === 'marks') m = this._marks();
    else m = this._solid(key, DEFS[key] ?? DEFS.dark);
    this.cache.set(key, m);
    return m;
  }

  _solid(key, d) {
    const m = new THREE.MeshStandardMaterial({
      color: d.color,
      roughness: d.roughness,
      metalness: d.metalness,
      side: d.side ?? THREE.FrontSide,
    });
    m.name = `gun-${key}`;
    m.defines = { ...m.defines, USE_COLOR: '' };
    const edge = { value: d.edge };
    const kind = { value: new THREE.Vector2(d.kind ?? PLAIN, d.amount ?? 1) };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uEdge = edge;
      sh.uniforms.uKind = kind;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPart;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = position * 1000.0;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${PATTERN}`)
        .replace('#include <color_fragment>', SURFACE)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness + gunRough - wear * 0.14 + vColor.g * 0.12, 0.1, 1.0 );')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * ( 1.0 - gunBare * 0.85 );')
        .replace('#include <normal_fragment_maps>', BUMP);
    };
    m.customProgramCacheKey = () => 'gun-solid';
    return m;
  }

  _glass() {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 0.17, 0.09),
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    m.name = 'gun-glass';
    return m;
  }

  /** What the owner painted and scratched on each gun, one row per gun. */
  _marks() {
    const W = 512;
    const H = 128;
    const rows = [
      ['THISTLE', '#e6dcc0', 7],
      ['RATTLE', '#e6dcc0', 12],
      ['OLD DOOR', '#e2cfa4', 4],
      ['WHISPER', '#e6dcc0', 9],
      ['NAIL', '#e6dcc0', 3],
    ];
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H * rows.length;
    const g = c.getContext('2d');
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    rows.forEach(([name, ink, tally], i) => {
      const y = i * H;
      g.fillStyle = ink;
      g.strokeStyle = ink;
      // letters set by hand: none of them quite level
      g.font = '700 62px "Stardos Stencil", "Courier New", monospace';
      let x = 10;
      for (const ch of name) {
        g.save();
        g.translate(x, y + 66 + rnd() * 5);
        g.rotate((rnd() - 0.5) * 0.09);
        g.globalAlpha = 0.72 + rnd() * 0.25;
        g.fillText(ch, 0, 0);
        x += g.measureText(ch).width + 2;
        g.restore();
      }
      // one scratch for every machine
      g.lineWidth = 4;
      g.lineCap = 'round';
      for (let k = 0; k < tally; k++) {
        const five = k % 5 === 4;
        const tx = 14 + Math.floor(k / 5) * 78 + (k % 5) * 14;
        g.beginPath();
        if (five) {
          g.moveTo(tx - 64, y + 108);
          g.lineTo(tx + 2, y + 84);
        } else {
          g.moveTo(tx + rnd() * 3, y + 82 + rnd() * 3);
          g.lineTo(tx + rnd() * 4, y + 112 + rnd() * 4);
        }
        g.stroke();
      }
      // worn away in spots
      g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 130; k++) {
        g.globalAlpha = 0.5 + rnd() * 0.5;
        g.beginPath();
        g.ellipse(rnd() * W, y + rnd() * H, 1 + rnd() * 5, 1 + rnd() * 2.4, rnd() * 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    });
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.name = 'gun-marks';
    return m;
  }

  _basic(key, make) {
    let m = this.cache.get(key);
    if (!m) {
      m = make();
      m.name = key;
      this.cache.set(key, m);
    }
    return m;
  }

  reticleOutline(opacity = 0.8) {
    return this._basic(`reticle-outline:${opacity}`, () =>
      new THREE.MeshBasicMaterial({ color: 0x0a0804, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
  }

  reticle(color = 0xffb03a, intensity = 4) {
    return this._basic(`reticle:${color}:${intensity}`, () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(intensity),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      })
    );
  }

  dispose() {
    for (const m of this.cache.values()) m.dispose();
    this.cache.clear();
  }
}
