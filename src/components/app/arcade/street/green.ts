/** Stone planters with their greenery and a small lamp, along both sides of the street. */
import * as THREE from 'three';
import { glow } from './paint';

type Keep = <T extends { dispose: () => void }>(thing: T) => T;

/** Metres: how wide, high and deep the stone is. */
export const PLANTER = { width: 3.5, height: 1.36, depth: 2.1 };

const roll = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** The front of the stone: courses, wear, and the lamp's light washing over it. */
function stone(lamp: number) {
  const canvas = document.createElement('canvas'), next = roll(77);
  canvas.width = 700; canvas.height = 272;
  const x = canvas.getContext('2d')!;
  x.fillStyle = '#3d3a41'; x.fillRect(0, 0, 700, 272);
  for (let i = 0; i < 5200; i++) { x.fillStyle = next() > 0.5 ? `rgba(190,180,185,${next() * 0.09})` : `rgba(8,7,14,${next() * 0.22})`; x.fillRect(next() * 700, next() * 272, 1 + next() * 5, 1 + next() * 3); }
  [0, 91, 182].forEach((y, row) => {
    x.fillStyle = 'rgba(8,7,12,.85)'; x.fillRect(0, y, 700, 4);
    x.fillStyle = 'rgba(255,240,225,.1)'; x.fillRect(0, y + 4, 700, 2);
    for (let left = row % 2 ? 90 : 0; left < 700; left += 180) {
      x.fillStyle = 'rgba(8,7,12,.85)'; x.fillRect(left, y, 4, 91);
      x.fillStyle = `rgba(${next() > 0.5 ? '120,105,110' : '10,8,16'},${next() * 0.22})`; x.fillRect(left + 4, y + 6, 176, 85);
    }
  });
  const dusk = x.createLinearGradient(0, 0, 0, 272);
  dusk.addColorStop(0, 'rgba(6,6,14,.12)'); dusk.addColorStop(1, 'rgba(6,6,14,.6)');
  x.fillStyle = dusk; x.fillRect(0, 0, 700, 272);
  if (lamp) {
    x.globalCompositeOperation = 'overlay';
    for (const size of [330, 190]) { const warm = x.createRadialGradient(lamp, 140, 10, lamp, 140, size); warm.addColorStop(0, 'rgba(255,190,96,1)'); warm.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = warm; x.fillRect(0, 0, 700, 272); }
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#14100e'; x.fillRect(lamp - 47, 66, 94, 140);
    const lit = x.createRadialGradient(lamp, 136, 4, lamp, 136, 76);
    lit.addColorStop(0, '#fffbe6'); lit.addColorStop(0.45, '#ffdf8e'); lit.addColorStop(1, '#ffa336');
    x.fillStyle = lit; x.fillRect(lamp - 36, 77, 72, 118);
    x.fillStyle = '#2a1a0e'; x.fillRect(lamp - 3, 77, 6, 118); x.fillRect(lamp - 36, 133, 72, 6);
  }
  return canvas;
}

/** A spray of small leaves on a clear ground. */
function spray() {
  const canvas = document.createElement('canvas'), x = canvas.getContext('2d')!, next = roll(613);
  canvas.width = canvas.height = 512;
  const leaf = (long: number, broad: number, light: number) => {
    const half = (way: number) => { x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(way * broad, -long * 0.45, 0, -long); x.closePath(); };
    x.fillStyle = `rgb(${light},${light},${light})`; half(-1); x.fill();
    x.fillStyle = `rgb(${light * 0.72},${light * 0.72},${light * 0.72})`; half(1); x.fill();
    x.strokeStyle = `rgba(255,255,255,${light / 900})`; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -long * 0.92); x.stroke();
  };
  for (let i = 0; i < 74; i++) {
    const near = i / 74, r = (1 - near) * 168 * Math.sqrt(next()) + 8, a = next() * Math.PI * 2;
    x.save(); x.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); x.rotate(a + Math.PI / 2 + (next() - 0.5) * 1.5);
    leaf(52 + next() * 32, 21 + next() * 9, 95 + near * 95 + next() * 65); x.restore();
  }
  return canvas;
}

/** Paint the small branches together once. From the path each crown needs
 * only three intersecting slices, even when the trees fill the view. */
export function canopy(keep: Keep, lamp = false) {
  const image = document.createElement('canvas'), ctx = image.getContext('2d')!;
  image.width = 512; image.height = 384;
  const leaf = spray(), next = roll(905);
  for (let i = 0; i < 180; i++) {
    const angle = next() * Math.PI * 2, radius = Math.sqrt(next());
    const x = 256 + Math.cos(angle) * radius * 189, y = 207 + Math.sin(angle) * radius * 112 - 33 * Math.cos((x - 256) / 108);
    const size = 84 + 81 * next();
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    ctx.drawImage(leaf, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 0, 0, image.height);
  shade.addColorStop(0, lamp ? '#568135' : '#2c5226');
  shade.addColorStop(.58, lamp ? '#3d641b' : '#122b13');
  shade.addColorStop(1, lamp ? '#d48922' : '#060e0e');
  const cut = document.createElement('canvas');
  cut.width = image.width; cut.height = image.height;
  cut.getContext('2d')!.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = shade; ctx.fillRect(0, 0, image.width, image.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(cut, 0, 0);
  const at: number[] = [], uv: number[] = [];
  for (const turn of [0, Math.PI / 3, -Math.PI / 3]) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      at.push(2.48 * x * Math.cos(turn), .54 + y * 1.62, 1.45 * x * Math.sin(turn));
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
  }
  const shape = keep(new THREE.BufferGeometry());
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const map = keep(new THREE.CanvasTexture(image));
  map.colorSpace = THREE.SRGBColorSpace;
  return { shape, look: keep(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, alphaTest: .42 })) };
}

/** A dense shrub: sprays of leaves all over a few round heads, lit from the lamps below and dark above. */
export function foliage(keep: Keep, count: number, lamp: boolean, layers = [0.62, 0.84, 1]) {
  const at: number[] = [], uv: number[] = [], tone: number[] = [], next = roll(4211);
  const out = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), spot = new THREE.Vector3(), one = new THREE.Vector3(), colour = new THREE.Color(), gold = new THREE.Color(0xffc22e);
  // Heads of different heights, wider than the stone they grow from.
  const heads = [[-1.15, .5, .1, .95], [-.2, .92, -.1, 1.12], [.9, .62, .05, 1.02], [.35, .3, .55, .78], [-.75, .22, .6, .7], [1.45, .15, .3, .62], [-1.6, .1, .25, .6]];
  const total = heads.reduce((sum, [, , , r]) => sum + r * r, 0);
  // Inner sprays first and dark, so nothing shows through between the outer ones.
  for (const layer of layers) for (const [hx, hy, hz, r] of heads) for (let i = 0, n = Math.round(count * r * r / total); i < n; i++) {
    const v = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + layer * 9 + next() * 0.6, flat = Math.sqrt(1 - v * v);
    out.set(Math.cos(a) * flat, v, Math.sin(a) * flat);
    spot.set(hx, hy, hz).addScaledVector(out, r * layer * (0.9 + next() * 0.16));
    out.add(one.set(next() - 0.5, next() - 0.35, next() - 0.5).multiplyScalar(1.1)).normalize();
    side.crossVectors(one.set(next() - 0.5, 1, next() - 0.5), out).normalize();
    up.crossVectors(out, side);
    const size = (0.42 + next() * 0.16) * Math.sqrt(420 / count) * 1.25, low = Math.max(0, 1 - (spot.y + 0.4) / 1.55), front = 0.5 + 0.5 * Math.max(-1, Math.min(1, (spot.z - hz) / r));
    const warm = lamp ? low * low * (0.25 + front) + low * front * 0.35 : low * 0.16;
    colour.setHex([0x2f5a1c, 0x3f6e20, 0x587f22, 0x27481c][Math.floor(next() * 4)]).lerp(gold, Math.min(0.5, warm * 0.42));
    const light = (0.4 + Math.max(0, out.y) * 0.3 + warm * 1.9 + next() * 0.14) * (layer < 0.7 ? 0.22 : layer < 0.9 ? 0.55 : 1);
    for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      one.copy(spot).addScaledVector(side, cx * size).addScaledVector(up, cy * size);
      at.push(one.x, one.y, one.z); uv.push(cx / 2 + 0.5, cy / 2 + 0.5); tone.push(colour.r * light, colour.g * light, colour.b * light);
    }
  }
  const shape = keep(new THREE.BufferGeometry());
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  const map = keep(new THREE.CanvasTexture(spray()));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return { shape, look: keep(new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42 })) };
}

/** A cast-iron post with two lanterns, standing in a planter. */
function post(keep: Keep, small: boolean) {
  const at: number[] = [], tone: number[] = [], paint = new THREE.Color(), round = small ? 6 : 10;
  const add = (shape: THREE.BufferGeometry, colour: number, power = 1) => {
    const flat = shape.toNonIndexed(), spot = flat.getAttribute('position'), normal = flat.getAttribute('normal');
    for (let i = 0; i < spot.count; i++) {
      const light = power > 1 ? power : 0.45 + 0.4 * Math.max(0, normal.getZ(i)) + 0.35 * Math.max(0, normal.getY(i));
      paint.setHex(colour);
      at.push(spot.getX(i), spot.getY(i), spot.getZ(i)); tone.push(paint.r * light, paint.g * light, paint.b * light);
    }
    flat.dispose(); shape.dispose();
  };
  const iron = 0x4a3a30, brass = 0xa8743a, glass = 0xffc65e;
  add(new THREE.CylinderGeometry(0.07, 0.11, 5.2, round).translate(0, 3.9, 0), iron);
  for (const [y, r] of [[3.1, 0.15], [5.7, 0.13], [6.5, 0.11]]) add(new THREE.CylinderGeometry(r, r, 0.09, round).translate(0, y, 0), brass);
  add(new THREE.SphereGeometry(0.12, round, 6).translate(0, 6.62, 0), brass);
  add(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 6).rotateZ(Math.PI / 2).translate(0, 5.96, 0), iron);
  for (const side of [-1, 1]) {
    const x = side * 0.88;
    add(new THREE.CylinderGeometry(0.21, 0.13, 0.56, 6).translate(x, 5.42, 0), glass, 1.7);
    for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 3).rotateZ(0.14).translate(0.18, 0, 0).rotateY(i * Math.PI / 3 + Math.PI / 6).translate(x, 5.42, 0), iron);
    add(new THREE.CylinderGeometry(0.15, 0.11, 0.07, 6).translate(x, 5.11, 0), brass);
    add(new THREE.ConeGeometry(0.29, 0.24, 6).translate(x, 5.82, 0), iron);
  }
  const shape = keep(new THREE.BufferGeometry());
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  return shape;
}

/** `spots`: the middle of each planter's foot, turned the way its front looks, and whether a lamp post stands in it. */
export function planters(keep: Keep, spots: { matrix: THREE.Matrix4; flip: boolean; post?: boolean }[], small: boolean, lightMode = false) {
  const group = new THREE.Group(), { width, height, depth } = PLANTER, lampAt = 560;
  const map = (from: HTMLCanvasElement) => { const made = keep(new THREE.CanvasTexture(from)); made.colorSpace = THREE.SRGBColorSpace; made.anisotropy = 8; return made; };
  const look = (texture: THREE.Texture, color: number) => keep(new THREE.MeshBasicMaterial({ map: texture, color, side: THREE.DoubleSide }));
  const front = map(stone(lampAt)), rest = map(stone(0));
  const faces = [look(rest, 0xb9a9a4), look(rest, 0x8d8790), look(rest, 0x777480), look(rest, 0x777480), look(front, 0xffffff), look(rest, 0x55545f)];
  const body = keep(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0));
  const lid = keep(new THREE.BoxGeometry(width + 0.24, 0.2, depth + 0.24).translate(0, height + 0.1, 0));
  const cap = keep(new THREE.MeshBasicMaterial({ color: 0x74686a, side: THREE.DoubleSide })), brow = keep(new THREE.MeshBasicMaterial({ color: 0x4d464c, side: THREE.DoubleSide }));
  const leaves = lightMode ? canopy(keep, true) : foliage(keep, small ? 420 : 700, true);
  const warm = keep(new THREE.MeshBasicMaterial({ map: map(glow('#ffd58a', 'rgba(255,140,40,.4)')), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  const make = (shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], count = spots.length) => { const mesh = new THREE.InstancedMesh(shape, material, count); keep(mesh); mesh.raycast = () => undefined; group.add(mesh); return mesh; };
  const parts = [make(body, faces), make(lid, [brow, brow, cap, brow, brow, brow])];
  const green = make(leaves.shape, leaves.look);
  const lampX = (lampAt / 700 - 0.5) * width;
  const halo = make(keep(new THREE.PlaneGeometry(2.6, 2.4).translate(lampX, 0.68, depth / 2 + 0.05)), warm);
  const pool = make(keep(new THREE.PlaneGeometry(3.4, 3).rotateX(-Math.PI / 2).translate(lampX, 0.035, depth / 2 + 1.2)), warm);
  pool.userData.floor = true;
  const tall = spots.filter((spot) => spot.post), posts = make(post(keep, small), keep(new THREE.MeshBasicMaterial({ vertexColors: true })), tall.length);
  const shines = [-0.88, 0.88].map((x) => make(keep(new THREE.PlaneGeometry(3.2, 3.2).translate(x, 5.45, 0.3)), warm, tall.length));
  tall.forEach(({ matrix }, index) => [posts, ...shines].forEach((part) => part.setMatrixAt(index, matrix)));
  const turned = new THREE.Matrix4(), lamps: THREE.Vector3[] = [];
  spots.forEach(({ matrix, flip }, index) => {
    // The lamp sits at the end nearer the machine, so half of them are mirrored.
    turned.copy(matrix);
    if (flip) turned.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    [...parts, halo, pool].forEach((part) => part.setMatrixAt(index, turned));
    lamps.push(new THREE.Vector3(lampX, 0, depth / 2 + 0.1).applyMatrix4(turned));
    green.setMatrixAt(index, turned.multiply(new THREE.Matrix4().makeRotationY(index % 2 ? 0.12 : -0.08)).multiply(new THREE.Matrix4().makeTranslation(0, height + 0.35, 0)));
  });
  return { group, lamps };
}
