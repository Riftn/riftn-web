import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Things the modes put into the world: home-made bombs, arrows that stay where
 * they land, supply boxes under a scrap of cloth, the smoke flare you have to
 * stand by, and the red line a Watcher draws before it fires. Real objects with
 * real shadows, built once and moved about, never allocated in play.
 */

const std = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/**
 * Two paints for everything that is welded together: one dull, one metal. The
 * colours move into the corners, so a box of twelve boards is one draw.
 */
const PAINT = [std(0xffffff, 0.86), std(0xffffff, 0.48, 0.82)];
for (const m of PAINT) {
  m.vertexColors = true;
  m.side = THREE.DoubleSide;
}

/** Join the solid parts directly inside `group`; what moves on its own is in `loose`. */
function weld(group, loose = []) {
  for (const paint of PAINT) {
    const parts = group.children.filter((o) => o.isMesh && !loose.includes(o) && o.material.isMeshStandardMaterial && !o.material.vertexColors && (o.material.metalness > 0.5) === (paint === PAINT[1]));
    if (!parts.length) continue;
    const geos = parts.map((o) => {
      o.updateMatrix();
      const g = o.geometry.clone().applyMatrix4(o.matrix);
      const n = g.attributes.position.count;
      const { r, g: gr, b } = o.material.color;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    });
    const m = new THREE.Mesh(mergeGeometries(geos, false), paint);
    m.castShadow = m.receiveShadow = true;
    group.remove(...parts);
    group.add(m);
    for (const g of geos) g.dispose();
  }
  return group;
}

const VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vH;
uniform float uTime;
void main() {
  vUv = uv; vH = position.y;
  vec3 p = position;
  p.x += sin( uTime * 0.5 + p.y * 0.35 ) * p.y * 0.09 + sin( uTime * 1.7 + p.y * 1.3 ) * p.y * 0.02;
  p.z += cos( uTime * 0.4 + p.y * 0.30 ) * p.y * 0.07;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  vN = normalize( normalMatrix * normal );
  vV = normalize( - mv.xyz );
  gl_Position = projectionMatrix * mv;
}`;

/** Coloured smoke climbing off a flare. */
const SMOKE = /* glsl */ `
uniform float uTime; uniform float uK; uniform vec3 uColor; uniform float uSeed;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vH;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 4375.5 ); }
float n( vec2 p ) {
  vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y );
}
void main() {
  float side = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.6 );
  vec2 p = vec2( vUv.x * 7.0 + uSeed, vH * 0.9 - uTime * ( 1.5 + uSeed * 0.05 ) );
  float t = n( p ) * 0.55 + n( p * 2.3 ) * 0.3 + n( p * 5.1 ) * 0.15;
  float a = smoothstep( 0.3, 0.75, t ) * side * smoothstep( 0.0, 0.05, vUv.y ) * pow( 1.0 - vUv.y, 1.3 );
  gl_FragColor = vec4( uColor * ( 0.55 + 0.6 * t ), a * uK );
}`;

const LINE = /* glsl */ `
uniform float uTime; uniform float uK; uniform vec3 uColor;
void main() { gl_FragColor = vec4( uColor * uK * ( 0.75 + 0.25 * sin( uTime * 47.0 ) ), 1.0 ); }`;

const FLAT = /* glsl */ `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

const ARROWS = 8;
const STAKES = 12;
/** Metres a second an arrow is drawn at. A little slow, so you can watch it go. */
const ARROW_SPEED = 150;

const _v = new THREE.Vector3();

export class Props {
  constructor(ctx) {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'game-props';
    ctx.scene.add(this.root);
    this.time = { value: 0 };
    this._owned = [];
    const own = (x) => (this._owned.push(x), x);
    const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const steel = own(std(0x5a5650, 0.5, 0.8));
    const rust = own(std(0x6e3b20, 0.85, 0.35));
    const wood = own(std(0x54422f, 0.9));
    const wood2 = own(std(0x3a2d20, 0.95));
    const tape = own(std(0xb9b09a, 0.7));
    const brass = own(std(0xb08a45, 0.35, 0.9));
    const cream = own(std(0xcfc6ab, 0.85));
    const red = own(std(0xa8281c, 0.8));
    const feather = own(std(0xd9d2bd, 0.9));
    feather.side = THREE.DoubleSide;

    // --- bombs: a capped pipe, taped, with a clock and a red light on it -----
    const pipe = own(new THREE.CylinderGeometry(0.034, 0.034, 0.2, 14));
    const cap = own(new THREE.CylinderGeometry(0.042, 0.042, 0.034, 8));
    const band = own(new THREE.CylinderGeometry(0.0365, 0.0365, 0.05, 14));
    const nail = own(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 5));
    const box = own(new THREE.BoxGeometry(0.045, 0.06, 0.03));
    const bead = own(new THREE.SphereGeometry(0.011, 10, 8));
    this.grenades = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      mesh(pipe, rust, g);
      mesh(cap, steel, g, 0, 0.1, 0);
      mesh(cap, steel, g, 0, -0.1, 0);
      mesh(band, tape, g, 0, 0.03, 0);
      mesh(band, tape, g, 0, -0.035, 0);
      for (let k = 0; k < 7; k++) {
        const a = 0.8 + k * 0.72;
        mesh(nail, steel, g, Math.cos(a) * 0.037, 0, Math.sin(a) * 0.037);
      }
      mesh(box, wood2, g, 0, 0, 0.045);
      const lamp = own(new THREE.MeshBasicMaterial({ color: 0xff2010, toneMapped: false }));
      const l = mesh(bead, lamp, g, 0, 0.016, 0.062);
      l.castShadow = false;
      g.userData.lamp = lamp;
      weld(g);
      g.visible = false;
      this.root.add(g);
      this.grenades.push(g);
    }

    // --- arrows --------------------------------------------------------------
    const shaft = own(new THREE.CylinderGeometry(0.0045, 0.0045, 0.62, 7).rotateX(Math.PI / 2).translate(0, 0, -0.31));
    const tip = own(new THREE.ConeGeometry(0.011, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0, 0.02));
    const vane = own(new THREE.PlaneGeometry(0.03, 0.1).rotateX(Math.PI / 2).translate(0.018, 0, -0.55));
    this.arrows = [];
    for (let i = 0; i < ARROWS; i++) {
      const g = new THREE.Group();
      mesh(shaft, wood, g);
      mesh(tip, steel, g);
      for (let k = 0; k < 3; k++) mesh(vane, k ? feather : red, g).rotation.z = (k * Math.PI * 2) / 3;
      weld(g);
      g.visible = false;
      this.root.add(g);
      this.arrows.push({ mesh: g, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, flight: 1, age: 1e9 });
    }

    // --- the flare: stick, sparks, smoke, and a ring of stakes with rags -----
    this.zone = new THREE.Group();
    this.zone.visible = false;
    this.root.add(this.zone);
    mesh(own(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 12)), red, this.zone, 0, 0.17, 0);
    this._flame = own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
    this.flame = mesh(own(new THREE.SphereGeometry(0.06, 12, 8)), this._flame, this.zone, 0, 0.38, 0);
    this.flame.castShadow = false;
    this.smoke = [];
    for (let i = 0; i < 3; i++) {
      const r = 0.34 + i * 0.4;
      const geo = own(new THREE.CylinderGeometry(r * 2.4, r * 0.28, 11 + i, 20, 22, true).translate(0, (11 + i) / 2 + 0.3, 0));
      const mat = own(new THREE.ShaderMaterial({
        vertexShader: VERT, fragmentShader: SMOKE, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: this.time, uK: { value: 0.5 }, uColor: { value: new THREE.Color(1, 1, 1) }, uSeed: { value: i * 13.7 } },
      }));
      const m = this._plain(mesh(geo, mat, this.zone));
      this.smoke.push(mat);
      m.renderOrder = 8 + i;
    }
    const stake = own(new THREE.CylinderGeometry(0.018, 0.024, 1.5, 6).translate(0, 0.75, 0));
    const rag = own(this._cloth(0.34, 0.26));
    this._rag = own(std(0xffffff, 0.95));
    this._rag.side = THREE.DoubleSide;
    this.stakes = [];
    for (let i = 0; i < STAKES; i++) {
      const g = new THREE.Group();
      mesh(stake, wood2, g).rotation.set(((i * 7) % 5) * 0.03 - 0.06, 0, ((i * 3) % 5) * 0.03 - 0.06);
      g.userData.rag = mesh(rag, this._rag, g, 0, 1.32, 0);
      this.zone.add(g);
      this.stakes.push(g);
    }

    // --- the line a Watcher draws --------------------------------------------
    const beam = own(new THREE.CylinderGeometry(0.008, 0.008, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5));
    this.beams = [];
    for (let i = 0; i < 4; i++) {
      const mat = own(new THREE.ShaderMaterial({
        vertexShader: FLAT, fragmentShader: LINE, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
        uniforms: { uTime: this.time, uK: { value: 1 }, uColor: { value: new THREE.Color(1, 0.06, 0.03) } },
      }));
      const m = this._plain(mesh(beam, mat, this.root));
      m.visible = false;
      this.beams.push(m);
    }
    this._beamCount = 0;

    // --- supplies: a wooden box on the ground, a rag on a stick over it ------
    this.pickups = [];
    const crate = own(new THREE.BoxGeometry(0.62, 0.05, 0.4));
    const long = own(new THREE.BoxGeometry(0.62, 0.26, 0.03));
    const short = own(new THREE.BoxGeometry(0.03, 0.26, 0.4));
    const lid = own(new THREE.BoxGeometry(0.64, 0.025, 0.42).translate(0, 0, 0.21));
    const round = own(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 10));
    const tin = own(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16));
    const roll = own(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 16).rotateZ(Math.PI / 2));
    const barA = own(new THREE.BoxGeometry(0.2, 0.07, 0.006));
    const barB = own(new THREE.BoxGeometry(0.07, 0.2, 0.006));
    const flag = own(this._cloth(0.42, 0.3));
    const pole = own(new THREE.CylinderGeometry(0.014, 0.018, 1.75, 6).translate(0, 0.87, 0));
    const clothHealth = own(std(0xd8d0ba, 0.95));
    const clothAmmo = own(std(0xc96a22, 0.95));
    clothHealth.side = clothAmmo.side = THREE.DoubleSide;
    for (const p of ctx.peek('world')?.pickups ?? []) {
      const health = p.kind === 'health';
      const g = new THREE.Group();
      mesh(crate, wood2, g, 0, 0.03, 0);
      mesh(long, wood, g, 0, 0.15, 0.19);
      mesh(long, wood, g, 0, 0.15, -0.19);
      mesh(short, wood, g, 0.3, 0.15, 0);
      mesh(short, wood, g, -0.3, 0.15, 0);
      const top = mesh(lid, wood, g, 0, 0.285, -0.21);
      const full = new THREE.Group();
      g.add(full);
      if (health) {
        mesh(barA, red, g, 0, 0.15, 0.207);
        mesh(barB, red, g, 0, 0.15, 0.207);
        for (let i = 0; i < 3; i++) mesh(roll, cream, full, -0.18 + i * 0.17, 0.13, 0.05);
        mesh(tin, steel, full, -0.12, 0.13, -0.1);
        mesh(tin, red, full, 0.1, 0.13, -0.1);
      } else for (let i = 0; i < 18; i++) mesh(round, brass, full, -0.24 + (i % 6) * 0.095, 0.15, -0.11 + Math.floor(i / 6) * 0.11);
      mesh(pole, wood2, g, 0.36, 0, -0.2);
      const cloth = mesh(flag, health ? clothHealth : clothAmmo, g, 0.36, 1.55, -0.2);
      weld(full);
      weld(g, [top, cloth]);
      const s = Math.sin(p.position.x * 12.9 + p.position.z * 78.2) * 43758.5;
      g.rotation.y = (s - Math.floor(s)) * Math.PI * 2;
      g.position.copy(p.position);
      this.root.add(g);
      this.pickups.push({ group: g, full, top, cloth, open: 1, kind: p.kind, x: p.position.x, y: p.position.y, z: p.position.z, wait: 0 });
    }
  }

  /** Draws light only: no shadow, no depth pass. */
  _plain(m) {
    m.castShadow = m.receiveShadow = false;
    m.userData.owNoShadow = true;
    m.userData.owNoPrepass = true;
    m.renderOrder = 8;
    return m;
  }

  /** A torn rag that hangs from its left edge. */
  _cloth(w, h) {
    const g = new THREE.PlaneGeometry(w, h, 6, 3).translate(w / 2, 0, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / w;
      p.setZ(i, Math.sin(u * 5) * 0.035 * u);
      p.setY(i, p.getY(i) * (1 - u * 0.25) - u * u * 0.1 + (u > 0.95 ? ((i * 7) % 3) * 0.02 : 0));
    }
    g.computeVertexNormals();
    return g;
  }

  setZone(pos, radius, color, k) {
    if (!pos) {
      this.zone.visible = false;
      return;
    }
    if (!this.zone.visible || this.zone.position.distanceToSquared(pos) > 0.01) {
      this.zone.position.copy(pos);
      const world = this.ctx.peek('world');
      this.stakes.forEach((g, i) => {
        const a = (i / STAKES) * Math.PI * 2;
        const x = Math.cos(a) * radius;
        const z = Math.sin(a) * radius;
        const y = (world?.groundHeight(pos.x + x, pos.z + z) ?? pos.y) - pos.y;
        g.position.set(x, y, z);
        g.visible = Math.abs(y) < 0.8;
        g.rotation.y = -a;
      });
    }
    this.zone.visible = true;
    this._rag.color.set(color);
    this._flame.color.set(color).multiplyScalar(5).addScalar(1.5);
    for (const m of this.smoke) {
      m.uniforms.uColor.value.set(color);
      m.uniforms.uK.value = k;
    }
  }

  /** An arrow that has left the string. */
  shoot(from, to) {
    let r = this.arrows[0];
    for (const c of this.arrows) if (c.age > r.age) r = c;
    r.from.copy(from);
    r.to.copy(to);
    r.t = 0;
    r.age = 0;
    r.flight = Math.max(0.03, from.distanceTo(to) / ARROW_SPEED);
    r.mesh.visible = true;
    r.mesh.position.copy(from);
    r.mesh.lookAt(to);
  }

  beginBeams() {
    this._beamCount = 0;
  }

  beam(from, to, k) {
    const m = this.beams[this._beamCount];
    if (!m) return;
    this._beamCount++;
    m.visible = true;
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(1, 1, from.distanceTo(to));
    m.material.uniforms.uK.value = k;
  }

  endBeams() {
    for (let i = this._beamCount; i < this.beams.length; i++) this.beams[i].visible = false;
  }

  /** `near(point)` says whether something that can move away stands there. */
  update(dt, now, near) {
    this.time.value = now;
    for (const a of this.arrows) {
      if (!a.mesh.visible) continue;
      a.age += dt;
      if (a.t < 1) {
        a.t = Math.min(1, a.t + dt / a.flight);
        a.mesh.position.lerpVectors(a.from, a.to, a.t);
        if (a.t >= 1) {
          // Sunk in a little, and only in what stays put.
          _v.set(0, 0, 1).applyQuaternion(a.mesh.quaternion);
          a.mesh.position.addScaledVector(_v, 0.05);
          if (a.from.distanceTo(a.to) > 115 || near?.(a.to)) a.mesh.visible = false;
        }
      } else if (a.age > 30) a.mesh.visible = false;
    }
    if (this.zone.visible) {
      this.flame.scale.setScalar(0.8 + 0.35 * Math.sin(now * 31) * Math.sin(now * 17.3));
      for (let i = 0; i < this.stakes.length; i++) this.stakes[i].userData.rag.rotation.y = Math.sin(now * 2.1 + i) * 0.35 + 0.6;
    }
    for (const p of this.pickups) {
      if (p.wait > 0) p.wait -= dt;
      const want = p.wait > 0 ? 0 : 1;
      if (p.open !== want) p.open += Math.sign(want - p.open) * Math.min(Math.abs(want - p.open), dt * 2.5);
      p.full.visible = p.open > 0.05;
      p.top.rotation.x = -1.9 * p.open;
      p.cloth.visible = p.open > 0.5;
      p.cloth.rotation.y = Math.sin(now * 1.7 + p.x) * 0.4;
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const o of this._owned) o.dispose();
  }
}
