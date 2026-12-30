import * as THREE from 'three';
import { controls } from './controls';

/** What polished metal shows of this street: the dark sky, the string of lamps overhead and the lit square low down. */
const METAL_V = /* glsl */`
  varying vec3 facing, spot, own;
  void main() {
    vec4 here = modelMatrix * vec4(position, 1.);
    facing = mat3(modelMatrix) * normal; spot = here.xyz; own = position;
    gl_Position = projectionMatrix * viewMatrix * here;
  }
`;
const METAL = /* glsl */`
  uniform vec3 colour; varying vec3 facing, spot, own;
  void main() {
    vec3 n = normalize(facing), eye = normalize(cameraPosition - spot), seen = reflect(-eye, n);
    // Brushed along its length, so a highlight breaks up a little.
    float brush = sin(own.x * 190.) * .5 + sin(own.x * 83. + 1.7) * .5, near = smoothstep(26., 8., distance(cameraPosition, spot));
    seen.y += brush * .018 * near;
    float sky = .035 + .1 * smoothstep(-.1, .95, seen.y);
    float lamps = exp(-pow((seen.y - .4) * 13., 2.)) * 1.7 + exp(-pow((seen.y - .74) * 16., 2.)) * 1.1;
    float square = exp(-pow((seen.y - .03) * 9., 2.)) * (.5 + .7 * smoothstep(.3, -1., seen.z));
    // Wet ground throws a little light back up.
    float ground = smoothstep(-.1, -.6, seen.y) * .2;
    float sheen = pow(1. - max(dot(n, eye), 0.), 4.);
    // Lights slide along the band, so it is never one even colour from top to bottom.
    float along = .55 + .45 * sin(spot.y * 1.15 + spot.z * .35 + dot(seen.xz, vec2(1.6, 2.1)));
    // The face looking down the street is lit by it, the cut edges by what is beside them.
    float face = .2 * pow(max(n.z, 0.), 2.) + .16 * max(n.y, 0.);
    float light = sky + (lamps + square) * (.45 + .75 * along) + ground + face * (.35 + along * 1.5);
    light *= .55 + .45 * smoothstep(0., 5.5, own.y);
    vec3 color = colour * light * 1.35 + vec3(1., .9, .74) * (pow(clamp(light - .55, 0., 1.), 1.6) * .75 + sheen * .12);
    gl_FragColor = vec4(color, 1.);
    #include <colorspace_fragment>
  }
`;

type Keep = <T extends { dispose: () => void }>(resource: T) => T;

/** One shared cabinet profile. The face at z=0 below the deck is reserved for
 * the original maker plate and open portal. Units are street metres. */
export function cabinets(keep: Keep, width: number, sill: number, screenHeight: number, small: boolean) {
  const half = width / 2, top = sill + screenHeight, crown = top + 2.54;
  const profile = new THREE.Shape();
  // Local profile coordinates are (depth, height).
  profile.moveTo(-5.4, 0);
  profile.lineTo(.18, 0);
  profile.lineTo(.18, 2.74);
  profile.bezierCurveTo(.18, 3.12, 1.69, 3.44, 1.69, 3.86);
  profile.quadraticCurveTo(1.69, 4.04, 1.46, 4.11);
  profile.lineTo(.4, sill + .1);
  profile.quadraticCurveTo(.18, sill + .16, .15, sill + .4);
  profile.lineTo(-.39, top - .38);
  profile.bezierCurveTo(-.49, top + .26, .95, top + .08, .95, top + .76);
  profile.lineTo(.95, crown - .47);
  profile.quadraticCurveTo(.95, crown, .46, crown);
  profile.lineTo(-3.85, crown);
  profile.quadraticCurveTo(-5.4, crown, -5.4, crown - 1.6);
  profile.closePath();

  // Bake the lighting into shared vertices. This keeps the street's unlit
  // renderer and avoids one material and draw call per button or rail.
  const shell: number[] = [], colours: number[] = [], rail: number[] = [], ways: number[] = [];
  const normal = new THREE.Vector3(), key = new THREE.Vector3(-.35, .76, .55).normalize();
  const gleam = new THREE.Vector3(-.28, .61, .74).normalize();
  function add(shape: THREE.BufferGeometry, hex: number, trim = false, gloss = 0) {
    const pos = shape.getAttribute('position'), normals = shape.getAttribute('normal');
    const paint = new THREE.Color(hex);
    for (let i = 0; i < (shape.index?.count ?? pos.count); i++) {
      const j = shape.index ? shape.index.getX(i) : i;
      normal.set(normals.getX(j), normals.getY(j), normals.getZ(j));
      if (trim) { rail.push(pos.getX(j), pos.getY(j), pos.getZ(j)); ways.push(normal.x, normal.y, normal.z); continue; }
      const light = .23 + .8 * Math.max(0, normal.dot(key)) + .15 * Math.abs(normal.x);
      const shine = gloss * (Math.pow(Math.max(0, normal.dot(gleam)), 24)
        + .7 * Math.pow(Math.max(0, normal.y * .84 + normal.z * .54), 45));
      shell.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      colours.push(paint.r * light + shine, paint.g * light + shine, paint.b * light + shine);
    }
    shape.dispose();
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number, tilt = 0, trim = false) =>
    add(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), colour, trim);
  const dark = 0x171922, metal = 0x67718b, black = 0x080811;
  const lip = profile.getPoints(8);
  /** A flat metal band along the front, with its edges cut off at an angle. Every face is flat across, so each takes its own light. */
  const run = lip.slice(1, -1), across = [[-.19, -.08], [-.19, .055], [-.125, .12], [.125, .12], [.19, .055], [.19, -.08]];
  const outward = run.map((_, i) => {
    const from = run[Math.max(0, i - 1)], to = run[Math.min(run.length - 1, i + 1)];
    return new THREE.Vector2(to.y - from.y, from.x - to.x).normalize();
  });
  const edging = (x: number) => {
    for (let i = 1; i < run.length; i++) for (let k = 1; k < across.length; k++) {
      const [u0, v0] = across[k - 1], [u1, v1] = across[k], long = Math.hypot(u1 - u0, v1 - v0), nx = -(v1 - v0) / long, nv = (u1 - u0) / long;
      for (const [j, u, v] of [[i - 1, u0, v0], [i - 1, u1, v1], [i, u1, v1], [i - 1, u0, v0], [i, u1, v1], [i, u0, v0]]) {
        const { x: depth, y: height } = run[j], out = outward[j];
        rail.push(x + u, height + out.y * v, depth + .03 + out.x * v);
        ways.push(nx, out.y * nv, out.x * nv);
      }
    }
  };
  for (const side of [-1, 1]) {
    const x = side * (half - .14);
    add(new THREE.ExtrudeGeometry(profile, { depth: .2, bevelSize: .04, bevelThickness: .04,
      bevelSegments: 2, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(x + .1, 0, 0), dark);
    edging(x);
  }
  box(width - .4, crown - 1.5, .15, 0, (crown - 1.5) / 2, -5.29, black);
  box(width - .5, .25, 4.3, 0, crown - .18, -1.82, dark);
  box(width - .5, 2.17, 1.65, 0, top + 1.32, -.16, dark);
  for (const y of [top + .38, crown - .25]) box(width - .48, .052, .08, 0, y, .69, 0xffffff, 0, true);
  const controlDeck = controls(keep, sill - .38, small);
  box(width - .48, .24, .16, 0, 3.777, 1.55, dark);
  box(width - .48, .038, .05, 0, 3.897, 1.63, metal);
  box(width - .52, .035, .04, 0, 3.673, 1.63, 0xffffff, 0, true);
  box(width - .5, .12, 1.85, 0, 3.65, .65, black);
  for (const x of [-4.94, 4.94]) for (const y of [.23, 3.32]) {
    add(new THREE.SphereGeometry(.067, 10, 8).scale(1, 1, .48).translate(x, y, .008), metal, false, .6);
  }
  const geometry = (positions: number[], rgb: number[]) => {
    const shape = keep(new THREE.BufferGeometry());
    shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    return shape;
  };
  const body = geometry(shell, colours), edge = keep(new THREE.BufferGeometry());
  edge.setAttribute('position', new THREE.Float32BufferAttribute(rail, 3));
  edge.setAttribute('normal', new THREE.Float32BufferAttribute(ways, 3));
  const solid = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
  // Print the game's own cover on the two shaped outer panels.
  const sideArt = keep(new THREE.ShapeGeometry(profile, 8));
  const xy = sideArt.getAttribute('position'), uv = sideArt.getAttribute('uv');
  for (let i = 0; i < xy.count; i++) uv.setXY(i, .5 + (xy.getX(i) + 2.2) / (crown * 16 / 9), xy.getY(i) / crown);
  sideArt.rotateY(-Math.PI / 2);
  const otherSide = keep(sideArt.clone());
  const otherUV = otherSide.getAttribute('uv');
  for (let i = 0; i < otherUV.count; i++) otherUV.setX(i, 1 - otherUV.getX(i));
  return (group: THREE.Group, poster: THREE.Texture, id: string) => {
    const metal = new THREE.Color(), accent = keep(new THREE.ShaderMaterial({ uniforms: { colour: { value: metal } }, vertexShader: METAL_V, fragmentShader: METAL, side: THREE.DoubleSide }));
    const print = keep(new THREE.MeshBasicMaterial({ map: poster, color: 0xa3a1b4, side: THREE.DoubleSide }));
    const deck = controlDeck();
    // Too small to be made out in the puddles of a phone.
    deck.userData.floor = small;
    group.add(new THREE.Mesh(body, solid), new THREE.Mesh(edge, accent), deck);
    for (const side of [-1, 1]) {
      const art = new THREE.Mesh(side < 0 ? sideArt : otherSide, print);
      art.position.x = side * (half + .004);
      group.add(art);
    }
    return (colour: THREE.Color) => {
      if (id === 'tide-crown') metal.setHex(0xe0942c);
      else if (id === 'street-slayer') metal.setHex(0xe0247f);
      else metal.copy(colour);
      // Metal takes less colour than light does.
      const grey = metal.r * .3 + metal.g * .59 + metal.b * .11;
      metal.lerp(new THREE.Color(grey, grey, grey), .06);
    };
  };
}
