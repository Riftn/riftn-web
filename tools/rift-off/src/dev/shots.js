import * as THREE from 'three';

/**
 * Named camera setups the screenshot harness can request. Each shot freezes
 * input, poses the camera, and optionally forces gameplay state so critics
 * always review the same framing across iterations.
 *
 * A shot is `{ pos:[x,y,z], look:[x,y,z], fov?, time?, apply?(engine) }`.
 * `time` is hour-of-day 0..24 handed to the sky system.
 */
const ads = (e) => e.ctx.peek('weapons')?.debugPose?.('ads');
const idle = (e) => e.ctx.peek('weapons')?.debugPose?.('idle');
export const SHOTS = {
  hero: { pos: [-1.2, 1.62, 29.4], look: [1.2, 3.4, 0], fov: 75, mood: 'gold' },
  square: { pos: [-12.5, 1.7, 19.0], look: [4, 3.6, -4], fov: 78, mood: 'dusk' },
  mist: { pos: [3.4, 1.7, 21], look: [-1, 4.2, -20], fov: 78, mood: 'mist' },
  roof: { pos: [23, 5.9, 38.4], look: [-6, 4.2, 6], fov: 75, mood: 'gold' },
  hall: { pos: [24.8, 1.7, -27.4], look: [35, 1.5, -33], fov: 78, mood: 'gold' },
  lane: { pos: [38, 1.7, 23], look: [18, 2.4, 23.4], fov: 75, mood: 'moon' },
  street: { pos: [40, 1.7, 1.2], look: [0, 3.8, 0], fov: 70, mood: 'gold' },
  north: { pos: [2.5, 1.65, -14], look: [-1, 5, -40], fov: 75, mood: 'gold' },
  low: { pos: [-6.6, 0.9, 25], look: [2, 1.6, 0], fov: 75, mood: 'gold' },
  top: { pos: [0, 88, 30], look: [0, 0, 2], fov: 62, mood: 'gold' },
  weapon: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: idle },
  ads: { pos: [-4, 1.7, 26], look: [2, 2.0, 0], fov: 58, mood: 'gold', apply: ads },
  g_rifle: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: idle },
  g_smg: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('idle', { id: 'smg' }) },
  a_smg: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('ads', { id: 'smg' }) },
  g_shotgun: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('idle', { id: 'shotgun' }) },
  a_shotgun: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('ads', { id: 'shotgun' }) },
  g_rail: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('idle', { id: 'rail' }) },
  a_rail: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('ads', { id: 'rail' }) },
  g_pistol: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('idle', { id: 'pistol' }) },
  a_pistol: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('weapons')?.debugPose?.('ads', { id: 'pistol' }) },
  units2: { pos: [-0.6, 1.6, 23.4], look: [-0.6, 1.2, 19], fov: 50, mood: 'gold', apply: (e) => { const a = e.ctx.peek('ai'); if (a) { a.inspect = true; e.ctx.camera.position.z = 26; a.debugStage('firefight'); e.ctx.camera.position.z = 23.4; } } },
  units: { pos: [0, 1.75, 30], look: [0, 1.35, 20], fov: 60, mood: 'gold', apply: (e) => { const a = e.ctx.peek('ai'); if (a) { a.inspect = true; a.debugStage('firefight'); } } },
  muzzle: { pos: [-4, 1.7, 26], look: [2, 2.6, 0], fov: 80, mood: 'moon', apply: (e, o) => e.ctx.peek('weapons')?.debugPose?.('fire', o) },
  combat: { pos: [9, 1.7, 17], look: [0, 1.7, 3], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('ai')?.debugStage?.('firefight') },
  hud: { pos: [5.2, 1.75, 30], look: [-1.2, 3, 0], fov: 80, mood: 'gold', apply: (e) => e.ctx.peek('ui')?.debugState?.('combat') },
};

export function installShotApi(engine, { capture, lockstep = false } = {}) {
  window.__SHOTS__ = SHOTS;

  /**
   * `opts.grabFrame` is how many frames the harness will pump before it presses
   * the shutter. Shots whose subject is a transient (a muzzle flash lives ~52 ms)
   * need it so they can land the event on the captured frame instead of guessing.
   */
  window.__APPLY_SHOT__ = (name, opts = {}) => {
    const shot = SHOTS[name];
    if (!shot) return { error: `unknown shot "${name}"`, available: Object.keys(SHOTS) };

    // Freeze live input and hand the camera to the shot.
    engine.input.frozen = true;
    engine.input.enabled = false;
    const player = engine.ctx.peek('player');
    player?.setControlEnabled?.(false);

    const cam = engine.camera;
    cam.position.fromArray(shot.pos);
    const target = new THREE.Vector3().fromArray(shot.look);
    cam.lookAt(target);
    if (shot.fov) {
      cam.fov = shot.fov;
      cam.updateProjectionMatrix();
    }
    // Keep the player capsule under the camera so gameplay systems stay coherent.
    player?.teleport?.(cam.position, cam.rotation);

    // Shots are applied back to back in one browser session, so clear the
    // previous shot's *looping* debug state first. Without this the `muzzle`
    // shot's scripted burst is still emptying the magazine during `combat`, and
    // `impacts` keeps walking rounds across a wall behind the HUD shot.
    engine.ctx.peek('weapons')?.debugPose?.('idle');
    engine.ctx.peek('fx')?.debugBurst?.('none');
    engine.ctx.peek('ui')?.debugState?.('clean');

    if (shot.mood) engine.ctx.peek('sky')?.setMood?.(shot.mood);
    shot.apply?.(engine, opts);

    engine.events.emit('shot:applied', { name, shot });
    return { applied: name, pos: shot.pos, fov: shot.fov ?? engine.config.fov };
  };

  if (capture) {
    engine.input.frozen = true;
    // Fixed timestep in capture mode so temporal effects converge identically.
    //
    // `this._last = fake` before each step forces rawDt to be EXACTLY 1000/60 on
    // every frame including the first, whatever else touched `_last` (Engine.start
    // and prewarm both assign performance.now() to it). Without that, frame 1's dt
    // was 0 whenever `_last` had been stamped with a real clock and 1/60 when it
    // had not — a boot-path-dependent one-frame difference in every accumulator.
    let fake = 0;
    engine.step = ((orig) =>
      function () {
        this._last = fake;
        fake += 1000 / 60;
        return orig.call(this, fake);
      })(engine.step);
  }

  window.__RENDER_INFO__ = null;
  engine.events.on('resize', () => {});
  const snapInfo = () => {
    const r = engine.ctx.peek('render');
    window.__RENDER_INFO__ = {
      frame: engine.time.frame,
      calls: r?.renderer?.info.render.calls ?? 0,
      tris: r?.renderer?.info.render.triangles ?? 0,
      programs: r?.renderer?.info.programs?.length ?? 0,
      textures: r?.renderer?.info.memory.textures ?? 0,
      geometries: r?.renderer?.info.memory.geometries ?? 0,
      ms: engine.time.dt * 1000,
    };
  };

  /**
   * LOCKSTEP CAPTURE (`?capture=1&lockstep=1`) — the determinism fix.
   *
   * The problem it solves: the engine's own rAF loop keeps stepping while the
   * driver is doing round trips (waitForFunction on __READY__, the evaluate that
   * applies the shot, the screenshot RPC itself). The number of frames that fit
   * inside those round trips is wall-clock dependent, so `engine.time.frame` at
   * the moment the shutter fires drifted 10-20 frames run to run. Everything
   * phase-locked to the absolute frame index — TAA jitter (render/index.js:1067),
   * GTAO / SSR / contact-shadow noise rotation (`frame % 64`), exposure
   * adaptation, and the cadence of every scripted transient — therefore resolved
   * differently on every run. That, not any subsystem clock read, is what made
   * two identical runs differ and what made pre-warm (which burns ~1.4 s of wall
   * clock before the loop starts) look like a visual change.
   *
   * The fix: in lockstep mode the engine NEVER schedules its own frames. Frames
   * only happen inside __PUMP__(n), which advances exactly n of them. The frame
   * index at the shutter is then a constant, and nothing at all advances while
   * the screenshot is being taken.
   */
  if (lockstep) {
    engine.start = function () { this._running = true; };
    window.__LOCKSTEP__ = true;

    /** Advance exactly `n` engine frames, one per rAF so each is presented. */
    window.__PUMP__ = (n = 1) => new Promise((resolve) => {
      let i = 0;
      const tick = () => {
        engine.step();
        snapInfo();
        if (++i >= n) resolve(engine.time.frame);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    /** Yield `n` rAFs WITHOUT stepping, so the compositor picks up the last
     *  rendered frame before the screenshot. Advances no simulation state. */
    window.__PRESENT__ = (n = 2) => new Promise((resolve) => {
      let i = 0;
      const tick = () => (++i >= n ? resolve(engine.time.frame) : requestAnimationFrame(tick));
      requestAnimationFrame(tick);
    });
  } else {
    window.__LOCKSTEP__ = false;
    // Free-running: the engine drives itself, __PUMP__ just waits out n frames.
    window.__PUMP__ = (n = 1) => new Promise((resolve) => {
      let i = 0;
      const tick = () => (++i >= n ? resolve(engine.time.frame) : requestAnimationFrame(tick));
      requestAnimationFrame(tick);
    });
    window.__PRESENT__ = window.__PUMP__;
    const info = () => { snapInfo(); requestAnimationFrame(info); };
    requestAnimationFrame(info);
  }

  return { pump: window.__PUMP__, present: window.__PRESENT__, lockstep: !!lockstep };
}
