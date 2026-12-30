/** The gardens round the street and the square, so it never ends in nothing. */
import * as THREE from 'three';
import { canopy, foliage } from './green';
import { glow } from './paint';
import { NOISE } from './sky';

type Keep = <T extends { dispose: () => void }>(thing: T) => T;
type Tree = { x: number; z: number; s: number };

const roll = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A dark line of trees at the edge of sight, with a lamp here and there. Painted once. */
function treeline(renderer: THREE.WebGLRenderer, keep: Keep, small: boolean, lightMode: boolean) {
  const width = lightMode ? 1024 : small ? 2048 : 4096;
  const target = keep(new THREE.WebGLRenderTarget(width, width / 32, { depthBuffer: false, wrapS: THREE.RepeatWrapping }));
  const paint = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 at; ${NOISE}
      void main() {
        float turn = at.x * 6.2831853; vec3 round = vec3(cos(turn), sin(turn), 0.), colour = vec3(0.); float cover = 0.;
        for (int i = 0; i < 2; i++) {
          float layer = float(i), top = .62 - layer * .22 + (noise(round * 5. + layer * 9.) - .5) * .34 + (noise(round * 46. + layer) - .5) * .17 + (noise(vec3(at.x * 900., at.y * 14., layer)) - .5) * .09;
          float edge = smoothstep(top + .012, top - .012, at.y), leaf = noise(vec3(at.x * 1500., at.y * 38., layer));
          colour = mix(colour, mix(vec3(.007, .013, .03), vec3(.005, .012, .014), layer) * (.6 + leaf), edge);
          cover = max(cover, edge);
        }
        gl_FragColor = vec4(sqrt(colour), cover);
      }`,
  });
  const sheet = new THREE.PlaneGeometry(2, 2), room = new THREE.Scene(), was = renderer.getRenderTarget();
  room.add(new THREE.Mesh(sheet, paint));
  renderer.setRenderTarget(target);
  renderer.render(room, new THREE.Camera());
  renderer.setRenderTarget(was);
  paint.dispose(); sheet.dispose();
  const ring = new THREE.Group();
  for (const up of [1, -1]) {
    const band = new THREE.Mesh(keep(new THREE.CylinderGeometry(100, 100, 13, 96, 1, true)), keep(new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { art: { value: target.texture } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D art; varying vec2 at; void main() { vec4 land = texture2D(art, at); gl_FragColor = vec4(land.rgb * land.rgb, land.a);\n#include <colorspace_fragment>\n}',
    })));
    band.position.y = up * 6.5;
    band.scale.y = up;
    band.renderOrder = -1;
    band.frustumCulled = false;
    band.raycast = () => undefined;
    ring.add(band);
  }
  return ring;
}

/** `front` and `end`: where the gardens close the street behind the portal home and behind the hall. */
export function backdrop(renderer: THREE.WebGLRenderer, keep: Keep, small: boolean, plan: { sideAt: (z: number) => number; front: number; end: number; gap: number }, lightMode = false) {
  const group = new THREE.Group(), next = roll(1213), { sideAt, front, end, gap } = plan;
  const sideOf = (z: number) => sideAt(z) + 17, reach = sideOf(end);

  // The first row and the hedges are seen up close, the rows behind only fill the gaps between them.
  const near: Tree[] = [], far: Tree[] = [], hedges: { x: number; z: number; turn: number }[] = [];
  for (const way of [-1, 1]) {
    [11, 16.5, 22].forEach((off, row) => { for (let z = front - 5 + row * 2; z > end + 5; z -= 6.4 + row) (row ? far : near).push({ x: way * (sideAt(z) + off + next() * 1.6), z: z + next() * 1.6, s: 0.92 + next() * 0.3 + row * 0.22 }); });
    for (let z = front - 3; z > end + 4; z -= 5.6) hedges.push({ x: way * (sideAt(z) + 9.4), z, turn: Math.PI / 2 });
  }
  for (let row = 0; row < 2; row++) {
    for (let x = -reach; x <= reach; x += 6.5) far.push({ x: x + next() * 2 + row * 3, z: end - row * 7, s: 1.75 + next() * 0.5 });
    for (let x = -sideOf(front); x <= sideOf(front); x += 5.6) (row ? far : near).push({ x: x + next() * 1.6 + row * 3, z: front - 1 + row * 5, s: 1.05 + next() * 0.3 + row * 0.2 });
  }
  for (let x = -reach; x <= reach; x += 5.6) hedges.push({ x, z: end + 5, turn: 0 });
  for (let x = -sideOf(front); x <= sideOf(front); x += 5.6) hedges.push({ x, z: front - 5, turn: 0 });

  /** One mesh for each stretch of the garden, so what is out of view costs nothing. */
  const plant = <T extends { x: number; z: number }>(spots: T[], each: number, shape: THREE.BufferGeometry, look: THREE.Material, mirrored: boolean, put: (mesh: THREE.InstancedMesh, spot: T, at: number, index: number) => void) => {
    const parts = new Map<string, { spot: T; index: number }[]>();
    spots.forEach((spot, index) => { const key = `${Math.sign(spot.x)} ${Math.floor(spot.z / 32)}`; parts.set(key, [...(parts.get(key) ?? []), { spot, index }]); });
    for (const part of parts.values()) {
      const mesh = keep(new THREE.InstancedMesh(shape, look, part.length * each));
      part.forEach(({ spot, index }, i) => put(mesh, spot, i * each, index));
      mesh.raycast = () => undefined;
      mesh.userData.floor = !mirrored;
      group.add(mesh);
    }
  };
  const shade = new THREE.Color(), frame = new THREE.Matrix4(), size = new THREE.Vector3();
  const crown = (mesh: THREE.InstancedMesh, { x, z, s }: Tree, at: number, index: number) => [[0, 6.2, 0, 1.9], [0.8, 8.6, 0.4, 1.6], [-0.6, 10.6, -0.3, 1.15]].forEach(([dx, y, dz, big], j) => {
    mesh.setMatrixAt(at + j, frame.makeRotationY(index * 1.7 + j * 2.1).scale(size.set(big * s, big * 1.45 * s, big * s * 1.6)).setPosition(x + dx * s, y * s, z + dz * s));
    mesh.setColorAt(at + j, shade.setRGB(0.6, 0.66, 0.72).multiplyScalar(1 - j * 0.2));
  });
  const trunk = (mesh: THREE.InstancedMesh, { x, z, s }: Tree, at: number) => mesh.setMatrixAt(at, frame.makeScale(s, s, s).setPosition(x, 0, z));
  const distant = canopy(keep);
  // Keep individual leaves along the walk. The crowns above the wall can
  // share the painted branches even on a large display.
  const hedge = lightMode ? distant : foliage(keep, small ? 140 : 220, false, [.84, 1]);
  const wood = keep(new THREE.CylinderGeometry(0.2, 0.4, 6, 7).translate(0, 3, 0)), bark = keep(new THREE.MeshBasicMaterial({ color: 0x1a100e }));
  plant(near, 3, distant.shape, distant.look, !small, crown);
  plant(near, 1, wood, bark, true, trunk);
  plant(far, 3, distant.shape, distant.look, false, crown);
  plant(far, 1, wood, bark, false, trunk);
  plant(hedges, 1, hedge.shape, hedge.look, !small, (mesh, { x, z, turn }, at) => {
    mesh.setMatrixAt(at, frame.makeRotationY(turn).scale(size.set(1.6, 1.5, 1.1)).setPosition(x, 1.15, z));
    mesh.setColorAt(at, shade.setRGB(0.85, 0.85, 0.8));
  });

  // Old lamps among the trees, as on the steps of the hall.
  const stands: { x: number; z: number }[] = [];
  for (const way of [-1, 1]) for (let z = front - 8; z > end + 14; z -= gap) stands.push({ x: way * (sideAt(z) + 7), z: z - 1 });
  const block = keep(new THREE.BoxGeometry(1, 1, 1)), iron = keep(new THREE.MeshBasicMaterial({ color: 0x3f3338 })), lit = keep(new THREE.MeshBasicMaterial({ color: 0xffeeb0, fog: false }));
  const pieces = (list: number[][]) => (mesh: THREE.InstancedMesh, { x, z }: { x: number; z: number }, at: number) => list.forEach(([wide, tall, y], j) => mesh.setMatrixAt(at + j, frame.makeScale(wide, tall, wide).setPosition(x, y, z)));
  plant(stands, 3, block, iron, true, pieces([[0.6, 0.6, 0.3], [0.16, 4.6, 2.9], [0.6, 0.15, 6.02]]));
  plant(stands, 1, block, lit, true, pieces([[0.44, 0.75, 5.57]]));
  const dots = keep(new THREE.BufferGeometry()), art = keep(new THREE.CanvasTexture(glow('#ffe0a0', 'rgba(255,150,50,.4)')));
  dots.setAttribute('position', new THREE.Float32BufferAttribute(stands.flatMap(({ x, z }) => [x, 5.6, z]), 3));
  art.colorSpace = THREE.SRGBColorSpace;
  const halos = new THREE.Points(dots, keep(new THREE.PointsMaterial({ map: art, size: 4.2, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending })));
  halos.raycast = () => undefined;
  group.add(halos);
  return { group, far: treeline(renderer, keep, small, lightMode) };
}
