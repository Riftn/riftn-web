import * as THREE from 'three';

/**
 * Things the modes put into the world: rift grenades and the pull they make,
 * the flash a unit arrives in, floating pickups, the zone column and the beam a
 * marksman warns you with. All of them are painted light: no shadows, no real
 * lamps, one small shader each, pooled and never allocated in play.
 */

const VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
void main() {
  vUv = uv; vP = position;
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  vN = normalize( normalMatrix * normal );
  vV = normalize( - mv.xyz );
  gl_Position = projectionMatrix * mv;
}`;

const glowMaterial = (frag, uniforms, o = {}) =>
  new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: `uniform float uTime; uniform float uK; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;\n${frag}`,
    uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uColor: { value: new THREE.Color(1, 1, 1) }, ...uniforms },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: o.side ?? THREE.FrontSide,
    toneMapped: false,
  });

/** A ball of rift light: hot rim, swirling inside. uK is its strength. */
const ORB = /* glsl */ `
void main() {
  float f = 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) );
  float swirl = 0.5 + 0.5 * sin( vP.y * 9.0 / max( 0.001, length( vP ) ) + atan( vP.z, vP.x ) * 3.0 + uTime * 9.0 );
  float a = pow( f, 2.2 ) * 2.4 + swirl * 0.32 + pow( 1.0 - f, 6.0 ) * 0.9;
  gl_FragColor = vec4( ( uColor + pow( f, 5.0 ) ) * a * uK, 1.0 );
}`;

/** An upright column that fades towards the top. */
const COLUMN = /* glsl */ `
void main() {
  float y = vUv.y;
  float bars = smoothstep( 0.44, 0.5, abs( fract( y * 9.0 - uTime * 0.5 ) - 0.5 ) );
  float a = pow( 1.0 - y, 2.6 ) * 0.5 + bars * pow( 1.0 - y, 2.0 ) * 0.3 + smoothstep( 0.03, 0.0, y ) * 1.6;
  gl_FragColor = vec4( uColor * a * uK, 1.0 );
}`;

const BEAM = /* glsl */ `
void main() {
  float a = 0.6 + 0.4 * sin( uTime * 60.0 );
  gl_FragColor = vec4( uColor * a * uK, 1.0 );
}`;

const PICKUP_LOOK = {
  health: { color: 0x3dff8a },
  ammo: { color: 0xffb02e },
};

function noShadow(o) {
  o.castShadow = false;
  o.receiveShadow = false;
  o.userData.owNoShadow = true;
  o.userData.owNoPrepass = true;
  o.renderOrder = 8;
  return o;
}

export class Props {
  constructor(ctx) {
    this.ctx = ctx;
    this.root = new THREE.Group();
    this.root.name = 'game-props';
    ctx.scene.add(this.root);
    this.time = { value: 0 };
    const sphere = new THREE.SphereGeometry(1, 28, 18);
    this._geo = [sphere];

    this.bursts = [];
    for (let i = 0; i < 10; i++) {
      const m = noShadow(new THREE.Mesh(sphere, glowMaterial(ORB)));
      m.material.uniforms.uTime = this.time;
      m.visible = false;
      this.root.add(m);
      this.bursts.push({ mesh: m, t: 1, life: 1, r0: 0, r1: 1, k: 1, mode: 'out' });
    }

    this.grenades = [];
    for (let i = 0; i < 4; i++) {
      const m = noShadow(new THREE.Mesh(sphere, glowMaterial(ORB)));
      m.material.uniforms.uTime = this.time;
      m.material.uniforms.uColor.value.set(0x35c8ff);
      m.material.uniforms.uK.value = 2.6;
      m.scale.setScalar(0.1);
      m.visible = false;
      this.root.add(m);
      this.grenades.push(m);
    }

    const column = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true);
    column.translate(0, 0.5, 0);
    this._geo.push(column);
    this.zone = noShadow(new THREE.Mesh(column, glowMaterial(COLUMN, {}, { side: THREE.DoubleSide })));
    this.zone.material.uniforms.uTime = this.time;
    this.zone.visible = false;
    this.root.add(this.zone);

    const beam = new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true);
    beam.rotateX(Math.PI / 2);
    beam.translate(0, 0, 0.5);
    this._geo.push(beam);
    this.beams = [];
    for (let i = 0; i < 4; i++) {
      const m = noShadow(new THREE.Mesh(beam, glowMaterial(BEAM)));
      m.material.uniforms.uTime = this.time;
      m.visible = false;
      this.root.add(m);
      this.beams.push(m);
    }
    this._beamCount = 0;
    this.trails = [];
    for (let i = 0; i < 4; i++) {
      const m = noShadow(new THREE.Mesh(beam, glowMaterial(BEAM)));
      m.material.uniforms.uTime = this.time;
      m.visible = false;
      this.root.add(m);
      this.trails.push({ mesh: m, t: 1 });
    }

    // Pickups: a lit symbol inside a thin shell.
    this.pickups = [];
    const plus = new THREE.BoxGeometry(0.3, 0.1, 0.1);
    const up = new THREE.BoxGeometry(0.1, 0.3, 0.1);
    const cell = new THREE.CapsuleGeometry(0.075, 0.2, 4, 12);
    this._geo.push(plus, up, cell);
    for (const p of ctx.peek('world')?.pickups ?? []) {
      const look = PICKUP_LOOK[p.kind] ?? PICKUP_LOOK.ammo;
      const g = new THREE.Group();
      const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.color).multiplyScalar(2.4), toneMapped: false });
      if (p.kind === 'health') g.add(noShadow(new THREE.Mesh(plus, core)), noShadow(new THREE.Mesh(up, core)));
      else for (const x of [-0.1, 0.1]) {
        const c = noShadow(new THREE.Mesh(cell, core));
        c.position.x = x;
        g.add(c);
      }
      const shell = noShadow(new THREE.Mesh(sphere, glowMaterial(ORB)));
      shell.material.uniforms.uTime = this.time;
      shell.material.uniforms.uColor.value.set(look.color);
      shell.material.uniforms.uK.value = 0.55;
      shell.scale.setScalar(0.42);
      g.add(shell);
      g.position.copy(p.position).setY(p.position.y + 0.95);
      this.root.add(g);
      this.pickups.push({ group: g, kind: p.kind, base: g.position.y, x: p.position.x, y: p.position.y, z: p.position.z, wait: 0 });
    }
  }

  /** A ball of light that grows ('out') or collapses ('in'). */
  burst(pos, { color = 0x9a5cff, from = 0.2, to = 2, life = 0.5, k = 1.4 } = {}) {
    let b = this.bursts[0];
    for (const c of this.bursts) {
      if (c.t >= 1) {
        b = c;
        break;
      }
      if (c.t > b.t) b = c;
    }
    b.t = 0;
    b.life = life;
    b.r0 = from;
    b.r1 = to;
    b.k = k;
    b.mesh.position.copy(pos);
    b.mesh.material.uniforms.uColor.value.set(color);
    b.mesh.visible = true;
    b.mesh.scale.setScalar(Math.max(0.01, from));
    return b;
  }

  setZone(pos, radius, color, k) {
    this.zone.visible = !!pos;
    if (!pos) return;
    this.zone.position.copy(pos);
    this.zone.scale.set(radius, 9, radius);
    this.zone.material.uniforms.uColor.value.set(color);
    this.zone.material.uniforms.uK.value = k;
  }

  /** The line a rail shot leaves in the air. */
  trail(from, to, color) {
    let r = this.trails[0];
    for (const c of this.trails) if (c.t > r.t) r = c;
    r.t = 0;
    r.mesh.visible = true;
    r.mesh.position.copy(from);
    r.mesh.lookAt(to);
    r.len = from.distanceTo(to);
    r.mesh.material.uniforms.uColor.value.set(color);
  }

  beginBeams() {
    this._beamCount = 0;
  }

  beam(from, to, color, k) {
    const m = this.beams[this._beamCount];
    if (!m) return;
    this._beamCount++;
    m.visible = true;
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(1, 1, from.distanceTo(to));
    m.material.uniforms.uColor.value.set(color);
    m.material.uniforms.uK.value = k;
  }

  endBeams() {
    for (let i = this._beamCount; i < this.beams.length; i++) this.beams[i].visible = false;
  }

  update(dt, now) {
    this.time.value = now;
    for (const b of this.bursts) {
      if (b.t >= 1) continue;
      b.t = Math.min(1, b.t + dt / b.life);
      const u = b.t;
      const e = b.r1 > b.r0 ? 1 - (1 - u) ** 3 : u * u;
      b.mesh.scale.setScalar(Math.max(0.01, b.r0 + (b.r1 - b.r0) * e));
      b.mesh.material.uniforms.uK.value = b.k * (b.r1 > b.r0 ? (1 - u) ** 1.5 : 0.35 + u * 1.2);
      if (b.t >= 1) b.mesh.visible = false;
    }
    for (const r of this.trails) {
      if (!r.mesh.visible) continue;
      r.t = Math.min(1, r.t + dt / 0.4);
      const w = 2.6 * (1 - r.t) ** 2 + 0.2;
      r.mesh.scale.set(w, w, r.len);
      r.mesh.material.uniforms.uK.value = 5 * (1 - r.t) ** 2;
      if (r.t >= 1) r.mesh.visible = false;
    }
    for (const p of this.pickups) {
      if (p.wait > 0) {
        p.wait -= dt;
        p.group.visible = false;
        continue;
      }
      p.group.visible = true;
      p.group.rotation.y = now * 1.6;
      p.group.position.y = p.base + Math.sin(now * 2 + p.x) * 0.07;
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((o) => o.material?.dispose?.());
    for (const g of this._geo) g.dispose();
  }
}
