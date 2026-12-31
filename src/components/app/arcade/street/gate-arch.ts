import * as THREE from 'three';

type Keep = <T extends { dispose: () => void }>(obj: T) => T;
type Spot = [number, number];

/** A band with flat faces, bent along a line. `section`: how far out from the line, and how far forward. */
function band(path: Spot[], section: Spot[], into: { at: number[]; way: number[] }) {
  const out = path.map((_, i): Spot => {
    const [ax, ay] = path[Math.max(0, i - 1)], [bx, by] = path[Math.min(path.length - 1, i + 1)], long = Math.hypot(bx - ax, by - ay);
    return [(ay - by) / long, (bx - ax) / long];
  });
  for (let i = 1; i < path.length; i++) for (let k = 1; k < section.length; k++) {
    const [u0, v0] = section[k - 1], [u1, v1] = section[k], long = Math.hypot(u1 - u0, v1 - v0), nu = (v0 - v1) / long, nv = (u1 - u0) / long;
    for (const [j, u, v] of [[i - 1, u0, v0], [i - 1, u1, v1], [i, u1, v1], [i - 1, u0, v0], [i, u1, v1], [i, u0, v0]]) {
      into.at.push(path[j][0] + out[j][0] * u, path[j][1] + out[j][1] * u, v);
      into.way.push(out[j][0] * nu, out[j][1] * nu, nv);
    }
  }
}

/** Half a tube, open at the back. */
const round = (r: number, z: number, faces: number): Spot[] => Array.from({ length: faces + 1 }, (_, i) => { const a = Math.PI * (1 - i / faces); return [Math.cos(a) * r, z + Math.sin(a) * r]; });

const METAL_V = /* glsl */`
  varying vec3 way, own, spot;
  void main() {
    way = normal; own = position;
    vec4 here = modelMatrix * vec4(position, 1.);
    spot = here.xyz;
    gl_Position = projectionMatrix * viewMatrix * here;
  }
`;
/** Polished chrome at night: dark, with a few sharp bands of light that slide as you walk. */
const METAL = /* glsl */`
  varying vec3 way, own, spot;
  float at(float x, float middle, float sharp) { float d = (x - middle) * sharp; return exp(-d * d); }
  void main() {
    vec3 n = normalize(way), eye = normalize(cameraPosition - spot);
    float t = n.x * .5 + n.y * .72 - eye.x * .35 + eye.y * .3 + .05 * sin(own.y * .9 + own.x * .6);
    float along = .72 + .28 * sin(own.y * .85 + own.x * .55 + 1.);
    float light = .07 + .13 * smoothstep(-.9, .9, t) + (.95 * at(t, .36, 6.5) + .42 * at(t, -.52, 9.) + .22 * at(t, -.02, 5.)) * along + .5 * at(t, .62, 15.);
    // The lanterns warm the sides turned to them.
    float lamp = distance(vec2(abs(own.x), own.y), vec2(8.4, 7.5));
    vec3 color = vec3(.9, .94, 1.) * light + vec3(1., .5, .16) * .5 * exp(-lamp * .55) * smoothstep(.1, .9, n.x * sign(own.x));
    gl_FragColor = vec4(color * (.45 + .55 * smoothstep(0., 4., own.y)), 1.);
    #include <colorspace_fragment>
  }
`;

/** One heavy chrome arch around the doorway, and the two posts that carry the sign. In metres. */
export function gateArch(keep: Keep, radius: number, spring: number, top: number, small: boolean) {
  const group = new THREE.Group();
  const archway = (grow: number): Spot[] => [[-radius - grow, 0], [-radius - grow, spring / 2],
    ...Array.from({ length: 49 }, (_, i): Spot => { const a = Math.PI * (1 - i / 48); return [Math.cos(a) * (radius + grow), spring + Math.sin(a) * (radius + grow)]; }),
    [radius + grow, spring / 2], [radius + grow, 0]];
  const chrome = keep(new THREE.ShaderMaterial({ vertexShader: METAL_V, fragmentShader: METAL, side: THREE.DoubleSide }));
  const add = (material: THREE.Material, bands: [Spot[], Spot[]][]) => {
    const into = { at: [] as number[], way: [] as number[] };
    for (const [path, section] of bands) band(path, section, into);
    const shape = keep(new THREE.BufferGeometry());
    shape.setAttribute('position', new THREE.Float32BufferAttribute(into.at, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(into.way, 3));
    group.add(new THREE.Mesh(shape, material));
  };
  const faces = small ? 14 : 28, posts = [-7.05, 7.05];
  add(chrome, [
    [archway(.52), round(.5, -.1, faces)],
    ...posts.flatMap((x): [Spot[], Spot[]][] => [
      [[[x, top], [x, 0]], round(.27, 0, faces)],
      // A collar under the sign and one at the foot.
      ...[top - 1.15, .35].map((y): [Spot[], Spot[]] => [[[x, y + .3], [x, y - .3]], round(.42, 0, faces)]),
    ]),
  ]);
  return group;
}
