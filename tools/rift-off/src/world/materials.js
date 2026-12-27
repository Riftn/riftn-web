import * as THREE from 'three';

/**
 * WORLD: the materials that make it a neon city.
 *
 *   facade_*   tower skins: a drawn tile of windows, with each room's light
 *              switched and tinted in the shader so no two floors repeat
 *   neon_*     tubes and strips, plain HDR colour that feeds the bloom
 *   signs      one atlas of shop signs
 *   screen_*   animated billboards
 *   glow       soft additive light pools: what neon does to a wet street
 *   portal     the live surface inside the rift gate
 *
 * Everything is drawn on canvases at boot. Nothing is downloaded.
 */

export const NEON = {
  neon_cyan: [0.12, 0.85, 1.0],
  neon_magenta: [1.0, 0.1, 0.62],
  neon_amber: [1.0, 0.5, 0.1],
  neon_violet: [0.5, 0.2, 1.0],
  neon_lime: [0.45, 1.0, 0.22],
  neon_red: [1.0, 0.08, 0.1],
  neon_white: [0.85, 0.93, 1.0],
};
const NEON_GAIN = 3.4;

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};

function texture(c, { srgb = true, repeat = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  return t;
}

// ----------------------------------------------------------------- facades --
/**
 * One tile is 4 bays by 4 storeys. Returns { map, emissive } where the emissive
 * red channel is the window glass and green is always-on trim.
 */
function drawFacade(style, rng, size) {
  const [a, g] = canvas(size, size);
  const [e, x] = canvas(size, size);
  const cell = size / 4;
  const S = style;
  g.fillStyle = S.wall;
  g.fillRect(0, 0, size, size);
  x.fillStyle = '#000';
  x.fillRect(0, 0, size, size);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const px = c * cell;
      const py = r * cell;
      // Panel joints: a dark gap with a light lip under it.
      const v = Math.floor(rng.float() * 10) - 5;
      g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) * 0.008})`;
      g.fillRect(px, py, cell, cell);
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(px, py, cell, cell * 0.022);
      g.fillRect(px, py, cell * 0.016, cell);
      g.fillStyle = 'rgba(255,255,255,.10)';
      g.fillRect(px, py + cell * 0.022, cell, cell * 0.012);

      const w = cell * S.w;
      const h = cell * S.h;
      const x0 = px + (cell - w) / 2;
      const y0 = py + cell * S.top;
      g.fillStyle = S.frame;
      g.fillRect(x0 - cell * 0.03, y0 - cell * 0.03, w + cell * 0.06, h + cell * 0.06);
      const gl = g.createLinearGradient(0, y0, 0, y0 + h);
      gl.addColorStop(0, S.glassTop);
      gl.addColorStop(1, S.glass);
      g.fillStyle = gl;
      g.fillRect(x0, y0, w, h);
      // The room behind: ceiling light, back wall falloff, blinds, furniture.
      const li = x.createLinearGradient(0, y0, 0, y0 + h);
      li.addColorStop(0, 'rgb(255,0,0)');
      li.addColorStop(0.35, 'rgb(150,0,0)');
      li.addColorStop(1, 'rgb(62,0,0)');
      x.fillStyle = li;
      x.fillRect(x0, y0, w, h);
      x.fillStyle = 'rgba(0,0,0,.78)';
      const kind = rng.float();
      if (kind < 0.35) {
        const drop = h * rng.range(0.2, 0.7);
        for (let b = 0; b < drop; b += cell * 0.026) x.fillRect(x0, y0 + b, w, cell * 0.012);
      } else if (kind < 0.7) {
        x.fillRect(x0 + w * rng.range(0.05, 0.6), y0 + h * rng.range(0.55, 0.75), w * rng.range(0.15, 0.35), h);
      }
      for (let m = 1; m < S.mullions; m++) {
        const mx = x0 + (w * m) / S.mullions - cell * 0.009;
        g.fillStyle = S.frame;
        g.fillRect(mx, y0, cell * 0.018, h);
        x.fillStyle = '#000';
        x.fillRect(mx, y0, cell * 0.018, h);
      }
      if (S.ledge) {
        g.fillStyle = 'rgba(255,255,255,.12)';
        g.fillRect(px, y0 + h + cell * 0.04, cell, cell * 0.03);
        g.fillStyle = 'rgba(0,0,0,.5)';
        g.fillRect(px, y0 + h + cell * 0.07, cell, cell * 0.05);
      }
      if (S.vent && rng.float() < S.vent) {
        const vx = px + cell * 0.03;
        g.fillStyle = 'rgba(0,0,0,.45)';
        for (let k = 0; k < 6; k++) g.fillRect(vx, py + cell * (0.84 + k * 0.022), cell * 0.3, cell * 0.01);
      }
    }
    if (S.band) {
      x.fillStyle = `rgb(0,${S.band},0)`;
      x.fillRect(0, r * cell + cell * 0.955, size, cell * 0.018);
    }
  }
  // Rain streaks and dirt, light enough to survive tiling.
  for (let i = 0; i < 90; i++) {
    const sx = rng.float() * size;
    const sy = rng.float() * size;
    const l = rng.range(0.05, 0.3) * size;
    const gr = g.createLinearGradient(0, sy, 0, sy + l);
    gr.addColorStop(0, 'rgba(0,0,0,.16)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(sx, sy, rng.range(1, 4), l);
  }
  return { map: a, emissive: e };
}

const FACADES = {
  facade_glass: { wall: '#1b2130', frame: '#0c0f16', glass: '#10202f', glassTop: '#2b4a63', w: 0.9, h: 0.72, top: 0.13, mullions: 3, band: 60, rough: 0.22, metal: 0.55, lit: 0.34 },
  facade_block: { wall: '#474e60', frame: '#1a1e29', glass: '#0d1520', glassTop: '#1f3040', w: 0.58, h: 0.5, top: 0.2, mullions: 2, ledge: true, vent: 0.5, band: 0, rough: 0.62, metal: 0.1, lit: 0.42 },
  facade_grid: { wall: '#2b2736', frame: '#121019', glass: '#141225', glassTop: '#322a52', w: 0.74, h: 0.6, top: 0.17, mullions: 1, ledge: true, band: 120, rough: 0.42, metal: 0.35, lit: 0.3 },
};

function facadeMaterial(name, S, rng, size, aniso) {
  const d = drawFacade(S, rng, size);
  const m = new THREE.MeshStandardMaterial({
    map: texture(d.map, { aniso }),
    emissiveMap: texture(d.emissive, { srgb: false, aniso }),
    emissive: 0xffffff,
    roughness: S.rough,
    metalness: S.metal,
    envMapIntensity: 1.5,
  });
  m.name = name;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
      vec4 win = texture2D( emissiveMap, vEmissiveMapUv );
      vec2 cell = floor( vEmissiveMapUv * 4.0 );
      float h0 = fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
      float h1 = fract( h0 * 91.17 );
      float h2 = fract( h0 * 317.3 );
      float on = step( ${(1 - S.lit).toFixed(2)}, h0 );
      vec3 tone = h1 < 0.5 ? vec3( 1.0, 0.56, 0.24 ) : h1 < 0.78 ? vec3( 0.35, 0.72, 1.0 ) : h1 < 0.9 ? vec3( 1.0, 0.16, 0.55 ) : vec3( 0.5, 0.3, 1.0 );
      totalEmissiveRadiance = tone * ( win.r * on * ( 0.35 + 1.5 * h2 * h2 ) ) + vec3( 0.12, 0.6, 0.9 ) * win.g * 1.3;
      `
    );
  };
  m.customProgramCacheKey = () => name;
  return m;
}

// ------------------------------------------------------------------- signs --
/** [text, colour, style]. Horizontal signs are 4:1, vertical ones 1:4. */
const H_SIGNS = [
  ['RIFTN', '#22e6ff', 'solid'],
  ['NOODLE BAR', '#ff4d9d', 'tube'],
  ['ARCADE', '#ffb02e', 'tube'],
  ['OPEN 24H', '#7dff5a', 'box'],
  ['VOLT CITY', '#a06bff', 'tube'],
  ['RAMEN', '#ff5a3c', 'box'],
  ['SECTOR 07', '#e9f4ff', 'stencil'],
  ['HOTEL ZERO', '#22e6ff', 'tube'],
  ['REPAIRS', '#ffb02e', 'stencil'],
  ['PULSE CLUB', '#ff2bd0', 'solid'],
  ['NO ENTRY', '#ff3340', 'box'],
  ['METRO', '#5ab0ff', 'solid'],
];
const V_SIGNS = [
  ['HOTEL', '#ff2bd0'],
  ['RIFTN', '#22e6ff'],
  ['TOKYO', '#ffb02e'],
  ['CLUB', '#a06bff'],
  ['SUSHI', '#ff5a3c'],
  ['PIXEL', '#7dff5a'],
  ['NEON', '#ff4d9d'],
  ['DREAM', '#5ab0ff'],
];
const FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';

function drawSigns(size) {
  const [c, g] = canvas(size, size);
  const k = size / 1024;
  g.scale(k, k);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 1024);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const glowText = (t, x, y, col, px, style, maxW) => {
    g.font = `${style === 'stencil' ? '900' : 'italic 900'} ${px}px ${FONT}`;
    g.shadowColor = col;
    g.shadowBlur = 16 * k;
    if (style === 'tube') {
      g.lineWidth = 7;
      g.strokeStyle = col;
      g.strokeText(t, x, y, maxW);
      g.shadowBlur = 0;
      g.lineWidth = 2;
      g.strokeStyle = '#fff';
      g.strokeText(t, x, y, maxW);
    } else {
      g.fillStyle = style === 'box' ? '#05060a' : col;
      if (style === 'box') g.shadowBlur = 0;
      g.fillText(t, x, y, maxW);
    }
    g.shadowBlur = 0;
  };
  // Left half: 2 columns of 256 x 128 is too small, so 512 x 128 rows, 2 columns
  // across the top 768 px.
  H_SIGNS.forEach(([t, col, style], i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 128;
    g.save();
    g.beginPath();
    g.rect(x, y, 512, 128);
    g.clip();
    g.fillStyle = style === 'box' ? col : '#04050a';
    g.fillRect(x + 4, y + 4, 504, 120);
    if (style !== 'box') {
      g.strokeStyle = col;
      g.globalAlpha = 0.7;
      g.lineWidth = 4;
      g.strokeRect(x + 11, y + 11, 490, 106);
      g.globalAlpha = 1;
    }
    glowText(t, x + 256, y + 68, col, 84, style, 450);
    g.restore();
  });
  V_SIGNS.forEach(([t, col], i) => {
    const x = i * 128;
    g.save();
    g.beginPath();
    g.rect(x, 768, 128, 256);
    g.clip();
    g.fillStyle = '#04050a';
    g.fillRect(x + 3, 771, 122, 250);
    g.strokeStyle = col;
    g.lineWidth = 4;
    g.strokeRect(x + 8, 776, 112, 240);
    const step = 226 / t.length;
    for (let n = 0; n < t.length; n++) glowText(t[n], x + 64, 785 + step * (n + 0.5), col, Math.min(58, step * 1.12), i % 2 ? 'solid' : 'tube', 100);
    g.restore();
  });
  return c;
}

export const SIGNS = {
  H: H_SIGNS.length,
  V: V_SIGNS.length,
  /** uv rect [u0, v0, u1, v1] of a sign in the atlas. */
  h: (i) => {
    i %= H_SIGNS.length;
    const x = (i % 2) * 0.5;
    const y = 1 - Math.floor(i / 2) * 0.125;
    return [x, y - 0.125, x + 0.5, y];
  },
  v: (i) => {
    i %= V_SIGNS.length;
    return [i * 0.125, 0, (i + 1) * 0.125, 0.25];
  },
  hColor: (i) => new THREE.Color(H_SIGNS[i % H_SIGNS.length][1]),
  vColor: (i) => new THREE.Color(V_SIGNS[i % V_SIGNS.length][1]),
};

// ------------------------------------------------------------- shop fronts --
/** Four lit interiors in a 2x2 atlas: a bar, an arcade, a clinic, a workshop. */
function drawShops(rng) {
  const [c, g] = canvas(1024, 512);
  const looks = [
    ['#ff8a3c', '#401408', '#ffd9a0'],
    ['#7a2bff', '#0c0530', '#38f0ff'],
    ['#4fd8ff', '#06222e', '#eafcff'],
    ['#ff3d8a', '#2a0418', '#ffc1dd'],
  ];
  looks.forEach(([a, b, hi], i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 256;
    g.save();
    g.beginPath();
    g.rect(x, y, 512, 256);
    g.clip();
    // back wall in one-point perspective
    const gr = g.createRadialGradient(x + 256, y + 110, 10, x + 256, y + 120, 330);
    gr.addColorStop(0, a);
    gr.addColorStop(1, b);
    g.fillStyle = gr;
    g.fillRect(x, y, 512, 256);
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.beginPath();
    g.moveTo(x, y + 256);
    g.lineTo(x + 110, y + 185);
    g.lineTo(x + 402, y + 185);
    g.lineTo(x + 512, y + 256);
    g.fill();
    // ceiling lights
    g.fillStyle = hi;
    for (let k = 0; k < 4; k++) g.fillRect(x + 90 + k * 90, y + 14 + (k % 2) * 6, 58, 7);
    // shelves or cabinets with things on them
    for (let s = 0; s < 3; s++) {
      const sy = y + 62 + s * 36;
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(x + 115, sy + 22, 282, 5);
      for (let k = 0; k < 17; k++) {
        g.fillStyle = `hsl(${Math.floor(rng.float() * 360)},80%,${Math.floor(rng.range(35, 72))}%)`;
        const h = rng.range(8, 21);
        g.fillRect(x + 120 + k * 16.2, sy + 22 - h, rng.range(6, 13), h);
      }
    }
    // counter, stools and a couple of people in silhouette
    g.fillStyle = 'rgba(8,8,14,.92)';
    g.fillRect(x + 40, y + 186, 330, 70);
    g.fillStyle = hi;
    g.fillRect(x + 40, y + 184, 330, 4);
    g.fillStyle = 'rgba(6,6,12,.95)';
    for (let k = 0; k < 2 + (i % 2); k++) {
      const hx = x + 90 + k * 120 + rng.range(-14, 14);
      g.beginPath();
      g.arc(hx, y + 134, 12, 0, 7);
      g.fill();
      g.fillRect(hx - 19, y + 146, 38, 60);
    }
    g.restore();
  });
  return c;
}

// ---------------------------------------------------------------- screens ---
function drawPosters() {
  const [c, g] = canvas(1536, 512);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const bg = (i, a, b) => {
    const gr = g.createLinearGradient(i * 512, 0, i * 512 + 512, 512);
    gr.addColorStop(0, a);
    gr.addColorStop(1, b);
    g.fillStyle = gr;
    g.fillRect(i * 512, 0, 512, 512);
  };
  bg(0, '#06121f', '#0a4a63');
  g.strokeStyle = 'rgba(40,230,255,.35)';
  g.lineWidth = 3;
  for (let k = 0; k < 9; k++) {
    g.beginPath();
    g.arc(256, 225, 40 + k * 26, 0.4 * k, 0.4 * k + 4.2);
    g.stroke();
  }
  g.fillStyle = '#eafcff';
  g.font = `italic 900 128px ${FONT}`;
  g.fillText('RIFTN', 256, 232, 470);
  g.font = `700 34px ${FONT}`;
  g.fillStyle = '#22e6ff';
  g.fillText('PLAY. WATCH. OWN IT.', 256, 430, 460);

  bg(1, '#2a0220', '#ff2b7a');
  g.fillStyle = '#120009';
  g.beginPath();
  g.moveTo(512, 512);
  g.lineTo(700, 120);
  g.lineTo(1024, 320);
  g.lineTo(1024, 512);
  g.fill();
  g.fillStyle = '#fff';
  g.font = `italic 900 150px ${FONT}`;
  g.fillText('RIFT', 740, 150, 420);
  g.fillText('OFF', 800, 288, 420);
  g.font = `700 32px ${FONT}`;
  g.fillStyle = '#ffd1e6';
  g.fillText('LAST ONE STANDING', 768, 430, 460);

  bg(2, '#101400', '#7bbd0a');
  g.fillStyle = '#eaffb0';
  g.save();
  g.translate(1280, 190);
  g.rotate(-0.12);
  g.fillRect(-52, -120, 104, 240);
  g.fillStyle = '#121a00';
  g.fillRect(-52, -60, 104, 120);
  g.fillStyle = '#c8ff2e';
  g.font = `italic 900 58px ${FONT}`;
  g.fillText('VOLT', 0, 0, 96);
  g.restore();
  g.fillStyle = '#fff';
  g.font = `italic 900 66px ${FONT}`;
  g.fillText('STAY WIRED', 1280, 420, 460);
  return c;
}

const SCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

export class WorldMaterials {
  constructor(ctx, rng) {
    const low = ctx.config.quality === 'low';
    const aniso = Math.min(8, ctx.config.q.anisotropy);
    this.time = { value: 0 };
    this.power = { value: 1 };
    this.map = new Map();
    const size = low ? 512 : 1024;

    for (const [name, S] of Object.entries(FACADES)) {
      this.map.set(name, facadeMaterial(name, S, rng, size, aniso));
    }
    for (const [name, c] of Object.entries(NEON)) {
      const m = new THREE.MeshBasicMaterial({ toneMapped: false });
      m.color.setRGB(c[0] * NEON_GAIN, c[1] * NEON_GAIN, c[2] * NEON_GAIN);
      // A little white in the core: a tube is hottest in the middle.
      m.color.r += 0.35;
      m.color.g += 0.35;
      m.color.b += 0.35;
      m.name = name;
      this.map.set(name, m);
    }

    const signs = new THREE.MeshBasicMaterial({ map: texture(drawSigns(low ? 1024 : 2048), { repeat: false, aniso }), toneMapped: false });
    signs.color.setScalar(2.5);
    signs.name = 'signs';
    this.map.set('signs', signs);

    const shops = new THREE.MeshBasicMaterial({ map: texture(drawShops(rng), { repeat: false, aniso }), toneMapped: false });
    shops.color.setScalar(1.15);
    shops.name = 'shops';
    this.map.set('shops', shops);

    const [gc, gg] = canvas(128, 128);
    const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const v = Math.round(255 * Math.pow(1 - t, 2.4));
      gr.addColorStop(t, `rgb(${v},${v},${v})`);
    }
    gg.fillStyle = gr;
    gg.fillRect(0, 0, 128, 128);
    const glow = new THREE.MeshBasicMaterial({
      map: texture(gc, { srgb: false, repeat: false }),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    glow.name = 'glow';
    this.map.set('glow', glow);

    const poster = texture(drawPosters(), { repeat: false, aniso });
    const screen = new THREE.ShaderMaterial({
      name: 'screen',
      uniforms: { tMap: { value: poster }, uTime: this.time },
      vertexShader: SCREEN_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform float uTime; varying vec2 vUv;
        float h( float n ) { return fract( sin( n ) * 43758.5453 ); }
        void main() {
          float panel = floor( vUv.x );
          vec2 p = vec2( fract( vUv.x ), vUv.y );
          float t = uTime * 0.12 + panel * 0.33;
          float idx = mod( floor( t ) + panel, 3.0 );
          float sw = fract( t );
          float glitch = step( 0.965, sw ) + step( sw, 0.02 );
          float row = floor( p.y * 24.0 );
          p.x += glitch * ( h( row + floor( uTime * 20.0 ) ) - 0.5 ) * 0.35;
          vec2 q = vec2( ( idx + clamp( p.x, 0.003, 0.997 ) ) / 3.0, p.y );
          vec3 c;
          c.r = texture2D( tMap, q + vec2( 0.0012 + glitch * 0.01, 0.0 ) ).r;
          c.g = texture2D( tMap, q ).g;
          c.b = texture2D( tMap, q - vec2( 0.0012 + glitch * 0.01, 0.0 ) ).b;
          float fw = fwidth( p.y * 140.0 );
          float scan = mix( 0.72 + 0.28 * sin( p.y * 880.0 ), 0.72, clamp( fw, 0.0, 1.0 ) );
          float roll = 1.0 + 0.16 * smoothstep( 0.1, 0.0, abs( fract( p.y + uTime * 0.13 ) - 0.5 ) );
          gl_FragColor = vec4( c * scan * roll * 2.3, 1.0 );
        }`,
    });
    this.map.set('screen', screen);

    const portal = new THREE.ShaderMaterial({
      name: 'portal',
      uniforms: { uTime: this.time, uA: { value: new THREE.Vector3(0.2, 0.85, 1) }, uB: { value: new THREE.Vector3(1, 0.2, 0.75) }, uPower: this.power },
      vertexShader: SCREEN_VERT,
      side: THREE.DoubleSide,
      fragmentShader: /* glsl */ `
        uniform float uTime, uPower; uniform vec3 uA, uB; varying vec2 vUv;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length( p );
          float a = atan( p.y, p.x );
          float tw = a + 2.6 * r - uTime * 0.7;
          vec2 q = vec2( cos( tw ), sin( tw ) ) * ( 1.5 + r * 2.4 );
          float f = n( q * 1.7 + uTime * 0.2 ) * 0.6 + n( q * 4.1 - uTime * 0.5 ) * 0.3 + n( q * 9.0 ) * 0.1;
          float arms = pow( 0.5 + 0.5 * sin( tw * 3.0 + f * 5.0 ), 3.0 );
          vec3 c = mix( uB * 0.35, uA, smoothstep( 0.35, 0.85, f ) );
          c += uB * arms * 0.8;
          c += vec3( 1.0 ) * exp( -r * r * 9.0 ) * 1.6;
          c += ( uA * 2.2 + 0.6 ) * smoothstep( 0.82, 1.0, r );
          c *= 1.25 * uPower;
          gl_FragColor = vec4( c, 1.0 );
        }`,
    });
    this.map.set('portal', portal);
  }

  setMood(mood) {
    const p = this.map.get('portal').uniforms;
    p.uA.value.fromArray(mood.rift);
    p.uB.value.fromArray(mood.riftEdge);
  }

  dispose() {
    for (const m of this.map.values()) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.uniforms?.tMap?.value?.dispose();
      m.dispose();
    }
    this.map.clear();
  }
}

/**
 * Standing water on a library material: puddles in the low spots go mirror
 * smooth and dark, everything around them stays damp.
 */
export function makeWet(mat, amount, wetness) {
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (sh, r) {
    prev?.call(this, sh, r);
    sh.uniforms.uWet = wetness;
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWet;
        float wH( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5453 ); }
        float wN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( wH( i ), wH( i + vec2( 1, 0 ) ), f.x ), mix( wH( i + vec2( 0, 1 ) ), wH( i + vec2( 1, 1 ) ), f.x ), f.y ); }`
      )
      .replace(
        '#include <lights_physical_fragment>',
        `{
          vec2 wp = vOwWPos.xz;
          float n = wN( wp * 0.33 ) * 0.62 + wN( wp * 1.1 + 9.0 ) * 0.28 + wN( wp * 3.7 ) * 0.1;
          float w = uWet * ${amount.toFixed(2)};
          float puddle = smoothstep( 0.74 - 0.22 * w, 0.82 - 0.22 * w, n ) * step( 0.5, vOwWNrm.y );
          diffuseColor.rgb *= mix( 1.0, 0.62, w * 0.8 );
          diffuseColor.rgb *= mix( 1.0, 0.45, puddle );
          roughnessFactor = mix( roughnessFactor * mix( 1.0, 0.62, w ), 0.09, puddle );
          normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), puddle * 0.96 ) );
        }
        #include <lights_physical_fragment>`
      );
  };
  mat.customProgramCacheKey = function () {
    return `wet${amount}` + (key ? key.call(this) : '');
  };
  return mat;
}
