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

/** Puts pictures of one size on top of each other, so that one draw can use them all. */
export function pile(renderer: T.WebGLRenderer, pictures: ImageBitmap[], { color, repeat, sharp = 4 }: { color: boolean; repeat?: boolean; sharp?: number }) {
  const { width, height } = pictures[0], texture = new T.DataArrayTexture(null, width, height, pictures.length), wrap = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  Object.assign(texture, { colorSpace: color ? T.SRGBColorSpace : T.NoColorSpace, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: wrap, wrapT: wrap, generateMipmaps: true, anisotropy: sharp, needsUpdate: true });
  // Three only makes the room. The pictures go straight in, without a trip through an array.
  texture.source.dataReady = false; renderer.initTexture(texture);
  const gl = renderer.getContext() as WebGL2RenderingContext;
  renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, (renderer.properties.get(texture) as { __webglTexture: WebGLTexture }).__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  pictures.forEach((each, layer) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, width, height, 1, gl.RGBA, gl.UNSIGNED_BYTE, each); each.close(); });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); renderer.state.unbindTexture();
  return texture;
}
