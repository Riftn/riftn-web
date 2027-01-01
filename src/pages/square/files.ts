import * as T from 'three';

/** Hears about each file as it lands. */
export type Count = <P>(file: Promise<P>) => Promise<P>;

/** How the square fetches and unpacks its files. */
export async function picture(url: string) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url} ${reply.status}`);
  return createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** Reads a zipped file, also from a server that unpacks .gz on the way out. */
export async function unzip(url: string) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url} ${reply.status}`);
  const raw = await reply.arrayBuffer(), head = new Uint8Array(raw, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** A file is the length of its contents page, the contents page, then the blocks it points at. */
export function open<Head>(data: ArrayBuffer) {
  const long = new DataView(data).getUint32(0, true), base = Math.ceil((long + 4) / 4) * 4;
  return {
    head: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as Head,
    part: ([at, length]: number[]) => new Uint8Array(data, base + at, length),
  };
}

export async function unpacker() {
  const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  return MeshoptDecoder;
}
export type Unpacker = Awaited<ReturnType<typeof unpacker>>;

/** Lets the page go on until the graphics card has dealt with what it was just handed. Without this the work piles up, and the next question to the card stops everything for seconds. */
export function taken(renderer: T.WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext, sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), since = performance.now(); gl.flush();
  return new Promise<void>(done => {
    const look = () => {
      // Nobody is looking at a hidden page, and its timers are slow.
      if (sync && !document.hidden && performance.now() - since < 4000 && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) setTimeout(look, 4);
      else { gl.deleteSync(sync); done(); }
    };
    setTimeout(look);
  });
}

/** Lets the page draw and listen for a moment. Building the square in one go would hold it up for a second. */
export const breath = () => new Promise<void>(go => { setTimeout(go); });

/** Hands over one picture. */
export async function lay(renderer: T.WebGLRenderer, art: ImageBitmap, color: boolean, more: Partial<T.Texture> = {}) {
  const map = new T.Texture(art as unknown as HTMLImageElement);
  Object.assign(map, { flipY: false, colorSpace: color ? T.SRGBColorSpace : T.NoColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, needsUpdate: true }, more);
  renderer.initTexture(map); await taken(renderer); return map;
}

/** Puts pictures of one size on top of each other, so that one draw can use them all. next hears about each one. */
export async function pile(renderer: T.WebGLRenderer, pictures: ImageBitmap[], { color, repeat, sharp = 4, next }: { color: boolean; repeat?: boolean; sharp?: number; next: () => void }) {
  const { width, height } = pictures[0], texture = new T.DataArrayTexture(null, width, height, pictures.length), wrap = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  Object.assign(texture, { colorSpace: color ? T.SRGBColorSpace : T.NoColorSpace, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: wrap, wrapT: wrap, generateMipmaps: true, anisotropy: sharp, needsUpdate: true });
  // Three only makes the room. The pictures go straight in, without a trip through an array.
  texture.source.dataReady = false; renderer.initTexture(texture);
  const gl = renderer.getContext() as WebGL2RenderingContext, hold = () => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (renderer.properties.get(texture) as { __webglTexture: WebGLTexture }).__webglTexture); };
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  for (const [layer, each] of pictures.entries()) {
    hold(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, each); each.close(); renderer.state.unbindTexture();
    await taken(renderer); next();
  }
  hold(); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture(); await taken(renderer);
  return texture;
}
