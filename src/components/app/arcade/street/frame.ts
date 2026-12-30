/** The camera reaches the arch in milliseconds. Only games continue into a poster. */
export const REACH = 560;
const RUSH_START = REACH * .72, CROSS = 780;

export function portalFrame(elapsed: number, home: boolean) {
  if (home) return { rush: null, done: elapsed >= REACH };
  const rush = elapsed > RUSH_START ? Math.min(1, (elapsed - RUSH_START) / CROSS) : null;
  return { rush, done: rush === 1 };
}

/** A route change can dispose the street while shaders are still linking.
 * Check the live programs once per frame and leave no timer behind. */
export async function waitForStreetPrograms(programs: readonly object[] | null, stopped: () => boolean) {
  if (!programs?.length) return;
  const until = performance.now() + 4000;
  while (!stopped() && performance.now() < until) {
    const pending = programs.some(program =>
      'isReady' in program && typeof program.isReady === 'function' && !program.isReady()
    );
    if (!pending) return;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  }
}

/** A submitted WebGL draw may still be waiting on the graphics card. Never
 * block the UI thread waiting for it, or build up a queue of stale frames. */
export function streetFrame(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  let fence: WebGLSync | null = null;
  const clear = () => {
    if (fence && 'deleteSync' in gl) gl.deleteSync(fence);
    fence = null;
  };
  return {
    sent() {
      if ('fenceSync' in gl && !fence) fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    },
    painted() {
      if (!fence || !('clientWaitSync' in gl)) return true;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      clear();
      return true;
    },
    clear,
  };
}
