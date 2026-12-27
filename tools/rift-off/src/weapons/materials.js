import * as THREE from 'three';

/**
 * Weapon and glove materials. Plain physically based materials with one small
 * addition: the baked vertex masks (edge wear, grime, occlusion) are mixed in,
 * so every bevel catches light and every gap goes dark without any textures.
 * Few programs, no texture baking, quick to compile.
 */

/** Share of the sky a shouldered weapon sees. */
export const ENV_OCCLUSION = 0.85;

const DEFS = {
  shell: { color: 0x8e97a7, roughness: 0.36, metalness: 0.15, edge: 0.55, coat: 0.5 },
  dark: { color: 0x1c2029, roughness: 0.42, metalness: 0.55, edge: 0.5 },
  metal: { color: 0x7c8593, roughness: 0.28, metalness: 0.95, edge: 0.4 },
  rubber: { color: 0x14161b, roughness: 0.85, metalness: 0, edge: 0.2 },
  accent: { color: 0x1ba8c4, roughness: 0.38, metalness: 0.2, edge: 0.5 },
  accent2: { color: 0x5b2a86, roughness: 0.3, metalness: 0.5, edge: 0.6 },
  hot: { color: 0xd5561f, roughness: 0.4, metalness: 0.15, edge: 0.6 },
  glove: { color: 0x23272f, roughness: 0.78, metalness: 0, edge: 0.55 },
  glove_pad: { color: 0xa3abb9, roughness: 0.4, metalness: 0.12, edge: 0.5 },
  sleeve: { color: 0x181b22, roughness: 0.7, metalness: 0.05, edge: 0.4 },
  cavity: { color: 0x050608, roughness: 1, metalness: 0, edge: 0 },
  optic_tube: { color: 0x0a0c10, roughness: 0.9, metalness: 0, edge: 0, side: THREE.DoubleSide },
};

const GLOWS = {
  glow_cyan: [0.12, 0.85, 1],
  glow_magenta: [1, 0.12, 0.66],
  glow_amber: [1, 0.48, 0.08],
  glow_violet: [0.55, 0.25, 1],
  glow_lime: [0.42, 1, 0.24],
  glove_seam: [0.1, 0.62, 0.78],
};

export class WeaponMaterials {
  constructor(ctx) {
    this.ctx = ctx;
    this.lib = ctx.peek('materials');
    this.cache = new Map();
    /** 0..1 flash added to every light strip when the gun fires. */
    this.pulse = { value: 0 };
  }

  get(key) {
    let m = this.cache.get(key);
    if (m) return m;
    if (GLOWS[key]) m = this._glow(key);
    else if (key === 'glass') m = this._glass();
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
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uEdge = edge;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uEdge;')
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
          float wear = clamp( vColor.r, 0.0, 1.0 ) * uEdge;
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.075, wear );
          diffuseColor.rgb *= 1.0 - 0.5 * clamp( vColor.g, 0.0, 1.0 );
          diffuseColor.rgb *= 1.0 - 0.62 * clamp( vColor.b, 0.0, 1.0 );`
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( roughness - wear * 0.16 + vColor.g * 0.12, 0.08, 1.0 );');
    };
    m.customProgramCacheKey = () => 'gun-solid';
    return m;
  }

  _glow(key) {
    const c = GLOWS[key];
    const gain = key === 'glove_seam' ? 1.15 : 3.2;
    const m = new THREE.MeshBasicMaterial({ toneMapped: false });
    m.color.setRGB(c[0] * gain + 0.12, c[1] * gain + 0.12, c[2] * gain + 0.12);
    m.name = `gun-${key}`;
    const pulse = this.pulse;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uPulse = pulse;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uPulse;')
        .replace('#include <opaque_fragment>', 'outgoingLight *= 1.0 + uPulse * 2.5;\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'gun-glow';
    return m;
  }

  _glass() {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.05, 0.16, 0.2),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    m.name = 'gun-glass';
    return m;
  }

  /** Printed markings, one row per gun, drawn once on a small canvas. */
  _marks() {
    const W = 512;
    const H = 128;
    const rows = [
      ['NOVA', 'RFT-7  ION RIFLE', '#101623', '#12c8ea'],
      ['WASP', 'RFT-3  SWARM', '#f3e6ff', '#ff49b8'],
      ['BRUTE', 'RFT-12  BREACH', '#1a0d08', '#ffd08a'],
      ['LANCE', 'RFT-50  RAIL', '#101623', '#a06bff'],
      ['COMET', 'RFT-1', '#101623', '#5fd21f'],
    ];
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H * rows.length;
    const g = c.getContext('2d');
    rows.forEach(([name, serial, ink, hot], i) => {
      const y = i * H;
      g.fillStyle = ink;
      g.font = '900 72px "Arial Black", Arial, sans-serif';
      g.fillText(name, 6, y + 66, 330);
      g.font = '700 24px Arial, sans-serif';
      g.fillText(serial, 8, y + 100, 300);
      g.fillStyle = hot;
      g.fillRect(8, y + 110, 210, 7);
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.moveTo(360 + k * 28, y + 98);
        g.lineTo(374 + k * 28, y + 98);
        g.lineTo(400 + k * 28, y + 32);
        g.lineTo(386 + k * 28, y + 32);
        g.fill();
      }
    });
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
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
      new THREE.MeshBasicMaterial({ color: 0x02080a, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
  }

  reticle(color = 0x3ff0ff, intensity = 4) {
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
