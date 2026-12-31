import * as THREE from 'three';

/**
 * Rain: one instanced draw of thin streaks in a box that follows the camera.
 * All movement is in the vertex shader; the processor only moves one uniform.
 */
const BOX = 26;

export class Rain {
  constructor(ctx) {
    this.ctx = ctx;
    const n = ctx.config.quality === 'low' ? 900 : 2400;
    this.count = n;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seeds = new Float32Array(n * 4);
    const rng = ctx.rng.fork();
    for (let i = 0; i < seeds.length; i++) seeds[i] = rng.float();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = 0;
    this.uniforms = {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uCol: { value: new THREE.Vector3(0.5, 0.62, 0.75) },
    };
    this.material = new THREE.ShaderMaterial({
      name: 'rain',
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 seed;
        uniform float uTime;
        uniform vec3 uCam;
        varying float vA;
        void main() {
          float B = ${BOX.toFixed(1)};
          float fall = 17.0 + seed.w * 7.0;
          vec3 p = seed.xyz * B;
          p.y -= uTime * fall;
          p.x += uTime * 1.6;
          p = mod( p - uCam + B * 0.5, B ) - B * 0.5 + uCam;
          vec3 side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), cameraPosition - p + 1e-4 ) );
          p += side * position.x * 0.0065;
          p += vec3( -0.09, 1.0, 0.0 ) * position.y * ( 0.4 + seed.w * 0.4 );
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          float d = -mv.z;
          vA = smoothstep( 0.4, 1.6, d ) * ( 1.0 - smoothstep( B * 0.3, B * 0.5, d ) ) * ( 1.0 - position.y * 0.7 );
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCol;
        varying float vA;
        void main() { gl_FragColor = vec4( uCol * vA * 0.26, 1.0 ); }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'rain';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
    this.mesh.userData.owNoPrepass = true;
    this.mesh.userData.owNoShadow = true;
    this.mesh.visible = false;
    ctx.scene.add(this.mesh);
  }

  setAmount(k) {
    this.mesh.geometry.instanceCount = Math.floor(this.count * k);
    this.mesh.visible = k > 0;
  }

  update(dt, ctx) {
    if (!this.mesh.visible) return;
    this.uniforms.uTime.value = ctx.time.elapsed % 600;
    this.uniforms.uCam.value.setFromMatrixPosition(ctx.camera.matrixWorld);
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
