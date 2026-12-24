import * as T from 'three';
import { FACES, BODIES } from './look';
import type { Look, Pose } from './wire';
import { glowing, type Glow } from './light';

/**
 * Up to a thousand people in a few dozen draw calls. Every move is worked out
 * ahead of time and stored in one small texture, so a person is only a handful
 * of numbers and the graphics card does the rest.
 *
 * public/square/crowd.bin.gz holds the bodies (twelve, at three levels of
 * detail) and the moves; tools/square-crowd makes it from the arcade avatars.
 */
type Part = [offset: number, length: number];
type Shape = Record<'position' | 'normal' | 'joint' | 'weight' | 'face' | 'index', Part>;
type Pack = { joints: number; rows: number; fps: number; span: Record<Clip, [number, number]>; moves: Part; shapes: Shape[][] };
type Clip = 'idle' | 'wave' | 'cheer' | 'interact' | 'walk';
type Someone = {
  row: number; look: Look; x: number; z: number; face: number; toX: number; toZ: number; toFace: number; move: number;
  clip: Clip; until: number; size: number; phase: number; hidden: boolean;
};

const SLOTS = 11, MOST = 1024;
const emoteClips: Clip[] = ['wave', 'cheer', 'interact', 'interact', 'interact', 'cheer'];

export async function loadCrowd(): Promise<{ data: ArrayBuffer; faces: HTMLImageElement }> {
  const [data, faces] = await Promise.all([
    fetch('/square/crowd.bin.gz').then(async reply => {
      if (!reply.ok || !reply.body) throw new Error(`crowd ${reply.status}`);
      const raw = await reply.arrayBuffer(), head = new Uint8Array(raw, 0, 2);
      // Some servers unpack .gz on the way out.
      if (head[0] !== 0x1f || head[1] !== 0x8b) return raw;
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }),
    new T.ImageLoader().loadAsync('/square/faces.webp'),
  ]);
  return { data, faces };
}

export function crowd(scene: T.Scene, { data, faces }: Awaited<ReturnType<typeof loadCrowd>>, glow: Glow, reach: [number, number]) {
  const headLength = new DataView(data).getUint32(0, true), base = headLength + 4;
  const pack: Pack = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headLength)));
  const moves = new T.DataTexture(new Uint16Array(data, base + pack.moves[0], pack.moves[1]), pack.joints * 3, pack.rows, T.RGBAFormat, T.HalfFloatType);
  moves.needsUpdate = true;
  const dye = new Uint8Array(MOST * SLOTS * 4), dyes = new T.DataTexture(dye, SLOTS, MOST);
  dyes.colorSpace = T.SRGBColorSpace;
  const sheet = new T.Texture(faces);
  sheet.flipY = false; sheet.colorSpace = T.SRGBColorSpace; sheet.anisotropy = 4; sheet.needsUpdate = true;

  const time = { value: 0 };
  const bend = (shader: T.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, { moves: { value: moves }, dyes: { value: dyes }, faces: { value: sheet }, clock: time });
    shader.vertexShader = `
      uniform sampler2D moves, dyes; uniform float clock;
      attribute vec4 joint, weight, stand, how; attribute vec2 face, who; attribute vec4 spot;
      varying vec3 vDye, vPart; varying float vHigh, vFace;
      mat4 jointAt(float j, int row) {
        int x = int(j + .5) * 3; vec4 a = texelFetch(moves, ivec2(x, row), 0), b = texelFetch(moves, ivec2(x + 1, row), 0), c = texelFetch(moves, ivec2(x + 2, row), 0);
        return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.);
      }
      mat4 bodyAt(int row) { return jointAt(joint.x, row) * weight.x + jointAt(joint.y, row) * weight.y + jointAt(joint.z, row) * weight.z + jointAt(joint.w, row) * weight.w; }
    ` + shader.vertexShader
      .replace('void main() {', `void main() {
        float f = mod(clock * how.w + how.z, how.y), f0 = floor(f);
        mat4 body = bodyAt(int(how.x + f0)) * (1. - f + f0) + bodyAt(int(how.x + mod(f0 + 1., how.y))) * (f - f0);
        float cs = cos(stand.z), sn = sin(stand.z); mat3 turn = mat3(cs, 0., -sn, 0., 1., 0., sn, 0., cs);`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turn * normalize(mat3(body) * normal);')
      .replace('#include <begin_vertex>', `
        vec3 inside = (body * vec4(spot.xyz * 3., 1.)).xyz; vHigh = inside.y;
        vec3 transformed = turn * inside * stand.w + vec3(stand.x, 0., stand.y);
        float slot = floor(spot.w * 32767. + .5); vPart = vec3(slot, face); vFace = who.y;
        vDye = texelFetch(dyes, ivec2(int(slot), int(who.x + .5)), 0).rgb;`);
    shader.fragmentShader = `uniform sampler2D faces; varying vec3 vDye, vPart; varying float vHigh, vFace;\n` + shader.fragmentShader
      .replace('#include <map_fragment>', `
        diffuseColor.rgb = vDye;
        if (vPart.x > 9.5) { vec4 painted = texture2D(faces, (vPart.yz + vec2(mod(vFace, 4.), floor(vFace / 4.))) / 4.); diffuseColor.rgb = mix(diffuseColor.rgb, painted.rgb, painted.a); }
        diffuseColor.rgb *= mix(.45, 1., smoothstep(0., .75, vHigh));`)
      .replace('#include <roughnessmap_fragment>', `
        bool skin = vPart.x < .5 || vPart.x > 9.5, hair = vPart.x > 1.5 && vPart.x < 2.5;
        float roughnessFactor = hair ? .42 : skin ? .55 : .78;`)
      .replace('#include <opaque_fragment>', `
        float edge = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.2), up = normal.y * .5 + .5;
        outgoingLight += edge * up * mix(vec3(.16, .3, .52), vec3(.5, .34, .2), smoothstep(-.4, .6, normal.x)) * (hair ? 1.3 : .8);
        if (skin) outgoingLight += diffuseColor.rgb * vec3(.09, .035, .025);
        #include <opaque_fragment>`);
  };
  const material = glowing(new T.MeshStandardMaterial({ envMapIntensity: 0.7 }), glow, bend);
  const view = <A extends typeof Int16Array | typeof Int8Array | typeof Uint8Array | typeof Uint16Array>(Kind: A, [offset, length]: Part) =>
    new Kind(data, base + offset, length) as InstanceType<A>;
  const moving = (size: number) => new T.InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
  // Every level of a body can share the numbers, since a person is drawn at one level at a time.
  const meshes = pack.shapes.map(levels => levels.map(shape => {
    const geometry = new T.InstancedBufferGeometry();
    geometry.setAttribute('spot', new T.BufferAttribute(view(Int16Array, shape.position), 4, true));
    geometry.setAttribute('position', geometry.getAttribute('spot'));
    geometry.setAttribute('normal', new T.BufferAttribute(view(Int8Array, shape.normal), 4, true));
    geometry.setAttribute('joint', new T.BufferAttribute(view(Uint8Array, shape.joint), 4));
    geometry.setAttribute('weight', new T.BufferAttribute(view(Uint8Array, shape.weight), 4, true));
    geometry.setAttribute('face', new T.BufferAttribute(view(Uint16Array, shape.face), 2, true));
    geometry.setIndex(new T.BufferAttribute(view(Uint16Array, shape.index), 1));
    const stand = moving(4), how = moving(4), who = moving(2);
    geometry.setAttribute('stand', stand); geometry.setAttribute('how', how); geometry.setAttribute('who', who);
    geometry.instanceCount = 0;
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
    return { mesh, geometry, stand, how, who, count: 0 };
  }));

  const blot = document.createElement('canvas'); blot.width = blot.height = 64;
  const ink = blot.getContext('2d')!, fade = ink.createRadialGradient(32, 32, 2, 32, 32, 32);
  fade.addColorStop(0, '#000d'); fade.addColorStop(1, '#0000'); ink.fillStyle = fade; ink.fillRect(0, 0, 64, 64);
  const shade = new T.InstancedMesh(new T.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blot), transparent: true, depthWrite: false }), MOST);
  shade.frustumCulled = false; shade.renderOrder = 2; shade.count = 0; shade.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(shade);

  const people = new Map<number, Someone>(), free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
  const paint = ({ row, look }: Someone) => {
    const [, , skin, hair, top, trim, bottom, shoe, hat] = look;
    [skin, 0x161523, hair, top, trim, bottom, shoe, 0xd4d5da, hat, 0xf2c14e, skin].forEach((color, slot) =>
      dye.set([color >> 16 & 255, color >> 8 & 255, color & 255, 255], (row * SLOTS + slot) * 4));
    dyes.needsUpdate = true;
  };
  const camera = new T.Vector3(), frustum = new T.Frustum(), lens = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(), 1.2), place = new T.Matrix4();

  return {
    people,
    add(n: number, look: Look, [x, z, face, move]: Pose) {
      const known = people.get(n);
      if (known) { known.look = look; paint(known); return; }
      const row = free.pop();
      if (row === undefined) return;
      const roll = (n * 2654435761 >>> 0) / 4294967296;
      const someone: Someone = {
        row, look, x, z, face, toX: x, toZ: z, toFace: face, move, clip: 'idle', until: 0,
        size: 0.94 + roll * 0.12, phase: roll * 997, hidden: false,
      };
      people.set(n, someone); paint(someone);
    },
    remove(n: number) {
      const someone = people.get(n);
      if (someone) { free.push(someone.row); people.delete(n); }
    },
    clear() { for (const { row } of people.values()) free.push(row); people.clear(); },
    /** Where they are heading. They walk there rather than jump, unless it is far. */
    move(n: number, [x, z, face, move]: Pose, now = false) {
      const someone = people.get(n);
      if (!someone) return;
      Object.assign(someone, { toX: x, toZ: z, toFace: face, move });
      if (now || Math.hypot(x - someone.x, z - someone.z) > 14) Object.assign(someone, { x, z, face });
    },
    /** A rough place, for someone too far away to be told exactly. */
    drift(n: number, x: number, z: number) {
      const someone = people.get(n);
      if (!someone || Math.hypot(x - someone.toX, z - someone.toZ) < 0.6) return;
      someone.toFace = Math.atan2(x - someone.x, z - someone.z);
      someone.toX = x; someone.toZ = z; someone.move = 0;
    },
    emote(n: number, emote: number) {
      const someone = people.get(n);
      if (someone) { someone.clip = emoteClips[emote - 1] ?? 'wave'; someone.until = time.value + 2.6; }
    },
    hide(n: number, hidden: boolean) {
      const someone = people.get(n);
      if (someone) someone.hidden = hidden;
    },
    /** Moves everyone on, and picks who is drawn and how finely from where you stand. */
    step(clock: number, dt: number, eye: T.PerspectiveCamera, me: number) {
      time.value = clock;
      eye.updateMatrixWorld(); camera.setFromMatrixPosition(eye.matrixWorld);
      frustum.setFromProjectionMatrix(lens.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
      for (const levels of meshes) for (const level of levels) level.count = 0;
      shade.count = 0;
      const follow = 1 - Math.exp(-9 * dt);
      for (const [n, someone] of people) {
        const dx = someone.toX - someone.x, dz = someone.toZ - someone.z, away = Math.hypot(dx, dz);
        const speed = away / Math.max(dt, 0.001) * follow, most = 7;
        const part = n === me ? 1 : speed > most ? most * dt / away : follow;
        someone.x += dx * part; someone.z += dz * part;
        const turn = Math.atan2(Math.sin(someone.toFace - someone.face), Math.cos(someone.toFace - someone.face));
        someone.face += turn * (1 - Math.exp(-11 * dt));
        if (someone.until && clock > someone.until) { someone.until = 0; someone.clip = 'idle'; }
        if (someone.hidden) continue;
        ball.center.set(someone.x, 0.9, someone.z);
        const distance = ball.center.distanceTo(camera);
        // Nobody stands inside the camera, and nobody behind it is drawn.
        if (distance < 1.3 || !frustum.intersectsSphere(ball)) continue;
        const walking = someone.move > 0 || away > 0.12;
        const [from, frames] = pack.span[walking ? 'walk' : someone.clip];
        const level = meshes[someone.look[0] % BODIES][distance < reach[0] ? 0 : distance < reach[1] ? 1 : 2], at = level.count++;
        level.stand.setXYZW(at, someone.x, someone.z, someone.face, someone.size);
        level.how.setXYZW(at, from, frames, someone.phase, pack.fps * (walking ? (someone.move === 2 ? 1.7 : 1.15) : 0.9 + someone.size * 0.15));
        level.who.setXY(at, someone.row, someone.look[1] % FACES);
        place.makeTranslation(someone.x, 0.022, someone.z); shade.setMatrixAt(shade.count++, place);
      }
      for (const levels of meshes) for (const { mesh, geometry, stand, how, who, count } of levels) {
        mesh.visible = count > 0; geometry.instanceCount = count;
        if (count) for (const numbers of [stand, how, who]) { numbers.clearUpdateRanges(); numbers.addUpdateRange(0, count * numbers.itemSize); numbers.needsUpdate = true; }
      }
      shade.instanceMatrix.clearUpdateRanges(); shade.instanceMatrix.addUpdateRange(0, shade.count * 16); shade.instanceMatrix.needsUpdate = true;
    },
  };
}
