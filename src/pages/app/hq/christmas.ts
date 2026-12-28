import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { annex, desks, standing, table } from './floor';
import { airy, at, bake, block, ease, matte, put, surface } from './kit';
import { jumpers } from './jumpers';
import { show } from './lightshow';
import { mark } from './mark';
import { onAir, RADIO, songs } from './radio';
import { turned } from './screens';
import { ceiling, dome } from './station';
import { TV } from './tv';
import { glass } from './wall';

/** Where the tree stands, and how much room it needs. In the bay between two desks, so it covers nothing you read. */
const pine = { x: 5.6, z: 1.05, reach: 1.5, height: 4.35 };

const warm = '#ffc98a', bright = '#fff0d2', scarlet = '#ff3b3b', leaf = '#54e08a', amber = '#ffa32e';
const seeded = (n: number) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

/** Everything festive in the room. Hundreds of twigs, lights and baubles, each kind drawn in one go. */
export function christmas(scene: T.Scene, compact: boolean, still: boolean) {
  const root = new T.Group(), solid = new T.Group(); scene.add(root, solid);
  const red = matte(0xc01f2c, 0.42), velvet = matte(0xb0182a, 0.85), gold = matte(0xe2ad3c, 0.2, 0.95), snow = matte(0xf4f7fd, 0.95), cream = matte(0xf6ecd8, 0.8), wood = matte(0x5b3a22, 0.85);
  const twigs: { pose: T.Matrix4; tint: T.Color }[] = [], bulbs: { spot: T.Vector3; size: number; color: string; beat: number }[] = [], balls: { spot: T.Vector3; size: number; color: string }[] = [];
  const pose = new T.Object3D(), up = at(0, 1, 0);
  let count = 0;
  const twig = (spot: T.Vector3, way: T.Vector3, size: number, frost = 0) => {
    count++; pose.position.copy(spot); pose.quaternion.setFromUnitVectors(up, way.clone().normalize()); pose.rotateY(count * 2.4); pose.scale.setScalar(size); pose.updateMatrix();
    twigs.push({ pose: pose.matrix.clone(), tint: new T.Color([0x1f7a40, 0x2f9650, 0x18633a, 0x46a85a][count % 4]).lerp(new T.Color(0xe8f1fa), frost * seeded(count)) });
  };
  const bulb = (spot: T.Vector3, size: number, color: string) => bulbs.push({ spot, size, color, beat: seeded(bulbs.length + 40) });
  const ball = (spot: T.Vector3, size: number, color: string) => balls.push({ spot, size, color });
  const party = (i: number) => [warm, bright, scarlet, warm, amber, warm, leaf, bright][i % 8];

  /** A garland along a line: twigs all round it, lights wound through, a bauble now and then. */
  function garland(line: T.Curve<T.Vector3>, thick: number, { lights = 0.13, light = 0.013, ball: apart = 0.55, big = 0.035 } = {}) {
    const long = line.getLength(), many = Math.round(long / thick * (compact ? 2.6 : 4.6)), side = at(), over = at();
    for (let i = 0; i < many; i++) {
      const t = (i + 0.5) / many, along = line.getTangentAt(t), a = i * 2.39996; side.set(along.z, 0, -along.x); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize(); over.crossVectors(along, side);
      const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
      twig(line.getPointAt(t).addScaledVector(out, thick * 0.12), out.addScaledVector(along, i % 2 ? 0.8 : -0.8), thick * (0.85 + 0.35 * seeded(i)), 0.2);
    }
    const ring = (n: number, a: number, r: number) => { const along = line.getTangentAt(n); side.set(along.z, 0, -along.x); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize(); over.crossVectors(along, side); return line.getPointAt(n).addScaledVector(side, Math.cos(a) * r).addScaledVector(over, Math.sin(a) * r); };
    if (lights) for (let i = 0, n = Math.round(long / lights); i < n; i++) bulb(ring((i + 0.5) / n, i * 1.9, thick * 0.72), light, party(i));
    if (apart) for (let i = 0, n = Math.max(1, Math.round(long / apart)); i < n; i++) ball(ring((i + 0.5) / n, -Math.PI / 2 + Math.sin(i * 9) * 0.6, thick * 0.55).add(at(0, -big * 0.8, 0)), big * (0.8 + 0.4 * seeded(i + 5)), ['#c4202e', '#e2ad3c', '#eef2f8'][i % 3]);
  }
  /** From one hook to the next, hanging by this much in the middle. */
  const swag = (a: T.Vector3, b: T.Vector3, drop: number) => new T.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).add(at(0, -2 * drop, 0)), b);
  /** A velvet bow with two tails, facing `turn`. */
  function bow(spot: T.Vector3, size: number, turn = 0, cloth: T.Material = velvet) {
    const knot = new T.Group(); knot.position.copy(spot); knot.rotation.y = turn; knot.scale.setScalar(size); solid.add(knot);
    for (const s of [1, -1]) {
      put(knot, new T.TorusGeometry(0.36, 0.13, 6, 14).scale(1.25, 0.82, 0.8), cloth, s * 0.5, 0.1, 0, 0, s * 0.35, s * 0.32);
      put(knot, block(0.24, 0.95, 0.05, 0.02), cloth, s * 0.27, -0.56, 0, 0, 0, s * 0.3);
    }
    put(knot, new T.SphereGeometry(0.19, 14, 10), cloth, 0, 0.02, 0.05);
  }

  // The tree: tiers of branches, thick and a little frosted at the ends.
  const { x: px, z: pz, height } = pine, foot = 0.62, tiers = 9;
  put(solid, new T.CylinderGeometry(0.1, 0.14, 0.7, 14), wood, px, 0.45, pz);
  put(solid, new T.CylinderGeometry(0.36, 0.28, 0.42, 32), red, px, 0.21, pz); put(solid, new T.TorusGeometry(0.36, 0.022, 8, 40).rotateX(Math.PI / 2), gold, px, 0.42, pz); put(solid, new T.ConeGeometry(0.62, height - 0.7, 20), matte(0x0d2a1a, 1), px, foot + (height - 0.7) / 2, pz);
  const width = (t: number) => { const tier = t * tiers, part = tier - Math.floor(tier); return (1.16 * (1 - t) + 0.05) * (1.08 - part * 0.3); };
  for (let i = 0, many = compact ? 1300 : 3000; i < many; i++) {
    const t = 1 - Math.sqrt(1 - (i + 0.5) / many), a = i * 2.39996, r = width(t) * (0.72 + 0.2 * seeded(i)), size = 0.36 - t * 0.17;
    twig(at(px + Math.cos(a) * r, foot + t * (height - 0.62), pz + Math.sin(a) * r), at(Math.cos(a), t > 0.94 ? 1.2 : -0.12 + 0.5 * seeded(i + 9), Math.sin(a)), size * (compact ? 1.3 : 1), 0.16);
  }
  const onTree = (t: number, a: number, more = 0.1) => { const r = width(t) + more; return at(px + Math.cos(a) * r, foot + t * (height - 0.62), pz + Math.sin(a) * r); };
  for (let i = 0, many = compact ? 210 : 340; i < many; i++) { const t = 1 - Math.sqrt(1 - (i + 0.5) / many * 0.985); bulb(onTree(t, i * 2.39996 + 1, 0.12), 0.03 - t * 0.008, party(i)); }
  for (let i = 0; i < 96; i++) { const t = 1 - Math.sqrt(1 - (i + 0.5) / 96 * 0.95); ball(onTree(t, i * 2.39996 + 2.2, 0.1), (0.075 - t * 0.03) * (0.8 + 0.4 * seeded(i + 70)), ['#c4202e', '#e2ad3c', '#c4202e', '#eef2f8', '#6a4fb3', '#e2ad3c', '#2f6fb0'][i % 7]); }
  // Gold beads wound round it from the bottom to the top.
  for (let i = 0, many = compact ? 220 : 420; i < many; i++) { const t = i / many * 0.94; ball(onTree(t, Math.sqrt(t) * Math.PI * 2 * 7, 0.13).add(at(0, Math.sin(i * 0.52) * 0.03, 0)), 0.017, '#f0c45a'); }
  // On top a gold star, and in the star the mark.
  const spike = new T.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.17 : 0.38, a = i / 10 * Math.PI * 2 + Math.PI / 2; return new T.Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
  const crown = new T.Group(); crown.position.set(px, height + 0.34, pz); crown.rotation.y = -0.6; root.add(crown);
  put(crown, new T.ExtrudeGeometry(spike, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.035, bevelSegments: 2 }).translate(0, 0, -0.025), matte(0xffb62e, 0.24, 0.7, { emissive: 0xff9a1c, emissiveIntensity: 0.55 }));
  const badge = new T.Mesh(new T.ShapeGeometry(mark(), 10).scale(3.1, 3.1, 1), new T.MeshBasicMaterial({ color: new T.Color(1.9, 1.75, 1.4), side: T.DoubleSide })); badge.position.z = 0.064; crown.add(badge);

  // Presents under it, one from each of them and a few from nobody knows whom.
  const papers = ['#6a4fb3', '#e8eef8', '#1f6d47', '#c3202f', '#59616f', '#e2ad3c', '#2f6fb0', '#f6ecd8', '#c3202f', '#1f6d47'], ribbons = [cream, red, red, gold, cream, red, gold, red, cream, gold];
  papers.forEach((paper, i) => {
    const a = 1.15 + i * 0.29, r = i % 2 ? 1.36 : 0.94, w = 0.26 + 0.16 * seeded(i + 2), h = 0.18 + 0.2 * seeded(i + 11), d = 0.24 + 0.14 * seeded(i + 21), box = new T.Group();
    box.position.set(px + Math.cos(a) * r, 0, pz + Math.sin(a) * r); box.rotation.y = i * 1.3; solid.add(box);
    put(box, block(w, h, d, 0.012), matte(paper, 0.4), 0, h / 2, 0); put(box, block(w + 0.006, h + 0.006, 0.045, 0.004), ribbons[i], 0, h / 2, 0); put(box, block(0.045, h + 0.006, d + 0.006, 0.004), ribbons[i], 0, h / 2, 0);
    for (const s of [1, -1]) put(box, new T.TorusGeometry(0.042, 0.014, 7, 18).scale(1.3, 1, 1), ribbons[i], s * 0.05, h + 0.034, 0, 0, 0.4, s * 0.5);
  });

  // The desks: a garland along the front, a stocking in the colour of its owner, and lights on the screen.
  desks.forEach(({ x, z }, i) => {
    const s = Math.sign(x), front = z + 0.6, spots = [-1.3, -0.44, 0.44, 1.3].map(u => at(x + u, 0.846, front));
    for (let k = 0; k < 3; k++) garland(swag(spots[k], spots[k + 1], 0.055), 0.07, { lights: 0.105, light: 0.0085, ball: 0.29, big: 0.021 });
    for (const u of [0, 3]) bow(spots[u].clone().add(at(0, 0.005, 0.055)), 0.085);
    const mx = x + s * 0.54, yaw = s * turned, corner = (u: number, y: number) => at(mx + u * Math.cos(yaw) + 0.028 * Math.sin(yaw), y, z - u * Math.sin(yaw) + 0.028 * Math.cos(yaw));
    for (let k = 0; k < 5; k++) { const line = swag(corner(-0.69 + k * 0.276, 1.758), corner(-0.69 + (k + 1) * 0.276, 1.758), 0.018); for (let n = 0; n < 6; n++) bulb(line.getPoint((n + 0.5) / 6), 0.0085, party(k * 6 + n)); }
    // Hung on the side of the aisle, where you walk by.
    const sock = new T.Shape(); sock.moveTo(-0.062, 0); sock.lineTo(-0.058, -0.2); sock.bezierCurveTo(-0.058, -0.25, -0.066, -0.3, -0.02, -0.318); sock.lineTo(0.085, -0.33); sock.bezierCurveTo(0.135, -0.33, 0.145, -0.262, 0.098, -0.245); sock.bezierCurveTo(0.072, -0.236, 0.06, -0.218, 0.06, -0.19); sock.lineTo(0.062, 0); sock.closePath();
    const hung = new T.Group(); hung.position.set(x - s * 1.08, 0.79, front + 0.035); hung.rotation.set(0.05, s * -0.12, s * 0.05); solid.add(hung);
    const knitted = { bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.016, bevelSegments: 3, curveSegments: 10 }, wool = matte(jumpers[i]?.base ?? '#17191f', 0.95), rim = i === 1 ? velvet : snow;
    put(hung, new T.ExtrudeGeometry(sock, { depth: 0.022, ...knitted }), wool); put(hung, block(0.165, 0.075, 0.07, 0.026), rim, 0, -0.012, 0.012);
    put(hung, new T.SphereGeometry(0.042, 14, 10).scale(1, 0.95, 0.72), rim, 0.094, -0.287, 0.012); put(hung, new T.SphereGeometry(0.04, 14, 10).scale(1, 0.95, 0.75), rim, -0.028, -0.284, 0.012);
    // Something to unwrap looks out at the top.
    put(hung, new T.TorusGeometry(0.026, 0.0085, 7, 16, Math.PI), i % 2 ? snow : red, 0.012, 0.085, 0.012); put(hung, new T.CylinderGeometry(0.0085, 0.0085, 0.075, 8), i % 2 ? snow : red, -0.014, 0.05, 0.012); put(hung, new T.CylinderGeometry(0.0085, 0.0085, 0.02, 8), i % 2 ? snow : red, 0.038, 0.076, 0.012);
  });

  // A radio on the desk of the one who runs the place. What is on, and who plays it, is on the front.
  const set = new T.Group(), dial = surface(512, 128); set.position.set(RADIO.x, RADIO.y, RADIO.z); set.rotation.y = 0.1; root.add(set);
  const body = new T.Group(), brass = matte(0xd6a842, 0.26, 0.9), walnut = matte(0x6d3a1e, 0.4), linen = matte(0xcdb88d, 0.95); set.add(body);
  put(body, block(0.27, 0.165, 0.1, 0.022), walnut, 0, 0.09); put(body, block(0.244, 0.076, 0.006, 0.008), linen, 0, 0.127, 0.0495); put(body, block(0.2, 0.05, 0.005, 0.005), brass, -0.014, 0.053, 0.0495);
  for (let i = 0; i < 9; i++) put(body, block(0.004, 0.068, 0.004, 0.001), walnut, -0.1 + i * 0.025, 0.127, 0.0535);
  put(body, new T.CylinderGeometry(0.014, 0.015, 0.014, 20), brass, 0.108, 0.053, 0.055, Math.PI / 2);
  for (const s of [-1, 1]) put(body, block(0.02, 0.012, 0.07, 0.003), brass, s * 0.1, 0.005);
  put(body, new T.TorusGeometry(0.075, 0.005, 7, 24, Math.PI).scale(1, 0.5, 1), brass, 0, 0.17); put(body, new T.CylinderGeometry(0.0018, 0.0024, 0.24, 6), brass, 0.145, 0.275, -0.03, 0, 0, -0.22); put(body, new T.SphereGeometry(0.008, 12, 8), red, 0.171, 0.392, -0.03);
  // A sprig of holly on the corner.
  for (const s of [-1, 1]) put(body, new T.SphereGeometry(0.022, 10, 6).scale(1.5, 0.25, 0.7), matte(0x1f7a40, 0.5), -0.1 + s * 0.022, 0.178, 0.02, 0, s * 0.5, s * 0.25);
  for (let i = 0; i < 3; i++) put(body, new T.SphereGeometry(0.009, 10, 8), red, -0.1 + Math.cos(i * 2.1) * 0.009, 0.186, 0.022 + Math.sin(i * 2.1) * 0.009);
  bake(body);
  const window = new T.Mesh(new T.PlaneGeometry(0.19, 0.0475), new T.MeshBasicMaterial({ map: dial.map })); window.position.set(-0.014, 0.053, 0.0525); set.add(window);
  let shown = -1;
  const announce = () => {
    const { index } = onAir(); if (index === shown) return; shown = index;
    const g = dial.ctx, { title, by } = songs[index], shade = g.createLinearGradient(0, 0, 0, 128); shade.addColorStop(0, '#ffcf7d'); shade.addColorStop(1, '#f2a441');
    g.fillStyle = shade; g.fillRect(0, 0, 512, 128); g.textAlign = 'center'; g.fillStyle = '#3a1d08';
    g.font = '800 44px Manrope, system-ui, sans-serif'; g.fillText(title, 256, 58, 484); g.font = '600 32px Manrope, system-ui, sans-serif'; g.fillText(by, 256, 102, 484); dial.map.needsUpdate = true;
  };
  announce();

  // The wall wears one along the top, clear of the words.
  const hooks = Array.from({ length: 5 }, (_, i) => { const x = (i - 2) / 2 * (glass.width / 2 - 0.12); return at(x, glass.y + glass.height / 2 + 0.05, glass.z + 0.042 * x * x + 0.08); });
  hooks.slice(1).forEach((hook, i) => garland(swag(hooks[i], hook, 0.16), 0.17, { lights: 0.17, light: 0.021, ball: 0.62, big: 0.062 }));
  hooks.forEach((hook, i) => bow(hook.clone().add(at(0, 0, 0.13)), i % 4 ? 0.2 : 0.27, (2 - i) * 0.24));

  // Round the building, one bay longer at the back: lights along every rib, and garlands from rib to rib over the city.
  const bays = Math.round(annex / 2.4), lip = dome.slice(1).map(([x, y]) => at(x - 0.17, y - (y > 7 ? 0.17 : 0))), ribs = new T.CurvePath<T.Vector3>(), corners = [...lip.map(({ x, y }) => at(-x, y)), ...[...lip].reverse()];
  corners.slice(1).forEach((corner, i) => ribs.add(new T.LineCurve3(corners[i], corner)));
  const perRib = Math.round(ribs.getLength() / (compact ? 0.46 : 0.3));
  for (let rib = -4 - bays; rib <= 4; rib++) for (let i = 0; i <= perRib; i++) bulb(ribs.getPointAt(i / perRib).setZ(rib * 2.4), 0.036, i % 10 === 4 ? scarlet : i % 10 === 9 ? leaf : i % 3 ? warm : bright);
  for (const s of [-1, 1]) for (let i = -4 - bays; i < 4; i++) garland(swag(at(s * 7.82, 4.28, i * 2.4 + 0.16), at(s * 7.82, 4.28, (i + 1) * 2.4 - 0.16), 0.34), 0.15, { lights: 0.24, light: 0.02, ball: 0.62, big: 0.058 });
  for (const s of [-1, 1]) for (let i = -3 - bays; i <= 3; i++) bow(at(s * 7.74, 4.3, i * 2.4), 0.2, s * -Math.PI / 2);

  // Great baubles and stars hang from the roof, either side of the aisle.
  const thread = matte(0xe8d9a8, 0.4, 0.6);
  for (const [x, y, z, size, color] of [[-3.3, 5.75, -3.6, 0.3, '#c4202e'], [-4.3, 6.35, -1.4, 0.22, '#e2ad3c'], [-2.5, 6.5, -5.4, 0.2, '#eef2f8'], [3.1, 5.95, -3.2, 0.27, '#e2ad3c'], [4.1, 6.4, -0.6, 0.31, '#c4202e'], [2.4, 6.65, -5.6, 0.2, '#6a4fb3'], [-3.5, 5.6, 3.4, 0.28, '#6a4fb3'], [3.6, 5.5, 4.2, 0.26, '#c4202e'], [2.7, 6.2, 6.4, 0.2, '#eef2f8'], [-2.6, 6.2, 6.2, 0.23, '#e2ad3c']] as [number, number, number, number, string][]) {
    ball(at(x, y, z), size, color); put(solid, new T.CylinderGeometry(size * 0.2, size * 0.2, size * 0.22, 14), gold, x, y + size * 1.06, z);
    const roof = ceiling(x); put(solid, new T.CylinderGeometry(0.006, 0.006, roof - y - size, 5), thread, x, (roof + y + size) / 2, z);
  }

  // The door you came in by: a wreath round the mark, a garland over the arch, and two candy canes.
  const wreath = new T.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => at(Math.cos(i / 24 * Math.PI * 2) * 0.7, 1.55 + Math.sin(i / 24 * Math.PI * 2) * 0.7, 9.02)), true);
  garland(wreath, 0.16, { lights: 0.13, light: 0.013, ball: 0.4, big: 0.042 }); bow(at(0, 0.86, 8.9), 0.24, Math.PI);
  garland(new T.CatmullRomCurve3([[-1.52, 0.1], [-1.52, 1.4], [-1.52, 2.5], [-1.02, 3.04], [0, 3.06], [1.02, 3.04], [1.52, 2.5], [1.52, 1.4], [1.52, 0.1]].map(([x, y]) => at(x, y, 8.98)), false, 'catmullrom', 0.3), 0.14, { lights: 0.17, light: 0.017, ball: 0.5, big: 0.048 });
  const cane = new T.CatmullRomCurve3([at(0, 0, 0), at(0, 0.6, 0), at(0, 1.18, 0), at(0.05, 1.42, 0), at(0.2, 1.53, 0), at(0.35, 1.44, 0), at(0.4, 1.25, 0)]);
  for (const s of [-1, 1]) {
    const stick = new T.Group(); stick.position.set(s * 2.05, 0, 8.72); stick.scale.set(s, 1, 1); solid.add(stick);
    const shape = new T.TubeGeometry(cane, 96, 0.062, 18).toNonIndexed(), uv = shape.attributes.uv, tints = new Float32Array(uv.count * 3), one = new T.Color('#c3202f'), two = new T.Color('#f7f3ea');
    for (let i = 0; i < uv.count; i += 3) { const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, v = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3, tint = (u * 9 + v) % 1 < 0.45 ? one : two; for (let k = 0; k < 3; k++) tint.toArray(tints, (i + k) * 3); }
    shape.setAttribute('color', new T.BufferAttribute(tints, 3)); put(stick, shape, matte(0xffffff, 0.22, 0, { vertexColors: true, side: T.DoubleSide })); bow(at(s * 2.05, 1.02, 8.63), 0.15, Math.PI);
  }
  // And one over the television.
  const above = [-1, 0, 1].map(u => at(TV.x + u * TV.width / 2, TV.y + TV.height / 2 + 0.1, TV.z - 0.06));
  above.slice(1).forEach((hook, i) => garland(swag(above[i], hook, 0.13), 0.16, { lights: 0.17, light: 0.021, ball: 0.6, big: 0.058 })); above.forEach(hook => bow(hook.clone().add(at(0, 0, -0.13)), 0.24, Math.PI));

  // The plants join in: a bow on every pot and a few lights in the leaves.
  for (const s of [-1, 1]) for (const z of [-7.95, -0.22, 5.05]) {
    bow(at(s * 6.21, 0.6, z), 0.13, s * -Math.PI / 2);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.12 + 0.3 * seeded(i + z); bulb(at(s * 6.5 + Math.cos(a) * r, 0.95 + 0.45 * seeded(i + 31) - r * 0.4, z + Math.sin(a) * r), 0.012, party(i)); }
  }

  // Dessert: a gingerbread house, glued with icing.
  const home = new T.Group(), bread = matte(0xa9652f, 0.9), icing = matte(0xfdf8ee, 0.7); home.position.set(table.x - 0.02, 1.0175, table.z + 0.37); home.rotation.y = 2.7; solid.add(home);
  const gable = new T.Shape([[-0.085, 0], [0.085, 0], [0.085, 0.095], [0, 0.185], [-0.085, 0.095]].map(([x, y]) => new T.Vector2(x, y)));
  put(home, new T.CylinderGeometry(0.17, 0.165, 0.01, 32), snow, 0, 0.005, 0); put(home, new T.ExtrudeGeometry(gable, { depth: 0.15, bevelEnabled: false }), bread, 0, 0.01, -0.075);
  for (const s of [-1, 1]) { put(home, block(0.145, 0.016, 0.19, 0.007), icing, s * 0.055, 0.153, 0, 0, 0, s * -0.815); for (let i = 0; i < 9; i++) put(home, new T.SphereGeometry(0.0105, 8, 6), i % 2 ? red : gold, s * (0.03 + (i % 3) * 0.028), 0.186 - (i % 3) * 0.03, -0.06 + Math.floor(i / 3) * 0.06); }
  put(home, block(0.042, 0.068, 0.006, 0.003), wood, 0, 0.044, 0.077); for (const s of [-1, 1]) put(home, block(0.028, 0.028, 0.006, 0.003), matte(0xffcf70, 0.4, 0, { emissive: 0xffa030, emissiveIntensity: 1.3 }), s * 0.054, 0.066, 0.077); put(home, block(0.03, 0.06, 0.03, 0.004), bread, 0.045, 0.19, -0.03); put(home, block(0.036, 0.014, 0.036, 0.005), icing, 0.045, 0.222, -0.03);

  // Snow lies along the outside of the glass, deepest in the corners.
  const drift = (from: T.Vector3, to: T.Vector3, out: T.Vector3) => {
    const many = Math.round(from.distanceTo(to) * 7), spots: number[] = [], faces: number[] = [], profile: [number, number][] = [[0, 0], [0.02, 0.72], [0.09, 1], [0.2, 0.92], [0.42, 0]];
    for (let i = 0; i <= many; i++) { const base = from.clone().lerp(to, i / many), bay = Math.abs(((base.z || base.x) / 2.4 + 100) % 1 - 0.5) * 2, high = 0.1 + 0.26 * bay ** 3 + 0.05 * Math.sin(i * 0.41) + 0.035 * Math.sin(i * 1.13 + 2); for (const [d, h] of profile) { const p = base.clone().addScaledVector(out, d); spots.push(p.x, p.y + h * high, p.z); } }
    for (let i = 0; i < many; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 5; faces.push(a, b, a + 1, a + 1, b, b + 1); }
    const shape = new T.BufferGeometry(); shape.setAttribute('position', new T.Float32BufferAttribute(spots, 3)); shape.setIndex(faces); shape.computeVertexNormals(); return shape;
  };
  const drifts = [drift(at(8.2, 1.46, -9.6 - annex), at(8.2, 1.46, 9.6), at(1)), drift(at(-8.2, 1.46, -9.6 - annex), at(-8.2, 1.46, 9.6), at(-1)), drift(at(-7.9, 1.3, -9.75 - annex), at(7.9, 1.3, -9.75 - annex), at(0, 0, -1)), drift(at(-7.9, 1.3, 9.75), at(7.9, 1.3, 9.75), at(0, 0, 1))];
  root.add(new T.Mesh(mergeGeometries(drifts), matte(0xdfe9f7, 1, 0, { side: T.DoubleSide, emissive: 0x5f7fa6, emissiveIntensity: 0.32 })));

  // Twigs, lights and baubles go to the graphics card.
  const needle = mergeGeometries(Array.from({ length: 9 }, (_, i) => {
    const one = new T.ConeGeometry(0.06, 0.74, 3, 1, true).translate(0, 0.37, 0), tone = new Float32Array(one.attributes.position.count * 3), from = one.attributes.position;
    for (let k = 0; k < from.count; k++) tone.fill(0.55 + 0.75 * from.getY(k), k * 3, k * 3 + 3);
    one.setAttribute('color', new T.BufferAttribute(tone, 3)); return i ? one.rotateX(0.5 + (i % 3) * 0.26).translate(0, (i % 4) * 0.13, 0).rotateY(i * 2.39996) : one.scale(1, 1.25, 1);
  }));
  const green = new T.InstancedMesh(needle, new T.MeshStandardMaterial({ roughness: 0.78, vertexColors: true, side: T.DoubleSide }), twigs.length);
  twigs.forEach(({ pose: where, tint }, i) => { green.setMatrixAt(i, where); green.setColorAt(i, tint); }); green.receiveShadow = true; green.frustumCulled = false; root.add(green);
  // Beads and small baubles are too far from anyone to need a fine shape.
  const tint = new T.Color(), polished = new T.MeshStandardMaterial({ roughness: 0.16, metalness: 0.62 });
  for (const [some, wide, high] of [[balls.filter(({ size }) => size < 0.03), 7, 5], [balls.filter(({ size }) => size >= 0.03 && size < 0.15), compact ? 10 : 14, compact ? 7 : 9], [balls.filter(({ size }) => size >= 0.15), 28, 18]] as const) {
    const shiny = new T.InstancedMesh(new T.SphereGeometry(1, wide, high), polished, some.length);
    some.forEach(({ spot, size, color }, i) => { shiny.setMatrixAt(i, pose.matrix.makeScale(size, size, size).setPosition(spot)); shiny.setColorAt(i, tint.set(color)); }); shiny.frustumCulled = false; root.add(shiny);
  }
  const time = { value: 0 }, calm = { value: still ? 0 : 1 };
  const glows = new T.InstancedMesh(new T.IcosahedronGeometry(1, compact ? 0 : 1), new T.ShaderMaterial({
    uniforms: { time, calm, party: show.party, beat: show.beat, one: show.one, two: show.two },
    vertexShader: `attribute vec4 lamp; uniform float time, calm, party, beat; uniform vec3 one, two; varying vec3 ink, way, face;
      void main() { vec4 spot = modelViewMatrix * instanceMatrix * vec4(position, 1.); way = normalize(-spot.xyz); face = normalize(mat3(modelViewMatrix) * position);
        // Each glows up and down in its own time. At a party they all take the colours of the song.
        float slow = 1. - calm * .5 * smoothstep(-.1, 1., sin(time * (.7 + lamp.w * .9) + lamp.w * 44.));
        ink = mix(lamp.rgb * slow, mix(one, two, step(.5, fract(lamp.w * 7. + floor(beat) * .5))) * (1.3 - .7 * fract(beat)), party); gl_Position = projectionMatrix * spot; }`,
    fragmentShader: 'varying vec3 ink, way, face; void main() { float core = pow(max(dot(normalize(way), normalize(face)), 0.), 1.5); gl_FragColor = vec4(ink * (.75 + 1.9 * core) + vec3(.7) * pow(core, 6.) * dot(ink, vec3(.33)), 1.); }',
  }), bulbs.length), lamps = new Float32Array(bulbs.length * 4);
  bulbs.forEach(({ spot, size, color, beat }, i) => { glows.setMatrixAt(i, pose.matrix.makeScale(size, size * 1.25, size).setPosition(spot)); tint.set(color).toArray(lamps, i * 4); lamps[i * 4 + 3] = beat; });
  glows.geometry.setAttribute('lamp', new T.InstancedBufferAttribute(lamps, 4)); glows.frustumCulled = false; root.add(airy(glows));
  bake(solid);

  // Warm light on the floor round the tree.
  const pool = surface(128, 128), ramp = pool.ctx.createRadialGradient(64, 64, 6, 64, 64, 64); ramp.addColorStop(0, '#ffb45ecc'); ramp.addColorStop(0.45, '#ff9a4044'); ramp.addColorStop(1, '#ff8a3000'); pool.ctx.fillStyle = ramp; pool.ctx.fillRect(0, 0, 128, 128);
  const soft = (w: number, h: number, power: number) => airy(new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: pool.map, transparent: true, opacity: power, depthWrite: false, blending: T.AdditiveBlending })));
  const rug = soft(5.2, 5.2, 0.42); rug.rotation.x = -Math.PI / 2; rug.position.set(px, 0.018, pz); root.add(rug);

  // Snow falls all round the glass and never inside it, as if someone had shaken the building.
  const flakes = compact ? 1500 : 3600, from = new Float32Array(flakes * 3), drop = new Float32Array(flakes * 3);
  for (let i = 0; i < flakes; i++) {
    const roof = i % 5 === 0, a = seeded(i) * Math.PI * 2, far = 1 + 3.2 * seeded(i + 0.3) ** 1.7;
    if (roof) from.set([(seeded(i + 0.1) - 0.5) * 17, 0, (seeded(i + 0.2) - 0.5) * (20 + annex) - annex / 2], i * 3);
    else { const x = Math.cos(a), z = Math.sin(a), edge = 1 / Math.max(Math.abs(x) / 9, Math.abs(z) / (10.6 + annex / 2)); from.set([x * edge * far, 0, z * edge * far - annex / 2], i * 3); }
    drop.set([seeded(i + 0.7), 0.55 + 0.75 * seeded(i + 0.9), Number(roof)], i * 3);
  }
  const cloud = new T.BufferGeometry(), tall = { value: 700 }; cloud.setAttribute('position', new T.BufferAttribute(from, 3)); cloud.setAttribute('drop', new T.BufferAttribute(drop, 3));
  const falling = new T.Points(cloud, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time, tall },
    vertexShader: `uniform float time, tall; attribute vec3 drop; varying float shown;
      void main() { float low = drop.z > .5 ? 9.4 : -9., high = 20., span = high - low, down = mod(drop.x * span - time * drop.y, span); vec3 p = position; p.y = low + down;
        p.x += sin(time * .5 + drop.x * 40.) * .16; p.z += cos(time * .4 + drop.x * 63.) * .16; vec4 eye = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * eye;
        shown = smoothstep(0., 1., down) * smoothstep(0., 2., span - down) * (.55 + .45 * drop.y); gl_PointSize = clamp(tall * (.045 + .05 * drop.x) / max(1., -eye.z), 1.4, 16.); }`,
    fragmentShader: 'varying float shown; void main() { float soft = smoothstep(.5, .12, length(gl_PointCoord - .5)); gl_FragColor = vec4(vec3(.86, .93, 1.), soft * shown * .85); }' }));
  falling.frustumCulled = false; falling.renderOrder = 1; root.add(airy(falling));

  // Now and then somebody with a full sleigh crosses the moon.
  const paper = surface(1024, 256), sleigh = new T.Mesh(new T.PlaneGeometry(24, 6), new T.MeshBasicMaterial({ map: paper.map, transparent: true, depthWrite: false, fog: false })); team(paper.ctx); paper.map.needsUpdate = true;
  sleigh.frustumCulled = false; sleigh.renderOrder = 0; root.add(airy(sleigh));
  const spot = { x: px, z: pz, reach: pine.reach }; standing.push(spot);
  let clock = 0;
  const lap = 46;
  return {
    /** The floor is free again. */
    dispose() { standing.splice(standing.indexOf(spot), 1); },
    /** `eye` is where you stand: the sleigh is as far away as the moon, so it moves with you. */
    step(dt: number, eye: T.Vector3, pixels: number) {
      clock += dt; time.value = clock; tall.value = pixels; announce();
      const t = (clock + 6) % lap / 15, flying = t < 1 && !still;
      sleigh.visible = flying;
      if (flying) { const across = -0.42 + t * 0.95, high = 0.33 + 0.1 * Math.sin(t * Math.PI) + Math.sin(clock * 1.7) * 0.003; sleigh.position.set(across, high, -1).normalize().multiplyScalar(118).add(eye); sleigh.lookAt(eye); sleigh.rotateZ(0.16 * Math.cos(t * Math.PI)); (sleigh.material as T.MeshBasicMaterial).opacity = ease(9, Math.min(t, 1 - t) * 5); }
    },
  };
}

/** Four reindeer and a sleigh, black against the moon. */
function team(g: CanvasRenderingContext2D) {
  g.fillStyle = g.strokeStyle = '#04070d'; g.lineCap = g.lineJoin = 'round';
  const line = (width: number, ...points: number[]) => { g.lineWidth = width; g.beginPath(); for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]); g.stroke(); };
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(500 + k * 122, 118 + (k % 2 ? -7 : 5));
    g.beginPath(); g.ellipse(0, 0, 36, 15, -0.08, 0, 7); g.fill(); line(13, 28, -6, 44, -30); g.beginPath(); g.ellipse(53, -34, 15, 7.5, 0.3, 0, 7); g.fill();
    line(4, 44, -38, 36, -60, 40, -74); line(3.4, 38, -56, 26, -66); line(4, 47, -38, 50, -58, 60, -70); line(3.4, 50, -56, 42, -68);
    line(6, 24, 8, 44, 24, 60, 16); line(6, 20, 10, 32, 34, 48, 36); line(6, -26, 6, -44, 26, -58, 40); line(6, -22, 8, -32, 34, -48, 48); line(5, -34, -4, -44, -10);
    g.restore();
  }
  line(2.5, 300, 116, 460, 108, 620, 100, 860, 100);
  g.beginPath(); g.moveTo(150, 84); g.bezierCurveTo(140, 140, 170, 172, 210, 172); g.lineTo(300, 172); g.bezierCurveTo(340, 168, 336, 130, 352, 112); g.bezierCurveTo(330, 118, 316, 140, 290, 138); g.lineTo(232, 138); g.bezierCurveTo(200, 136, 190, 100, 150, 84); g.fill();
  line(6, 160, 200, 320, 200, 352, 186, 356, 166); line(5, 206, 172, 200, 200); line(5, 292, 172, 298, 200);
  g.beginPath(); g.ellipse(196, 92, 44, 46, 0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(262, 112, 26, 34, 0, 0, 7); g.fill(); g.beginPath(); g.arc(266, 70, 14, 0, 7); g.fill(); g.beginPath(); g.moveTo(252, 64); g.lineTo(262, 38); g.lineTo(240, 40); g.lineTo(258, 32); g.lineTo(280, 62); g.fill(); line(8, 272, 100, 306, 98);
}
