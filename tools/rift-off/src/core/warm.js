import * as THREE from 'three';

/**
 * Hand every large shader to the graphics driver at once, before the first
 * frame. Where the driver can build in the background they are built side by
 * side while the loading screen is up, which is several times quicker than one
 * after another on first use. It gives up waiting after `limit` milliseconds: a
 * driver that never answers must not keep anybody out of the game.
 */
export async function warm(engine, limit = 25000) {
  const { ctx } = engine;
  const render = ctx.peek('render');
  const renderer = render?.renderer;
  if (!renderer) return;
  const t0 = performance.now();
  // The colour space of the bound target is part of a program's identity, and
  // the game draws into HDR targets, never straight to the canvas.
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const before = renderer.getRenderTarget();
  const started = [];
  const add = (set) => {
    for (const m of set ?? []) started.push(m);
  };
  renderer.setRenderTarget(target);
  try {
    render.patchLikeFrame();
    ctx.peek('world')?.settleLights?.();
    add(renderer.compile(ctx.scene, ctx.camera));
    add(renderer.compile(ctx.viewScene, ctx.viewCamera));
    add(ctx.peek('ai')?.warm?.(renderer));
  } catch (err) {
    console.warn('[warm]', err?.message ?? err);
  } finally {
    renderer.setRenderTarget(before);
    target.dispose();
  }
  const waiting = new Set(started);
  while (waiting.size && performance.now() - t0 < limit) {
    for (const m of waiting) {
      const p = renderer.properties.get(m).currentProgram;
      if (!p || p.isReady()) waiting.delete(m);
    }
    if (waiting.size) await new Promise((r) => setTimeout(r, 16));
  }
  console.info(`[warm] ${started.length} materials, ${renderer.info.programs?.length ?? 0} programs, ${Math.round(performance.now() - t0)} ms, ${waiting.size} unfinished`);
}
