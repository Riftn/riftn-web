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
