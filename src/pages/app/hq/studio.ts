import * as T from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { airy, at, bake, block, dice, lit, many, matte, paint, polish, put, sky, surface, type Pose } from './kit';
import { desks, lounge, plants } from './floor';
import { person } from './people';

const flat = -Math.PI / 2;
const crew = [
  { coat: '#c9563c', trim: '#2b2430' }, { coat: '#f1ebdf', trim: '#33303a' }, { coat: '#3f6f7d', trim: '#22262c' },
  { coat: '#e0a13d', trim: '#3a2b26' }, { coat: '#5a5f86', trim: '#22232e' },
];
export const hoop = at(12.82, 3.05, -5.4);
const sunAt: [number, number, number] = [-26, 17.5, -50];

/** The top floor at golden hour: windows on two sides, a lounge in the middle, five desks around it. */
export function furnish(scene: T.Scene, renderer: T.WebGLRenderer, compact: boolean) {
  const random = dice(7), room = new T.Group();
  scene.add(room);
  scene.fog = new T.FogExp2(0xdba39c, 0.0036);
  const heaven = sky({ top: '#2f5fae', mid: '#d99aa6', low: '#ffbe8c', sun: '#ffbf78', towards: [-0.52, 0.3, -1], cloud: 0.75, tint: '#ffd5c4', size: 420 });
  scene.add(heaven.dome);

  // Soft light from every side, taken from a small copy of the sky and floor.
  const small = new T.Scene(), copy = sky({ top: '#5f86c8', mid: '#cfb0bb', low: '#ffc18c', sun: '#ffb566', towards: [-0.52, 0.3, -1], cloud: 0.5, tint: '#ffffff', size: 90 });
  small.add(copy.dome);
  put(small, new T.BoxGeometry(200, 1, 200), new T.MeshBasicMaterial({ color: '#6e4a35' }), 0, -9, 0);
  put(small, new T.BoxGeometry(60, 20, 1), new T.MeshBasicMaterial({ color: '#a5735a' }), 0, 0, 40);
  const soft = new T.PMREMGenerator(renderer), around = soft.fromScene(small, 0.03, 0.1, 1000);
  soft.dispose(); small.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
  scene.environment = around.texture; scene.environmentIntensity = 0.62;
  const sun = new T.DirectionalLight(0xffb67c, 5.4);
  sun.position.set(...sunAt); sun.target.position.set(0, 0, -1); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(compact ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 160 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  const fill = new T.DirectionalLight(0xd9e2ff, 1.15);
  fill.position.set(5, 8, 14); scene.add(sun, sun.target, fill);
  for (const [x, y, z, power] of compact ? [[1, 3.4, 0.5, 9]] : [[1, 3.4, 0.5, 9], [9.5, 3, 3, 7], [-7, 3, 4, 6]]) {
    const lamp = new T.PointLight(0xffb98a, power, 9, 1.8);
    lamp.position.set(x, y, z); scene.add(lamp);
  }

  // The city far below.
  ['#94708a', '#a87c80', '#7d6a92'].forEach((tone, k) => {
    const windows = paint(256, 512, g => {
      const pick = dice(k + 3);
      g.fillStyle = tone; g.fillRect(0, 0, 256, 512);
      for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) {
        g.fillStyle = pick(0, 1) < 0.24 ? `rgba(255,${190 + pick(0, 50)},${120 + pick(0, 60)},${0.55 + pick(0, 0.45)})` : `rgba(40,34,60,${0.25 + pick(0, 0.3)})`;
        g.fillRect(x * 16 + 3, y * 16 + 3, 10, 10);
      }
    }, [1, 1]);
    const towers = Array.from({ length: 70 }, () => {
      const angle = random(-1.75, 1.05), away = 42 + random(0, 1) ** 0.7 * 190, h = 22 + random(0, 1) ** 2.6 * 62, w = random(7, 15);
      const shape = new T.BoxGeometry(w, h, w * random(0.7, 1.3)), uv = shape.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 12, uv.getY(i) * h / 24);
      return shape.rotateY(random(0, 3)).translate(Math.sin(angle) * away, h / 2 - 38, -Math.cos(angle) * away);
    });
    const city = put(scene, mergeGeometries(towers), matte('#fff', 0.55, 0.1, { map: windows }));
    city.castShadow = city.receiveShadow = false; towers.forEach(shape => shape.dispose());
  });
  put(scene, new T.CircleGeometry(400, 40), matte('#7c5d6d', 0.4, 0.1), 0, -38, 0, flat).castShadow = false;

  // Floor, walls and windows.
  const planks = paint(1024, 1024, g => {
    const pick = dice(4);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 3; x++) {
      const left = x * 512 + (y % 3) * 170;
      g.fillStyle = `hsl(${27 + pick(0, 5)} ${24 + pick(0, 7)}% ${47 + pick(0, 10)}%)`; g.fillRect(left, y * 128, 512, 128);
      for (let i = 0; i < 26; i++) {
        const line = y * 128 + pick(0, 128);
        g.strokeStyle = `hsla(22,40%,${26 + pick(0, 20)}%,${0.05 + pick(0, 0.12)})`; g.lineWidth = 1 + pick(0, 2);
        g.beginPath(); g.moveTo(left, line); g.bezierCurveTo(left + 170, line + pick(-9, 9), left + 340, line + pick(-9, 9), left + 512, line); g.stroke();
      }
      g.fillStyle = '#3a221688'; g.fillRect(left, y * 128, 2, 128); g.fillRect(left, y * 128, 512, 2);
    }
  }, [13, 9]);
  const grain = paint(512, 512, g => {
    const pick = dice(9);
    g.fillStyle = '#8a5a3a'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i++) {
      const y = pick(0, 512);
      g.strokeStyle = `hsla(${20 + pick(0, 8)},45%,${18 + pick(0, 30)}%,${0.08 + pick(0, 0.16)})`; g.lineWidth = 1 + pick(0, 4);
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + pick(-16, 16), 340, y + pick(-16, 16), 512, y); g.stroke();
    }
  });
  const oak = matte('#fff', 0.5, 0, { map: grain }), plaster = matte('#efe2d4', 0.95), iron = matte('#2a2628', 0.42, 0.7), brass = matte('#d9a45e', 0.25, 1);
  const cream = matte('#f2e8db', 0.9), stone = matte('#e6dbcf', 0.35), rust = matte('#c4573a', 0.95), teal = matte('#3f6f7d', 0.8), soil = matte('#3b2a20', 1), bark = matte('#6b4a33', 0.9);
  put(room, new T.PlaneGeometry(28, 20), matte('#fff', 0.48, 0, { map: planks }), 0, 0, 0, flat).castShadow = false;
  const gloss = polish(28, 20, 0.42, compact);
  scene.add(gloss.layer);
  put(room, block(28, 0.3, 20, 0.02), plaster, 0, 6.9, 0);
  put(room, block(0.3, 7, 20, 0.02), plaster, 14, 3.4, 0);
  put(room, block(28, 7, 0.3, 0.02), plaster, 0, 3.4, 10);
  many(scene, block(0.09, 0.3, 19.6, 0.01), oak, Array.from({ length: 46 }, (_, i) => ({ x: -13.6 + i * 0.6, y: 6.55 })));
  many(scene, new T.BoxGeometry(), iron, [
    ...Array.from({ length: 11 }, (_, i): Pose => ({ x: -14 + i * 2.8, y: 3.4, z: -10, w: 0.1, h: 6.8, d: 0.22 })),
    ...Array.from({ length: 7 }, (_, i): Pose => ({ x: -14, y: 3.4, z: -10 + i * 2.9, w: 0.1, h: 6.8, d: 0.22 })),
    { y: 4.7, z: -10, w: 28, h: 0.07, d: 0.18 }, { y: 0.16, z: -10, w: 28, h: 0.32, d: 0.3 },
    { x: -14, y: 4.7, w: 0.18, h: 0.07, d: 20 }, { x: -14, y: 0.16, w: 0.3, h: 0.32, d: 20 },
  ]);
  const beam = paint(8, 256, g => {
    const fade = g.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, '#ffffff00'); fade.addColorStop(0.25, '#ffffff80'); fade.addColorStop(1, '#ffffff00');
    g.fillStyle = fade; g.fillRect(0, 0, 8, 256);
  });
  const shaft = new T.MeshBasicMaterial({ map: beam, color: '#ffb173', transparent: true, opacity: 0.085, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false });
  for (let i = 0; i < 9; i++) put(scene, new T.PlaneGeometry(1.9, 15), shaft, -10 + i * 2.8, 3.1, -4.6).quaternion.setFromUnitVectors(at(0, 1, 0), at(...sunAt).normalize());

  // Lounge.
  const { x: mx, z: mz } = lounge;
  const rug = paint(1024, 1024, g => {
    const pick = dice(2);
    g.fillStyle = '#e8d8c4'; g.fillRect(0, 0, 1024, 1024);
    for (const [color, radius] of [['#c9694a', 420], ['#ecdcc8', 330], ['#3f6f7d', 250], ['#e4ab55', 165], ['#f1e6d6', 80]] as const) { g.fillStyle = color; g.beginPath(); g.arc(512, 512, radius, 0, 7); g.fill(); }
    for (let i = 0; i < 40000; i++) { g.fillStyle = pick(0, 1) < 0.5 ? '#ffffff12' : '#00000012'; g.fillRect(pick(0, 1024), pick(0, 1024), 2, 3); }
  });
  put(room, new T.CylinderGeometry(3.5, 3.5, 0.035, 64), [matte('#d9c7b1', 1), matte('#fff', 1, 0, { map: rug }), cream], mx, 0.02, mz);
  const curve = (radius: number, from: number, to: number, width: number, height: number, y: number, material: T.Material, soften: number) => {
    const outline = new T.Shape();
    outline.absarc(0, 0, radius + width / 2, from, to, false); outline.absarc(0, 0, radius - width / 2, to, from, true);
    const solid = new T.ExtrudeGeometry(outline, { depth: height, bevelSize: soften, bevelThickness: soften, bevelSegments: 5, curveSegments: 40 }).rotateX(flat);
    put(room, toCreasedNormals(solid, 0.7), material, mx, y, mz);
  };
  const boucle = matte('#e9ddcd', 1);
  curve(2.55, 0.5, 2.64, 0.7, 0.12, 0.3, boucle, 0.12); curve(2.93, 0.5, 2.64, 0.1, 0.42, 0.42, boucle, 0.11); curve(2.55, 0.55, 2.59, 0.5, 0.14, 0.06, oak, 0.02);
  [0.75, 1.25, 1.9, 2.4].forEach((angle, i) => put(room, block(0.46, 0.42, 0.17, 0.08), i % 2 ? rust : teal, mx + Math.cos(angle) * 2.66, 0.82, mz - Math.sin(angle) * 2.66).rotation.set(-0.25, angle - Math.PI / 2, i % 2 ? 0.12 : -0.1, 'YXZ'));
  put(room, new T.CylinderGeometry(0.86, 0.8, 0.09, 64), oak, mx, 0.42, mz); put(room, new T.CylinderGeometry(0.3, 0.42, 0.4, 32), stone, mx, 0.2, mz);
  put(room, block(0.4, 0.035, 0.3, 0.01), rust, mx + 0.26, 0.485, mz + 0.1, 0, 0.4); put(room, block(0.36, 0.03, 0.27, 0.01), cream, mx + 0.25, 0.518, mz + 0.1, 0, 0.2);

  const paper = new T.MeshStandardMaterial({ color: '#fff1dc', emissive: '#ffb56b', emissiveIntensity: 0.9, roughness: 1 });
  for (const [x, y, z, size] of [[1, 4.3, 0.5, 0.72], [2.5, 4.95, -0.5, 0.46], [-0.4, 5.1, -0.3, 0.38], [-6.4, 4.3, 3.2, 0.5], [8.6, 4.6, 2.8, 0.55]]) {
    const lantern = new T.SphereGeometry(size, 40, 40), points = lantern.attributes.position;
    for (let i = 0; i < points.count; i++) { const fold = 1 + 0.014 * Math.sin(points.getY(i) / size * 34); points.setXYZ(i, points.getX(i) * fold, points.getY(i) * 0.82, points.getZ(i) * fold); }
    lantern.computeVertexNormals();
    put(room, lantern, paper, x, y, z); put(room, new T.CylinderGeometry(0.008, 0.008, 6.5 - y), iron, x, (6.5 + y) / 2, z);
  }

  const leaves: Pose[] = [];
  for (const { x, z, height, leaves: amount, size } of plants) {
    put(room, new T.CylinderGeometry(0.42, 0.32, 0.62, 32), stone, x, 0.31, z); put(room, new T.CylinderGeometry(0.37, 0.37, 0.03, 24), soil, x, 0.62, z);
    for (let i = 0; i < 4; i++) { const c = Math.cos(i * 1.7) * 0.13, s = Math.sin(i * 1.7) * 0.13; put(room, new T.CylinderGeometry(0.022, 0.042, height, 8), bark, x + c, 0.6 + height / 2, z + s, s, 0, -c); }
    for (let i = 0; i < amount; i++) {
      const angle = i * 2.4, k = i / amount, scale = size * random(0.7, 1.2);
      leaves.push({ x: x + Math.cos(angle) * 0.2 * k, y: 0.75 + height * (0.35 + k * 0.72), z: z + Math.sin(angle) * 0.2 * k, ry: angle, rx: random(-0.7, 0.35), rz: random(-0.4, 0.4), w: scale, h: scale, d: scale, color: ['#4f7a48', '#6c9550', '#3f6a45', '#87a653'][i % 4] });
    }
  }
  many(scene, new T.SphereGeometry(1, 10, 8).scale(0.32, 0.05, 1).translate(0, 0, 0.9), matte('#fff', 0.55, 0, { side: T.DoubleSide }), leaves);

  // Library.
  const books: Pose[] = [], spines = ['#c4573a', '#efe3d2', '#3f6f7d', '#e0a13d', '#2f3345', '#8b9c82', '#d9b99b'];
  for (let i = 0; i < 6; i++) put(room, block(0.5, 0.06, 9, 0.01), oak, 13.6, 0.5 + i * 0.95, 1.5);
  for (let i = 0; i < 7; i++) put(room, block(0.5, 5.4, 0.06, 0.01), oak, 13.6, 2.7, -3 + i * 1.5);
  for (let shelf = 0; shelf < 5; shelf++) for (let bay = 0; bay < 6; bay++) {
    let z = -2.9 + bay * 1.5;
    for (const end = z + random(0.6, 1.35); z < end;) {
      const d = random(0.035, 0.08), h = random(0.42, 0.7);
      books.push({ x: 13.52, y: 0.54 + shelf * 0.95 + h / 2, z: z + d / 2, w: 0.3, h, d, color: spines[Math.floor(random(0, 7))] });
      z += d + 0.006;
    }
  }
  many(scene, new T.BoxGeometry(), matte('#fff', 0.85), books);
  many(scene, new T.BoxGeometry(0.03, 0.02, 8.9), lit('#ffbf80', 2.2), Array.from({ length: 5 }, (_, i) => ({ x: 13.4, y: 1.4 + i * 0.95, z: 1.5 })));

  // Desks, their screens and the people behind them.
  const mug = matte('#3f6f7d', 0.3), bulb = lit('#ffc27d', 5);
  const team = desks.map((desk, i) => {
    const spot = new T.Group(), tone = matte(crew[i].coat, 0.75);
    spot.position.set(desk.x, 0, desk.z); spot.rotation.y = desk.turn; room.add(spot);
    put(spot, block(2.5, 0.07, 1.05, 0.035), oak, 0, 1, 0); put(spot, block(2.4, 0.05, 0.95, 0.02), iron, 0, 0.95, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(spot, block(0.07, 0.95, 0.07, 0.02), brass, x * 1.12, 0.48, z * 0.38, 0, 0, x * 0.05);
    put(spot, block(1.22, 0.66, 0.045, 0.03), iron, 0.55, 1.52, -0.12, -0.04, -0.12);
    put(spot, block(0.05, 0.3, 0.05, 0.02), iron, 0.55, 1.14, -0.18); put(spot, block(0.34, 0.025, 0.22, 0.01), iron, 0.55, 1.045, -0.14); put(spot, block(0.62, 0.022, 0.2, 0.01), cream, -0.45, 1.05, 0.12);
    put(spot, new T.CylinderGeometry(0.045, 0.04, 0.1, 24), i % 2 ? rust : mug, 0.98, 1.085, 0.25); put(spot, new T.TorusGeometry(0.03, 0.008, 8, 20), i % 2 ? rust : mug, 1.03, 1.085, 0.25);
    put(spot, block(0.3, 0.03, 0.22, 0.008), tone, -1, 1.05, 0.1, 0, 0.3); put(spot, block(0.27, 0.025, 0.2, 0.008), cream, -1, 1.078, 0.1, 0, 0.12);
    put(spot, new T.CylinderGeometry(0.012, 0.012, 0.5), brass, -1, 1.28, -0.3, 0, 0, -0.2); put(spot, new T.ConeGeometry(0.12, 0.15, 28), tone, -0.94, 1.55, -0.3); put(spot, new T.SphereGeometry(0.045, 16, 12), bulb, -0.94, 1.48, -0.3);
    put(spot, block(1.5, 0.3, 0.04, 0.02), tone, 0, 0.74, 0.46);
    const plate = paint(700, 130, g => {
      g.fillStyle = i === 1 ? '#33303a' : '#fff7ea';
      g.font = '700 74px Manrope,system-ui'; g.fillText(desk.name, 20, 92);
      g.font = '600 44px Manrope,system-ui'; g.textAlign = 'right'; g.fillText(desk.role, 680, 88);
    });
    put(spot, new T.PlaneGeometry(1.4, 0.26), matte('#fff', 0.8, 0, { transparent: true, map: plate }), 0, 0.74, 0.485);
    const display = surface(1024, 530), face = new T.MeshBasicMaterial({ map: display.map });
    face.color.setScalar(1.25);
    airy(put(spot, new T.PlaneGeometry(1.16, 0.6), face, 0.552, 1.52, -0.093, -0.04, -0.12));
    const host = person(crew[i]);
    host.finish(); host.root.position.set(desk.x, 0, desk.z); host.root.rotation.y = desk.turn; host.root.translateX(-0.45); host.root.translateZ(-0.5);
    scene.add(host.root);
    return { host, display };
  });

  put(room, block(0.06, 1.2, 1.7, 0.03), cream, 13.2, 3.5, hoop.z); put(room, block(0.02, 0.5, 0.7, 0.01), rust, 13.16, 3.35, hoop.z); put(room, block(0.12, 4, 0.12, 0.03), iron, 13.4, 2, hoop.z);
  put(room, new T.TorusGeometry(0.27, 0.02, 10, 40).rotateX(Math.PI / 2), rust, hoop.x, hoop.y, hoop.z);
  put(scene, new T.CylinderGeometry(0.27, 0.17, 0.42, 16, 5, true), new T.MeshBasicMaterial({ color: '#fff4e4', wireframe: true, transparent: true, opacity: 0.7 }), hoop.x, hoop.y - 0.22, hoop.z);
  const balls = ([['#d9682f', 2.6, 2.9], ['#efe0c8', 3.3, 3.6], ['#3f7f92', 4.2, 3.1], ['#d9682f', -2.4, 3.6], ['#e3aa3f', 10.4, -2.9], ['#d9682f', 11.2, -3.6]] as const).map(([color, x, z]) => {
    const skin = paint(512, 256, g => {
      g.fillStyle = color; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#2a1c18'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128);
      for (let line = 0; line <= 512; line += 128) { g.moveTo(line, 0); g.lineTo(line, 256); }
      g.stroke();
    });
    return { mesh: put(scene, new T.SphereGeometry(0.15, 32, 20), matte('#fff', 0.75, 0, { map: skin }), x, 0.15, z), speed: at() };
  });
  const dust = new T.Points(new T.BufferGeometry().setFromPoints(Array.from({ length: 260 }, () => at(random(-12, 12), random(0.3, 6), random(-9, 4)))),
    new T.PointsMaterial({ color: '#ffd9a8', size: 0.022, transparent: true, opacity: 0.75, depthWrite: false, blending: T.AdditiveBlending }));
  scene.add(dust);
  bake(room);
  return { team, balls, dust, gloss, drift: heaven.drift, release: () => around.dispose() };
}
