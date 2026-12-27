import * as THREE from 'three';

/**
 * Everything in the city that moves on its own: the monorail, lanes of flying
 * cars between the towers, and embers falling out of the tear. All of it is
 * decoration, so none of it has collision and none of it casts a shadow.
 */
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

export class Traffic {
  constructor(ctx, root, custom, map, rng) {
    this.root = root;
    this.owned = [];
    const low = ctx.config.quality === 'low';

    // --- monorail: five cars, one draw for the shells, one for the windows ---
    this.railZ = -90;
    this.railWait = 0;
    const shell = new THREE.BoxGeometry(2.3, 2.3, 10.4);
    const glass = new THREE.BoxGeometry(2.36, 0.72, 9.6);
    const strip = new THREE.BoxGeometry(2.4, 0.07, 10.2);
    const white = new THREE.MeshStandardMaterial({ color: 0xbfc6d2, roughness: 0.28, metalness: 0.6 });
    white.name = 'train';
    this.train = [
      this._inst(shell, white, 5, 'train_shell'),
      this._inst(glass, custom.map.get('neon_white'), 5, 'train_glass'),
      this._inst(strip, custom.map.get('neon_magenta'), 5, 'train_strip'),
    ];
    this.owned.push(shell, glass, strip, white);
    this.railX = map.railX;
    this.railY = map.railY + 2.05;

    // --- flying cars -------------------------------------------------------
    const n = low ? 22 : 46;
    this.cars = [];
    const body = new THREE.BoxGeometry(3.6, 0.7, 1.5);
    const head = new THREE.BoxGeometry(0.2, 0.2, 1.3);
    head.translate(1.85, 0, 0);
    const tail = new THREE.BoxGeometry(0.2, 0.16, 1.4);
    tail.translate(-1.85, 0, 0);
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1f2b, roughness: 0.35, metalness: 0.7 });
    dark.name = 'flyer';
    this.flyers = [
      this._inst(body, dark, n, 'flyer_body'),
      this._inst(head, custom.map.get('neon_white'), n, 'flyer_head'),
      this._inst(tail, custom.map.get('neon_red'), n, 'flyer_tail'),
    ];
    this.owned.push(body, head, tail, dark);
    for (let i = 0; i < n; i++) {
      const ew = rng.float() < 0.5;
      const dir = rng.float() < 0.5 ? 1 : -1;
      this.cars.push({
        ew,
        dir,
        lane: (ew ? rng.range(-7, 7) : rng.range(1, 8)) + (rng.float() < 0.45 ? (rng.float() < 0.5 ? -1 : 1) * 62 : 0),
        y: 19 + Math.floor(rng.float() * 5) * 6 + rng.range(-1, 1),
        t: rng.range(-180, 180),
        v: rng.range(16, 34),
      });
    }

    // --- embers off the tear ----------------------------------------------
    const count = low ? 260 : 700;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rng.float();
      pos[i * 3 + 1] = rng.float();
      pos[i * 3 + 2] = rng.float();
      seed[i] = rng.float();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const portal = custom.map.get('portal').uniforms;
    this.emberMat = new THREE.ShaderMaterial({
      name: 'embers',
      uniforms: { uTime: custom.time, uA: portal.uA, uB: portal.uB, uCam: { value: new THREE.Vector3() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform vec3 uCam; varying float vA; varying float vS;
        void main() {
          float B = 44.0;
          vec3 p = position * B;
          p.y += uTime * ( 0.25 + seed * 0.5 );
          p.x += sin( uTime * 0.3 + seed * 40.0 ) * 1.4 + uTime * 0.35;
          p.z += cos( uTime * 0.26 + seed * 70.0 ) * 1.4;
          p = mod( p - uCam + B * 0.5, B ) - B * 0.5 + uCam;
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          float d = -mv.z;
          vS = seed;
          vA = smoothstep( 0.8, 3.0, d ) * ( 1.0 - smoothstep( 12.0, 22.0, d ) ) * ( 0.5 + 0.5 * sin( uTime * ( 2.0 + seed * 5.0 ) + seed * 90.0 ) ) * smoothstep( 0.0, 0.6, p.y );
          gl_PointSize = clamp( ( 18.0 + 22.0 * seed ) / max( d, 0.5 ), 1.0, 9.0 );
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uA, uB; varying float vA; varying float vS;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float a = smoothstep( 0.5, 0.0, length( q ) );
          gl_FragColor = vec4( mix( uA, uB, step( 0.55, vS ) ) * a * vA * 2.2, 1.0 );
        }`,
    });
    this.embers = new THREE.Points(g, this.emberMat);
    this.embers.frustumCulled = false;
    this.embers.renderOrder = 30;
    this.embers.userData.owNoPrepass = true;
    this.embers.userData.owNoShadow = true;
    root.add(this.embers);
    this.owned.push(g, this.emberMat);
  }

  _inst(geo, mat, n, name) {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = name;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    m.userData.owNoShadow = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(m);
    return m;
  }

  update(dt, ctx) {
    this.emberMat.uniforms.uCam.value.setFromMatrixPosition(ctx.camera.matrixWorld);

    if (this.railWait > 0) this.railWait -= dt;
    else {
      this.railZ += dt * 27;
      if (this.railZ > 150) {
        this.railZ = -150;
        this.railWait = 11;
      }
    }
    _q.identity();
    for (let i = 0; i < 5; i++) {
      _p.set(this.railX, this.railY, this.railZ - i * 10.9);
      _m.compose(_p, _q, _s);
      this.train[0].setMatrixAt(i, _m);
      this.train[2].setMatrixAt(i, _m.setPosition(_p.x, _p.y - 0.72, _p.z));
      this.train[1].setMatrixAt(i, _m.setPosition(_p.x, _p.y + 0.35, _p.z));
    }
    for (const m of this.train) m.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      c.t += c.v * c.dir * dt;
      if (c.t > 190) c.t = -190;
      else if (c.t < -190) c.t = 190;
      if (c.ew) _p.set(c.t, c.y, c.lane);
      else _p.set(c.lane, c.y, c.t);
      _q.setFromAxisAngle(UP, c.ew ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      _m.compose(_p, _q, _s);
      for (let k = 0; k < 3; k++) this.flyers[k].setMatrixAt(i, _m);
    }
    for (const m of this.flyers) m.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const o of this.owned) o.dispose();
  }
}
