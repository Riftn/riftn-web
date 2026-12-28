import * as THREE from 'three';

import { blit, hdrTarget, fullScreenGeometry, SKY_VERT } from './fullscreen.js';
import { MOODS, MOOD_ORDER, moodForHour } from './moods.js';
import { SKY_GLSL, DOME_VERT, DOME_FRAG, ENV_FRAG, HAZE_FRAG, SHAFT_BLUR, shaftFrag } from './shaders.js';
import { Rain } from './rain.js';

/**
 * SKY: the air over the ruins. One analytic shader draws the gradient, clouds,
 * stars and the far skyline. The same shader bakes the reflection probe, so
 * still water reflects the sky you see.
 *
 * The whole sky is one draw and the haze is one full-screen pass on every
 * quality level. From medium up the haze also carries sun shafts, marched
 * through the shadow map at a third of the resolution.
 *
 *   sky.setMood('gold' | 'mist' | 'dusk' | 'moon')
 *   sky.setTimeOfDay(hour)      picks the mood that fits the hour
 *   sky.pulse(strength)         light the clouds from inside (lightning)
 */
export class SkySystem {
  static id = 'sky';
  static deps = ['render', 'materials'];

  async init(ctx) {
    this.ctx = ctx;
    const r = ctx.get('render');
    this.render = r;
    this.renderer = r.renderer;

    this.uniforms = {
      uZenith: { value: new THREE.Vector3() },
      uMid: { value: new THREE.Vector3() },
      uHorizon: { value: new THREE.Vector3() },
      uCloud: { value: new THREE.Vector3() },
      uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
      uKeyCol: { value: new THREE.Vector3() },
      uFogCol: { value: new THREE.Vector3() },
      // x density, y 1/height falloff, z stars, w cloud cover
      uAir: { value: new THREE.Vector4(0.006, 1 / 26, 0, 0.5) },
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
    };

    const base = {
      uniforms: this.uniforms,
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      toneMapped: false,
      fog: false,
    };
    this.domeMaterial = new THREE.ShaderMaterial({
      ...base,
      name: 'sky-dome',
      vertexShader: DOME_VERT,
      fragmentShader: SKY_GLSL + DOME_FRAG,
      side: THREE.DoubleSide,
    });
    this.envMaterial = new THREE.ShaderMaterial({
      ...base,
      name: 'sky-env',
      vertexShader: SKY_VERT,
      fragmentShader: SKY_GLSL + ENV_FRAG,
    });

    this.mesh = new THREE.Mesh(fullScreenGeometry(), this.domeMaterial);
    this.mesh.name = 'sky-dome';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10000;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.userData.owNoPrepass = true;
    this.mesh.userData.owNoShadow = true;
    const u = this.uniforms;
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      u.uInvProj.value.copy(camera.projectionMatrixInverse);
      u.uCamWorld.value.copy(camera.matrixWorld);
    };
    ctx.scene.add(this.mesh);
    ctx.scene.background = null;

    this.keyLight = new THREE.DirectionalLight(0xffffff, 3);
    this.keyLight.name = 'sky-key';
    this.keyLight.castShadow = false;
    ctx.scene.add(this.keyLight, this.keyLight.target);
    r.addLight(this.keyLight, { range: 1e9, priority: 10 });
    this.sunLight = this.keyLight;

    this.envEquirect = hdrTarget(256, 128, { name: 'sky-equirect' });
    this.envEquirect.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this._pmremTarget = null;
    this.envMap = null;

    this.haze = new Haze(this.uniforms, r, ctx.config.q.volumetrics);
    this._unregister = r.registerPass(this.haze);
    this.rain = new Rain(ctx);

    this.sunDirection = new THREE.Vector3(0, 1, 0);
    this.moonDirection = new THREE.Vector3(0, -1, 0);
    this.ambientColor = new THREE.Color();
    this.indirectScale = 14;
    this.exposureBias = 0;
    this._flash = 0;
    this._nextBolt = 6;
    this.rng = ctx.rng.fork();

    const name =
      MOODS[ctx.config.mood] ? ctx.config.mood
      : Number.isFinite(ctx.config.hour) ? moodForHour(ctx.config.hour)
      : MOOD_ORDER[0];
    this.setMood(name);
  }

  get sunAltitude() {
    return Math.asin(this.sunDirection.y) * (this.moodName === 'moon' ? -1 : 1);
  }
  get timeOfDay() {
    return this.hour ?? 18;
  }

  setMood(name) {
    const m = MOODS[name] ?? MOODS.gold;
    this.moodName = MOODS[name] ? name : 'gold';
    this.mood = m;
    const u = this.uniforms;
    u.uZenith.value.fromArray(m.zenith);
    u.uMid.value.fromArray(m.mid);
    u.uHorizon.value.fromArray(m.horizon);
    u.uCloud.value.fromArray(m.cloud);
    this.haze.strength = m.shafts ?? 0;
    u.uFogCol.value.fromArray(m.fog);
    u.uAir.value.set(m.fogDensity, 1 / 26, m.stars, m.clouds);
    u.uKeyDir.value.fromArray(m.key.dir).normalize();
    u.uKeyCol.value.fromArray(m.key.color).multiplyScalar(m.key.intensity);
    this.sunDirection.copy(u.uKeyDir.value);

    const l = this.keyLight;
    l.color.setRGB(...m.key.color);
    l.intensity = m.key.intensity;
    l.position.copy(u.uKeyDir.value).multiplyScalar(600);
    l.target.position.set(0, 0, 0);
    l.updateMatrixWorld(true);
    l.target.updateMatrixWorld(true);

    const a = 0.15 * m.ambientLevel;
    this.ambientColor.setRGB(m.ambient[0] * a, m.ambient[1] * a, m.ambient[2] * a);
    this.render.setFixedExposure?.(m.exposure);
    this.rain.setAmount(m.rain);
    this._bakeEnv();
    this.ctx.events.emit('sky:changed', { mood: this.moodName, sunDir: this.sunDirection });
    return this;
  }

  setTimeOfDay(hour) {
    this.hour = ((hour % 24) + 24) % 24;
    const name = moodForHour(this.hour);
    if (name !== this.moodName) this.setMood(name);
    return this;
  }

  /** Sheet lightning. */
  pulse(k = 1) {
    this._flash = Math.max(this._flash, k);
  }

  cloudShadowAt() {
    return 1;
  }

  update(dt, ctx) {
    const u = this.uniforms;
    u.uTime.value = ctx.time.elapsed;
    if (this.mood.rain > 0.4) {
      this._nextBolt -= dt;
      if (this._nextBolt <= 0) {
        this._nextBolt = 7 + this.rng.float() * 13;
        this.pulse(0.8 + this.rng.float() * 0.6);
        ctx.events.emit('sky:lightning', { delay: 0.6 + this.rng.float() * 1.8 });
      }
    }
    // Two-stage decay with a flicker, so a flash reads as electricity.
    this._flash = Math.max(0, this._flash - dt * (this._flash > 0.5 ? 3.2 : 0.9));
    const f = this._flash * (0.75 + 0.25 * Math.sin(ctx.time.elapsed * 71));
    u.uPulse.value = f;
    this.keyLight.intensity = this.mood.key.intensity * (1 + f * 0.35);
    this.rain.update(dt, ctx);
  }

  lateUpdate(dt, ctx) {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    this.uniforms.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
  }

  _bakeEnv() {
    blit(this.renderer, this.envMaterial, this.envEquirect);
    this._pmremTarget = this.pmrem.fromEquirectangular(this.envEquirect.texture, this._pmremTarget);
    this._pmremTarget.texture.name = 'sky-env';
    this.envMap = this._pmremTarget.texture;
    this.render.setEnvMap(this.envMap);
    this.renderer.setRenderTarget(null);
    this.ctx.events.emit('sky:env', { envMap: this.envMap, sunDir: this.sunDirection });
  }

  dispose() {
    this._unregister?.();
    this.haze.dispose();
    this.rain.dispose();
    this.ctx.scene.remove(this.mesh, this.keyLight, this.keyLight.target);
    this.domeMaterial.dispose();
    this.envMaterial.dispose();
    this.envEquirect.dispose();
    this._pmremTarget?.dispose();
    this.pmrem.dispose();
    this.render.removeLight?.(this.keyLight);
    this.keyLight.dispose();
  }
}

/** Height haze that takes its colour from the sky, and the sun shafts in it. */
class Haze {
  constructor(shared, render, shafts) {
    this.order = -10;
    this.enabled = true;
    this.strength = 1;
    this.uniforms = { ...shared, tColor: { value: null }, tDepth: { value: null }, tShaft: { value: null }, uShaft: { value: 0 } };
    const pass = (name, uniforms, fragmentShader) =>
      new THREE.ShaderMaterial({ name, uniforms, vertexShader: SKY_VERT, fragmentShader, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.material = pass('sky-haze', this.uniforms, HAZE_FRAG);
    const csm = render.csm;
    if (!shafts || !csm?.enabled) return;
    this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false }));
    this.march = pass(
      'sky-shafts',
      { ...shared, tDepth: this.uniforms.tDepth, owCsmMaps: csm.uniforms.owCsmMaps, owCsmMatrix: csm.uniforms.owCsmMatrix, owCsmSplit: csm.uniforms.owCsmSplit, uFrame: { value: 0 } },
      shaftFrag(csm.cascades, 22)
    );
    this.blur = pass('sky-shaft-blur', { tColor: { value: null }, uStep: { value: new THREE.Vector2() } }, SHAFT_BLUR);
  }
  render(renderer, input, target, r) {
    const u = this.uniforms;
    u.tColor.value = input;
    u.tDepth.value = r.depthTexture;
    u.uShaft.value = 0;
    if (this.march && this.strength > 0) {
      const w = Math.max(1, Math.round(target.width / 3));
      const h = Math.max(1, Math.round(target.height / 3));
      const [a, b] = this.rt;
      if (a.width !== w || a.height !== h) for (const t of this.rt) t.setSize(w, h);
      this.march.uniforms.uFrame.value = r.frame % 8;
      blit(renderer, this.march, a);
      const bu = this.blur.uniforms;
      bu.tColor.value = a.texture;
      bu.uStep.value.set(1 / w, 0);
      blit(renderer, this.blur, b);
      bu.tColor.value = b.texture;
      bu.uStep.value.set(0, 1 / h);
      blit(renderer, this.blur, a);
      u.tShaft.value = a.texture;
      u.uShaft.value = this.strength;
    }
    blit(renderer, this.material, target);
  }
  dispose() {
    this.material.dispose();
    this.march?.dispose();
    this.blur?.dispose();
    for (const t of this.rt ?? []) t.dispose();
  }
}

export { MOODS, MOOD_ORDER };
