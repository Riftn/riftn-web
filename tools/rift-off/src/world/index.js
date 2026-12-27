import * as THREE from 'three';
import { Assembler } from './builder.js';
import { WorldMaterials } from './materials.js';
import { Traffic } from './traffic.js';
import {
  MapBuilder,
  FOOTPRINTS,
  SPAWNS,
  JUMP_PADS,
  PORTAL,
  PORTAL_EXITS,
  PICKUPS,
  HALF,
  groundY,
  isOpen,
} from './map.js';

/**
 * WORLD: Sector 07, a neon city block around an open rift.
 *
 *   map.js        the level itself, placed piece by piece
 *   materials.js  facades, neon, signs, screens, wet ground, the gate
 *   palette.js    tints of the shared material library
 *   traffic.js    monorail, flying cars, drifting embers
 *   builder.js    merges everything into a few dozen draws and builds collision
 *   util.js       geometry toolkit
 *
 * PUBLIC API: `const world = ctx.get('world')`
 *   world.bounds, world.spawnPoints, world.spawn(i)
 *   world.jumpPads      [{ position, velocity }]
 *   world.portal        { position, radius, exits:[{position,yaw}] }
 *   world.pickups       [{ position, kind }]
 *   world.groundHeight(x, z), world.isOpen(x, z)
 *   world.settleLights()
 */

/**
 * Black "ballast" lights keep the number of visible point lights constant, so
 * walking past a lamp never recompiles a shader. Every slot costs a little on
 * every lit pixel, so the low tiers carry fewer.
 */
const LIGHT_SLOTS = { low: 9, medium: 13, high: 16, ultra: 16 };

export class WorldSystem {
  static id = 'world';
  static deps = ['materials', 'physics', 'sky'];

  async init(ctx) {
    this.ctx = ctx;
    this.rng = ctx.rng.fork();
    const rng = this.rng;
    const materials = ctx.get('materials');
    const physics = ctx.peek('physics');
    const render = ctx.peek('render');
    this.lightSlots = LIGHT_SLOTS[ctx.config.quality] ?? 13;

    this.root = new THREE.Group();
    this.root.name = 'world';
    this.root.matrixAutoUpdate = false;
    ctx.scene.add(this.root);
    materials.setGroundLevel?.(0);

    const t0 = performance.now();
    this.custom = new WorldMaterials(ctx, rng);
    this.wetness = { value: 0.6 };
    const A = new Assembler({ materials, rng, render, custom: this.custom, wetness: this.wetness });
    this.A = A;

    const map = new MapBuilder(A, rng);
    map.build();
    this._addLights(A, map.lights);
    A.finalize(this.root, physics);
    A.releaseCache();
    this.traffic = new Traffic(ctx, this.root, this.custom, map, rng);

    // -------------------------------------------------------------- queries --
    this._v = new THREE.Vector3();
    this._inv = new THREE.Matrix4().copy(A.xform).invert();
    this.buildings = FOOTPRINTS.map((spec) => ({ spec, roofY: spec.hall ? 4.2 : 30, floorY: [0] }));
    this.spawnPoints = SPAWNS.map(([x, z, yaw, tag]) => ({
      position: new THREE.Vector3(x, groundY(x, z), z),
      yaw,
      tag,
    }));
    this.jumpPads = JUMP_PADS.map(([x, z, vx, vy, vz]) => ({
      position: new THREE.Vector3(x, groundY(x, z), z),
      velocity: new THREE.Vector3(vx, vy, vz),
    }));
    this.portal = {
      position: new THREE.Vector3(PORTAL.x, PORTAL.y, PORTAL.z),
      radius: PORTAL.r,
      exits: PORTAL_EXITS.map(([x, y, z, yaw]) => ({ position: new THREE.Vector3(x, y, z), yaw })),
    };
    this.pickups = PICKUPS.map(([x, z, kind]) => ({ position: new THREE.Vector3(x, groundY(x, z), z), kind }));
    this.bounds = new THREE.Box3(new THREE.Vector3(-HALF, -2, -HALF), new THREE.Vector3(HALF, 26, HALF));
    this.stats = A.stats;

    this._applyMood();
    this._offMood = ctx.events.on('sky:changed', () => this._applyMood());

    const ms = performance.now() - t0;
    console.info(
      `[world] built in ${ms.toFixed(0)}ms, ${(A.stats.staticTris / 1000).toFixed(0)}k tris, ` +
        `${A.stats.drawCalls} draws, ${(A.stats.collideTris / 1000).toFixed(1)}k collision tris`
    );
  }

  _applyMood() {
    const mood = this.ctx.peek('sky')?.mood;
    if (!mood) return;
    this.wetness.value = mood.wet;
    this.custom.setMood(mood);
  }

  // ----------------------------------------------------------------- lights --
  /** Neon is painted light. These few real lamps are what falls on people. */
  _addLights(A, list) {
    this.lamps = [];
    for (const e of list) {
      A.light(e.light, { range: e.range, priority: e.priority });
      this.lamps.push(e);
      if (e.tag === 'gate') this.gateLight = e.light;
    }
    this._addBallast();
  }

  /** See LIGHT_SLOTS. */
  _addBallast() {
    this._ballast = [];
    for (let i = 0; i < this.lightSlots + 4; i++) {
      const l = new THREE.PointLight(0x000000, 0, 0.01, 2);
      l.name = `world_light_ballast_${i}`;
      l.castShadow = false;
      l.visible = false;
      l.userData.owBallast = true;
      // Far under the terrain, so even the distance-attenuation term is 0.
      l.position.set(0, -1000, 0);
      this.root.add(l);
      this._ballast.push(l);
    }
    /** Point lights in the scene that are NOT ballast; refreshed periodically. */
    this._pointLights = [];
    this._pointLightsFrame = -1e9;
    this._lightTarget = this.lightSlots;
    this._lightRanges = new Map(); // light -> the cull radius `render` gave it
    this._camPos = new THREE.Vector3();
    this._collectPointLight = (o) => {
      if (o.isPointLight === true && o.userData.owBallast !== true) this._pointLights.push(o);
    };
  }

  /**
   * Top the visible point-light count up to a fixed target. Runs in lateUpdate,
   * after every subsystem has finished moving lights and the camera, and before
   * `render` draws — so the count Three sees is the same every frame.
   *
   * The count has to be PREDICTED rather than read off `light.visible`, because
   * `render._cullLights()` runs inside `render.render()` — i.e. after this. Using
   * last frame's flags is right on 99% of frames and off by one on exactly the
   * frames where a light crosses its cull radius, which are exactly the frames
   * that used to stall. So mirror the renderer's own test here. Getting the
   * prediction wrong can only cost a permutation, never a pixel: the ballast
   * lights are black, and a black light is a no-op however many are lit.
   */
  _stabiliseLightCount(ctx) {
    const list = this._pointLights;
    if (!list) return;
    const render = this._render ?? (this._render = ctx.peek('render'));
    // The set of point lights in the scene only changes when a subsystem builds
    // or frees a pool, so rescanning every frame is pure waste. Every 90 frames
    // is often enough to catch a pool that appears after boot.
    if (ctx.time.frame - this._pointLightsFrame >= 90) {
      this._pointLightsFrame = ctx.time.frame;
      list.length = 0;
      ctx.scene.traverse(this._collectPointLight);
      this._lightRanges.clear();
      for (const e of render?.lights ?? []) {
        if (e.light?.isPointLight === true) this._lightRanges.set(e.light, e.range);
      }
    }

    ctx.camera.getWorldPosition(this._camPos);
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      const range = this._lightRanges.get(l);
      if (range === undefined) {
        // Not registered for distance culling: its owner drives `visible`.
        if (l.visible === true) n++;
        continue;
      }
      // The renderer's test, verbatim: fade = 1 - smoothstep(d, .75r, 1.15r),
      // light.visible = fade > 0.002.
      const d = l.position.distanceTo(this._camPos);
      if (1 - THREE.MathUtils.smoothstep(d, range * 0.75, range * 1.15) > 0.002) n++;
    }

    // A subsystem can always out-run the pool; adopting the higher count costs
    // one compile, once, instead of one per crossing.
    if (n > this._lightTarget) this._lightTarget = n;
    const want = this._lightTarget - n;
    const pool = this._ballast;
    for (let i = 0; i < pool.length; i++) {
      const v = i < want;
      if (pool[i].visible !== v) pool[i].visible = v;
    }
  }

  // ---------------------------------------------------------------- runtime --
  update(dt, ctx) {
    // Distance LOD for the scatter clouds: one bounding-sphere test per batch.
    this.A?.updateLod(ctx.camera);

    const t = ctx.time.elapsed;
    this.custom.time.value = t % 3600;
    this._kick = Math.max(0, (this._kick ?? 0) - dt * 1.6);
    this.custom.power.value = 1 + this._kick * 1.5;
    this.traffic.update(dt, ctx);
  }

  /** The gate surges: a wave starts, or someone comes through. */
  surge(k = 1) {
    this._kick = Math.max(this._kick ?? 0, k);
    this.ctx.peek('sky')?.pulse?.(k * 0.7);
  }

  lateUpdate(dt, ctx) {
    this._stabiliseLightCount(ctx);
  }

  /** Show the number of lamps the frame loop will use, for core/warm.js. */
  settleLights() {
    this._stabiliseLightCount(this.ctx);
  }

  // ---------------------------------------------------------------- queries --
  spawn(i = 0) {
    const n = this.spawnPoints.length;
    return this.spawnPoints[((i % n) + n) % n];
  }

  levelToWorld(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyMatrix4(this.A.xform);
  }

  worldToLevel(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).applyMatrix4(this._inv);
  }

  /** Analytic floor height. Physics owns the exact answer; this is a hint. */
  groundHeight(x, z) {
    const p = this.worldToLevel(x, 0, z, this._v);
    return groundY(p.x, p.z);
  }

  /** True where a character can stand outdoors (street, pavement, alley). */
  isOpen(x, z, margin = 0.4) {
    const p = this.worldToLevel(x, 0, z, this._v);
    return isOpen(p.x, p.z, margin);
  }

  dispose() {
    this._offMood?.();
    this.traffic?.dispose();
    this.custom?.dispose();
    this.A?.dispose();
    this.root?.parent?.remove(this.root);
    for (const l of this._ballast ?? []) l.parent?.remove(l);
    this._ballast = null;
    this._pointLights = null;
    this.lamps = null;
  }
}

