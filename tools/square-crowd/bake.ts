import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { buildAvatar2, randomLook2, PALETTE2, PARTS2, defaultLook2 } from '../../public/trenchstar-game/avatar2.js';
import { paintAnimeFace } from '../../public/trenchstar-game/anime-face.js';
const SLOTS = ['skin', 'ink', 'hair', 'top', 'trim', 'bottom', 'shoe', 'sole', 'hat', 'metal', 'face'], FPS = 20, CLIPS = ['idle', 'idle2', 'wave', 'cheer', 'interact', 'walk'], SHAPES = 12;
let seed = 11; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
(window as any).bake = async (LOD: number[]) => {
  await MeshoptSimplifier.ready;
  const model = buildAvatar2({ ...defaultLook2(), h: 2 }); await model.ready; model.root.updateMatrixWorld(true);
  const joints: string[] = [], inverse: T.Matrix4[] = [], bone = new Map<string, T.Bone>();
  const skinned = (root: any) => { const f: any[] = []; root.traverse((o: any) => { if (o.isSkinnedMesh && o.material.side !== T.BackSide) f.push(o); }); return f; };
  const learn = (m: any) => m.skeleton.bones.forEach((b: any, i: number) => { if (!joints.includes(b.name)) { joints.push(b.name); inverse.push(m.skeleton.boneInverses[i].clone().multiply(m.bindMatrix)); } });
  skinned(model.root).forEach(learn);
  const shapes: any[] = [];
  const bodies: any[] = []; for (let s = 0; s < SHAPES; s++) { const a = buildAvatar2({ ...randomLook2(), h: 2 }); await a.ready; a.root.updateMatrixWorld(true); skinned(a.root).forEach(learn); bodies.push(a); }
  model.root.traverse((o: any) => o.isBone && bone.set(o.name, o));
  const inner = (model.root as any).children[0].children[0], mixer = new T.AnimationMixer(inner), clips = (model as any).clips, span: any = {}, rows: number[] = []; let row = 0;
  for (const name of CLIPS) { const clip = clips[name], n = Math.max(2, Math.round(clip.duration * FPS)); mixer.stopAllAction(); mixer.clipAction(clip).reset().play(); span[name] = [row, n];
    for (let f = 0; f < n; f++, row++) { mixer.setTime(f / n * clip.duration); model.root.updateMatrixWorld(true); joints.forEach((j, i) => { const e = new T.Matrix4().multiplyMatrices(bone.get(j)?.matrixWorld || new T.Matrix4(), inverse[i]).elements; rows.push(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]); }); } }
  const chunks: Uint8Array[] = []; let at = 0; const keep = (a: ArrayBufferView) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, from = at; chunks.push(b, new Uint8Array(pad)); at += b.length + pad; return [from, (a as any).length]; };
  const moves = keep(Uint16Array.from(rows, v => T.DataUtils.toHalfFloat(v)));
  const count: number[][] = [];
  for (const a of bodies) {
    const lod: T.BufferGeometry[][] = LOD.map(() => []);
    for (const m of skinned(a.root)) {
      const g = m.geometry, n = g.attributes.position.count, v = new T.Vector3(), k = new T.Vector3(), slot = Math.max(0, SLOTS.indexOf(m.userData.slot || 'top'));
      const fix = inverse[joints.indexOf(m.skeleton.bones[0].name)].clone().invert().multiply(m.skeleton.boneInverses[0]).multiply(m.bindMatrix), nm = new T.Matrix3().getNormalMatrix(fix);
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), J = new Float32Array(n * 4), W = new Float32Array(n * 4), S = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(fix).toArray(P, i * 3); k.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3); let sum = 0;
        for (let q = 0; q < 4; q++) { J[i * 4 + q] = joints.indexOf(m.skeleton.bones[g.attributes.skinIndex.getComponent(i, q)].name); sum += W[i * 4 + q] = g.attributes.skinWeight.getComponent(i, q); } for (let q = 0; q < 4; q++) W[i * 4 + q] /= sum || 1;
        S[i * 3] = slot; if (slot === 10 && g.attributes.uv) { S[i * 3 + 1] = g.attributes.uv.getX(i); S[i * 3 + 2] = g.attributes.uv.getY(i); } }
      const o = new T.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['joint', J, 4], ['weight', W, 4], ['slot', S, 3]].forEach(([k, a, s]: any) => o.setAttribute(k, new T.BufferAttribute(a, s))); if (g.index) o.setIndex(new T.BufferAttribute(Uint32Array.from(g.index.array), 1));
      const w = mergeVertices(o, 1e-3), index = w.index!.array as Uint32Array;
      LOD.forEach((part, L) => { const small = part === 1 ? index : MeshoptSimplifier.simplify(Uint32Array.from(index), w.attributes.position.array as Float32Array, 3, Math.max(24, Math.floor(index.length * part / 3) * 3), L > 1 ? .25 : .05)[0]; const c = w.clone(); c.setIndex(new T.BufferAttribute(small, 1)); lod[L].push(c); });
    }
    shapes.push(lod.map(l => { const g = mergeGeometries(l), idx = g.index!.array, map = new Map<number, number>(), out: number[] = []; const I = Uint16Array.from(idx, i => { if (!map.has(i)) { map.set(i, out.length); out.push(i); } return map.get(i)!; }); if (out.length > 65535) throw Error('too big');
      const A = g.attributes as any, p = new Int16Array(out.length * 4), nn = new Int8Array(out.length * 4), j = new Uint8Array(out.length * 4), w = new Uint8Array(out.length * 4), uv = new Uint16Array(out.length * 2);
      out.forEach((i, o) => { for (let q = 0; q < 3; q++) { p[o * 4 + q] = Math.round(A.position.getComponent(i, q) / 3 * 32767); nn[o * 4 + q] = Math.round(A.normal.getComponent(i, q) * 127); } p[o * 4 + 3] = A.slot.getX(i); for (let q = 0; q < 4; q++) { j[o * 4 + q] = A.joint.getComponent(i, q); w[o * 4 + q] = Math.round(A.weight.getComponent(i, q) * 255); } uv[o * 2] = Math.round(T.MathUtils.clamp(A.slot.getY(i), 0, 1) * 65535); uv[o * 2 + 1] = Math.round(T.MathUtils.clamp(A.slot.getZ(i), 0, 1) * 65535); });
      return { position: keep(p), normal: keep(nn), joint: keep(j), weight: keep(w), face: keep(uv), index: keep(I) }; }));
    count.push(shapes.at(-1).map((s: any) => s.index[1] / 3));
  }
  const sheet = document.createElement('canvas'); sheet.width = sheet.height = 1024; const sg = sheet.getContext('2d')!;
  for (let i = 0; i < 16; i++) { const l = randomLook2(), f = document.createElement('canvas'); f.width = f.height = 512; paintAnimeFace(f.getContext('2d')!, { eye: (PARTS2 as any).ey[l.ey][0], iris: (PALETTE2 as any).eye[l.ec], brows: (PALETTE2 as any).hair[l.hc], mouth: (PARTS2 as any).mo[l.mo][0], blush: 1 }); sg.drawImage(f, i % 4 * 256, (i >> 2) * 256, 256, 256); }
  const head = new TextEncoder().encode(JSON.stringify({ joints: joints.length, rows: row, fps: FPS, span, moves, shapes })), pad = (4 - (head.length + 4) % 4) % 4, all = new Uint8Array(4 + head.length + pad + at); new DataView(all.buffer).setUint32(0, head.length + pad, true); all.set(head, 4); all.fill(32, 4 + head.length, 4 + head.length + pad); let o = 4 + head.length + pad; for (const c of chunks) { all.set(c, o); o += c.length; }
  const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  return { bin: b64(all), face: sheet.toDataURL('image/webp', .85), count, joints: joints.length, rows: row, verts: shapes.map(s => s.map((l: any) => l.position[1] / 4)) };
};
