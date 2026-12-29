import * as T from 'three';

/**
 * Many shapes in one call. A thousand people are twenty four bodies at a few levels
 * of detail, and a call for each of those costs a laptop more than the drawing does.
 */

/** For the vertex shader: `which` shape of the call this is. A browser that can't do it all in one call is told by hand. */
export const WHICH = `
  #ifdef GL_ANGLE_multi_draw
    #define which gl_DrawID
  #else
    uniform int which;
  #endif`;

/** Shapes that share one pair of buffers: where each starts in the index, and how long it is. */
export type Shapes = { geometry: T.BufferGeometry; starts: number[]; sizes: number[] };

export function many({ geometry, starts, sizes }: Shapes, material: T.ShaderMaterial, order = 0) {
  const all = new T.InstancedBufferGeometry().copy(geometry as T.InstancedBufferGeometry), counts = new Int32Array(starts.length), offsets = counts.slice(), copies = counts.slice();
  // three.js binds everything and draws nothing itself. One shape is there from the start, so the card has seen the shader before anybody walks in.
  all.instanceCount = 0; material.extensions = { ...material.extensions, multiDraw: true };
  let shapes = 0;
  const mesh = new T.Mesh(all, material); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = order;
  const add = (shape: number, times: number) => { counts[shapes] = sizes[shape]; offsets[shapes] = starts[shape] * 4; copies[shapes++] = times; };
  add(0, 1);
  mesh.onAfterRender = renderer => {
    if (!shapes) return;
    const gl = renderer.getContext() as WebGL2RenderingContext, folded = gl.getExtension('WEBGL_multi_draw');
    if (folded) { folded.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, offsets, 0, copies, 0, shapes); return; }
    const spot = gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram, 'which');
    for (let i = 0; i < shapes; i++) { gl.uniform1i(spot, i); gl.drawElementsInstanced(gl.TRIANGLES, counts[i], gl.UNSIGNED_INT, offsets[i], copies[i]); }
  };
  return { mesh, add, clear() { shapes = 0; }, done() { mesh.visible = shapes > 0; } };
}
