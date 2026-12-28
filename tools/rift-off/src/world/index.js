import * as THREE from 'three';
import { Assembler } from './builder.js';
import { WorldMaterials } from './materials.js';
import { Life } from './life.js';
import { Garden } from './flora.js';
import { WIND } from './wind.js';
import { coverAt, growth } from './cover.js';
import {
  MapBuilder,
  FOOTPRINTS,
  SPAWNS,
  PICKUPS,
  HALF,
  groundY,
  isOpen,
} from './map.js';

/**
 * WORLD: a city block nature has taken back.
 *
 *   map.js        the level itself, placed piece by piece
 *   cover.js      where grass grows and where it hides you
 *   flora.js      blades, leaves, ivy, trees and the grass field
 *   wind.js       the breeze everything bends in
 *   materials.js  leaf shading, soil and puddles, posters
 *   palette.js    tints of the shared material library
 *   life.js       pollen, falling leaves, birds
 *   builder.js    merges everything into a few dozen draws and builds collision
 *   util.js       geometry toolkit
 *
 * PUBLIC API: `const world = ctx.get('world')`
 *   world.bounds, world.spawnPoints, world.spawn(i)
 *   world.pickups       [{ position, kind }]
 *   world.groundHeight(x, z), world.isOpen(x, z)
 *   world.coverAt(x, z) 0 in the open, 1 deep in tall grass
 *   world.press(i, x, z, radius, depth)   body `i` flattens the grass
 *   world.gust(k)       a breath of wind: a wave starts, something falls
 *   world.settleLights()
 */

/** Tufts of grass per tier, and how many joints a blade has. */
const GRASS = { phone: [0.22, 2], low: [0.36, 2], medium: [0.7, 3], high: [1, 3], ultra: [1.25, 3] };

/**
 * Black "ballast" lights keep the number of visible point lights constant, so
 * walking past a lamp never recompiles a shader. Every slot costs a little on
 * every lit pixel, so the low tiers carry fewer.
 */
const LIGHT_SLOTS = { low: 7, medium: 10, high: 12, ultra: 12 };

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

    const [density, seg] = GRASS[ctx.config.tier] ?? GRASS[ctx.config.quality] ?? GRASS.medium;
    const map = new MapBuilder(A, rng, { density: ctx.config.quality === 'low' ? 0.4 : 1, rich: ctx.config.quality === 'high' || ctx.config.quality === 'ultra' });
    map.build();
    this._addLights(A, map.lights);
    A.finalize(this.root, physics);
    A.releaseCache();
    this.garden = new Garden(this.root, rng, groundY, { density, seg });
    this.life = new Life(ctx, this.root, rng);

    // -------------------------------------------------------------- queries --
    this._v = new THREE.Vector3();
    this._inv = new THREE.Matrix4().copy(A.xform).invert();
    this.buildings = FOOTPRINTS.map((spec) => ({ spec, roofY: spec.hall ? 4.2 : 24, floorY: [0] }));
    this.spawnPoints = SPAWNS.map(([x, z, yaw, tag]) => ({
      position: new THREE.Vector3(x, groundY(x, z), z),
      yaw,
      tag,
    }));
    this.pickups = PICKUPS.map(([x, z, kind]) => ({ position: new THREE.Vector3(x, groundY(x, z), z), kind }));
    this.bounds = new THREE.Box3(new THREE.Vector3(-HALF, -2, -HALF), new THREE.Vector3(HALF, 26, HALF));
    this.stats = A.stats;

    this._applyMood();
    this._offMood = ctx.events.on('sky:changed', () => this._applyMood());

    const ms = performance.now() - t0;
    console.info(
      `[world] built in ${ms.toFixed(0)}ms, ${(A.stats.staticTris / 1000).toFixed(0)}k tris, ` +
        `${A.stats.drawCalls} draws, ${(this.garden.count / 1000).toFixed(0)}k tufts, ${(A.stats.collideTris / 1000).toFixed(1)}k collision tris`
    );
  }

  _applyMood() {
    const mood = this.ctx.peek('sky')?.mood;
    if (!mood) return;
    this.wetness.value = mood.wet;
    this.life.setMood(mood);
    this._breeze = mood.wind ?? 1;
  }

  // ----------------------------------------------------------------- lights --
  /** Daylight does nearly all the work. These few fill the rooms and corners. */
  _addLights(A, list) {
    this.lamps = [];
    for (const e of list) {
      A.light(e.light, { range: e.range, priority: e.priority });
      this.lamps.push(e);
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

    this._kick = Math.max(0, (this._kick ?? 0) - dt * 0.35);
    const w = WIND.owWind.value;
    w.x = (w.x + dt * (1 + this._kick * 0.8)) % 3600;
    w.y = (this._breeze ?? 1) * (1 + this._kick * 1.4);
    this.garden.update(ctx.camera);
    this.life.update(dt, ctx);
  }

  /** Something big happened: a wave starts, a machine comes down. */
  gust(k = 1) {
    this._kick = Math.max(this._kick ?? 0, k);
  }

  /** Body `i` stands in the grass. Radius 0 lifts it again. */
  press(i, x, z, radius, depth = 0.6) {
    WIND.owPush.value[i]?.set(x, z, radius, depth);
  }

  coverAt(x, z) {
    return coverAt(x, z);
  }

  /** What grows here: { d density, h height, tall }. A shared object. */
  growthAt(x, z) {
    return growth(x, z);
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
    this.life?.dispose();
    this.garden?.dispose();
    this.custom?.dispose();
    this.A?.dispose();
    this.root?.parent?.remove(this.root);
    for (const l of this._ballast ?? []) l.parent?.remove(l);
    this._ballast = null;
    this._pointLights = null;
    this.lamps = null;
  }
}

