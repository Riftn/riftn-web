import * as THREE from 'three';
import { WIND } from './wind.js';

/**
 * LIFE: what moves when nobody does. Pollen in the light, leaves coming down,
 * and a flock that goes up when somebody fires a gun. All of it is decoration:
 * no collision, no shadows, three draws.
 */
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

const BOX = /* glsl */ `
  vec3 wrap( vec3 p, float B ) { return mod( p - uCam + B * 0.5, B ) - B * 0.5 + uCam; }`;

export class Life {
  constructor(ctx, root, rng) {
    this.owned = [];
    const low = ctx.config.quality === 'low';
    this.cam = { value: new THREE.Vector3() };
    this.light = { value: new THREE.Vector3(1, 0.8, 0.5) };
    this.glow = { value: 1 };
    const u = { owWind: WIND.owWind, uCam: this.cam, uLight: this.light, uGlow: this.glow };
    const seeds = (n) => {
      const a = new Float32Array(n * 4);
      for (let i = 0; i < a.length; i++) a[i] = rng.float();
      return a;
    };
    const add = (mesh, order) => {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.renderOrder = order;
      mesh.userData.owNoPrepass = true;
      mesh.userData.owNoShadow = true;
      root.add(mesh);
      this.owned.push(mesh.geometry, mesh.material);
      return mesh;
    };

    // --- pollen -------------------------------------------------------------
    const g = new THREE.BufferGeometry();
    const n = low ? 220 : 620;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds(n), 4));
    add(new THREE.Points(g, new THREE.ShaderMaterial({
      name: 'pollen',
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 seed; uniform vec4 owWind; uniform vec3 uCam; varying float vA; ${BOX}
        void main() {
          float t = owWind.x;
          vec3 p = seed.xyz * 30.0;
          p.xz += owWind.zw * t * ( 0.18 + seed.w * 0.25 );
          p.x += sin( t * 0.4 + seed.w * 40.0 ) * 0.9;
          p.y += sin( t * 0.31 + seed.w * 70.0 ) * 0.7;
          p = wrap( p, 30.0 );
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          float d = - mv.z;
          vA = smoothstep( 0.5, 2.0, d ) * ( 1.0 - smoothstep( 9.0, 15.0, d ) ) * ( 0.55 + 0.45 * sin( t * ( 1.0 + seed.w * 2.0 ) + seed.w * 90.0 ) );
          gl_PointSize = clamp( ( 9.0 + 12.0 * seed.w ) / max( d, 0.5 ), 1.2, 7.0 );
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; uniform float uGlow; varying float vA;
        void main() {
          float a = smoothstep( 0.5, 0.05, length( gl_PointCoord - 0.5 ) );
          gl_FragColor = vec4( uLight * a * vA * 0.55 * uGlow, 1.0 );
        }`,
    })), 30);

    // --- falling leaves -----------------------------------------------------
    const lg = new THREE.InstancedBufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, 0.06, -0.24, 0.5, 0, 0, 0, 0.06, 0.24], 3));
    lg.setIndex([0, 1, 2, 0, 2, 3]);
    const nl = low ? 40 : 110;
    lg.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds(nl), 4));
    lg.instanceCount = nl;
    add(new THREE.Mesh(lg, new THREE.ShaderMaterial({
      name: 'falling',
      uniforms: u,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 seed; uniform vec4 owWind; uniform vec3 uCam; varying vec3 vC; ${BOX}
        void main() {
          float t = owWind.x + seed.w * 60.0;
          vec3 o = seed.xyz * 34.0;
          o.y -= t * ( 0.55 + seed.w * 0.5 );
          o.xz += owWind.zw * t * 0.7 + vec2( sin( t * 1.3 ), cos( t * 1.1 ) ) * 0.5;
          o = wrap( o, 34.0 );
          float a = t * ( 1.5 + seed.x * 2.0 ), b = t * ( 1.1 + seed.y );
          vec3 p = position * ( 0.07 + seed.z * 0.06 );
          p.xy = mat2( cos( a ), sin( a ), - sin( a ), cos( a ) ) * p.xy;
          p.yz = mat2( cos( b ), sin( b ), - sin( b ), cos( b ) ) * p.yz;
          float near = smoothstep( 0.8, 2.2, distance( o, uCam ) ) * step( 0.1, o.y );
          vC = mix( vec3( 0.10, 0.17, 0.03 ), vec3( 0.42, 0.26, 0.05 ), step( 0.5, seed.x ) * seed.y ) * ( 0.8 + 0.4 * sin( a ) );
          gl_Position = projectionMatrix * viewMatrix * vec4( o + p * near, 1.0 );
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; varying vec3 vC;
        void main() { gl_FragColor = vec4( vC * uLight * 2.2, 1.0 ); }`,
    })), 0);

    // --- the flock ----------------------------------------------------------
    const bg = new THREE.BufferGeometry();
    // body, then two wings whose tips (x beyond 0.05) the shader beats
    bg.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.22, -0.045, 0, 0, 0.045, 0, 0, 0, 0, -0.24,
      -0.04, 0, 0.07, -0.04, 0, -0.08, -0.46, 0, -0.03,
      0.04, 0, 0.07, 0.04, 0, -0.08, 0.46, 0, -0.03,
    ], 3));
    bg.setIndex([0, 1, 2, 1, 3, 2, 4, 6, 5, 7, 8, 9]);
    const nb = low ? 12 : 26;
    bg.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds(nb), 4));
    this.birds = add(new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({
      name: 'birds',
      uniforms: u,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 seed; uniform vec4 owWind; varying float vD;
        void main() {
          vec3 p = position;
          float beat = sin( owWind.x * ( 9.0 + seed.x * 4.0 ) + seed.y * 6.3 );
          beat *= smoothstep( -0.4, 0.5, sin( owWind.x * 0.7 + seed.z * 6.3 ) );
          p.y += abs( p.x ) * ( 0.25 + beat * 0.95 );
          vec4 mv = viewMatrix * instanceMatrix * vec4( p, 1.0 );
          vD = - mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight; varying float vD;
        void main() { gl_FragColor = vec4( mix( vec3( 0.02, 0.02, 0.022 ), uLight * 0.28, clamp( vD * 0.006, 0.0, 0.7 ) ), 1.0 ); }`,
    }), nb), 0);
    this.birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.flock = Array.from({ length: nb }, () => ({ a: rng.float() * 6.28, r: rng.range(11, 34), y: rng.range(17, 32), v: rng.range(0.14, 0.24), p: rng.float() * 6.28, f: 0 }));
    this.fear = 0;
    this._off = ctx.events.on('weapon:fire', () => {
      this.fear = Math.min(1, this.fear + 0.25);
    });
  }

  setMood(m) {
    const k = Math.max(0.12, Math.min(1, m.key.intensity / 6));
    this.light.value.set(m.key.color[0] * k, m.key.color[1] * k, m.key.color[2] * k);
    this.glow.value = m.pollen ?? 1;
    this.birds.visible = m.birds !== false;
  }

  update(dt, ctx) {
    this.cam.value.setFromMatrixPosition(ctx.camera.matrixWorld);
    this.fear = Math.max(0, this.fear - dt * 0.12);
    if (!this.birds.visible) return;
    const t = ctx.time.elapsed;
    for (let i = 0; i < this.flock.length; i++) {
      const b = this.flock[i];
      b.f += (this.fear - b.f) * Math.min(1, dt * (0.6 + (i % 5) * 0.2));
      b.a += dt * b.v * (1 + b.f * 1.6);
      const r = b.r * (1 + b.f * 0.6);
      _p.set(Math.cos(b.a) * r, b.y + b.f * 14 + Math.sin(t * 0.5 + b.p) * 1.6, Math.sin(b.a) * r);
      _q.setFromEuler(_e.set(0, -b.a, 0.35, 'YXZ'));
      _m.compose(_p, _q, _s.setScalar(0.85 + (i % 4) * 0.12));
      this.birds.setMatrixAt(i, _m);
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this._off?.();
    for (const o of this.owned) o.dispose();
  }
}
