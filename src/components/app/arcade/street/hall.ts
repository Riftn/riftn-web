import * as THREE from 'three';
import { glow } from './paint';
import { ARCH } from './portal';

type Keep = <T extends { dispose: () => void }>(resource: T) => T;

/** Leave the opening clear all the way through to the portal film. */
export function plinth(width: number, height: number, x: number) {
  const outline = new THREE.Shape(), r = ARCH.width / 2 + .12, spring = ARCH.height - ARCH.width / 2;
  outline.moveTo(-width / 2, 0);
  outline.lineTo(x - r, 0);
  outline.absarc(x, spring, r, Math.PI, 0, true);
  outline.lineTo(x + r, 0);
  outline.lineTo(width / 2, 0);
  outline.lineTo(width / 2, height);
  outline.lineTo(-width / 2, height);
  outline.closePath();
  return new THREE.ShapeGeometry(outline, 28);
}

/** The square is the only civic building. Batch the stonework, window grilles,
 * lanterns and clock into a single colour mesh, including the reflection. */
export function townHall(group: THREE.Group, keep: Keep) {
  const positions: number[] = [], rgb: number[] = [], indices: number[] = [];
  const stone = 0xc18a60, shadow = 0x553540, gold = 0xffc463, lamp = 0xffdf8a, slate = 0x282039;
  const key = new THREE.Vector3(-.44, .7, .56).normalize(), normal = new THREE.Vector3();
  function add(shape: THREE.BufferGeometry, hex: number, light = 1) {
    const colour = new THREE.Color(hex), start = positions.length / 3;
    const p = shape.getAttribute('position'), n = shape.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      normal.set(n.getX(i), n.getY(i), n.getZ(i));
      const y = p.getY(i), x = p.getX(i);
      const wash = Math.exp(-Math.abs(y - 1.1) * .75) + .5 * Math.exp(-Math.abs(y - 5.4) * 2);
      const power = light * (.32 + .65 * Math.max(0, key.dot(normal)) + wash * (.4 + .25 * Math.cos(x * 3)));
      positions.push(x, y, p.getZ(i));
      rgb.push(colour.r * power, colour.g * power, colour.b * power);
    }
    if (shape.index) for (let i = 0; i < shape.index.count; i++) indices.push(start + shape.index.getX(i));
    else for (let i = 0; i < p.count; i++) indices.push(start + i);
    shape.dispose();
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, colour: number, light = 1, tilt = 0) =>
    add(new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, z), colour, light);
  const column = (x: number, y: number, z: number, r: number, h: number, colour: number, light = 1) =>
    add(new THREE.CylinderGeometry(r * .95, r, h, 24).translate(x, y, z), colour, light);
  box(0, 3.2, -3.2, 11, 6.4, 5.8, shadow);
  box(0, 4.65, -.16, 11, 3.35, .29, stone, .76);
  for (const side of [-1, 1]) {
    const end = side * 6.5;
    box(end, 2.45, -2.9, 3.1, 4.9, 4.25, stone, .82);
    box(end, 5, -2.9, 3.36, .34, 4.65, slate);
    box(end, 4.83, -.57, 3.36, .085, .15, gold, 1.6);
    for (const x of [side * 1.93, side * 4.09, side * 4.85]) {
      box(x, .35, .69, .66, .7, .66, stone);
      column(x, 2.97, .69, .218, 4.55, 0xffd49b, 1.28);
      for (const y of [.66, .81, 5.06, 5.2]) column(x, y, .69, .315, .12, gold, 1.3);
      box(x, 5.31, .69, .7, .14, .7, stone);
    }
    const flag = side * 3;
    box(flag, 3.42, .16, 1.29, 3.58, .08, 0x701735);
    for (const edge of [-.61,.61]) box(flag + edge, 3.4, .214, .03, 3.54, .02, gold);
    box(flag, 3.15, .23, .62, .065, .04, gold, 1.8);
    for (let i = -1; i <= 1; i++) box(flag + i * .21, 3.38, .23, .1, .41, .05, gold, 1.8, -.4 * i);
    for (const y of [1.32, 3.56]) {
      box(end, y, -.706, 1.32, 1.86, .16, slate);
      box(end, y, -.602, 1.03, 1.55, .08, lamp, 2.6);
      for (const dx of [-.19,.19]) box(end + dx, y, -.536, .044, 1.56, .055, shadow);
      for (const dy of [-.27,.26]) box(end, y + dy, -.534, 1.04, .045, .06, shadow);
      box(end, y - .92, -.59, 1.5, .15, .36, stone);
    }
    for (const x of [side * 3.64, side * 5.6]) {
      column(x, 1.06, 2, .058, 2.12, slate);
      column(x, .28, 2, .17, .56, shadow);
      column(x, 2.24, 2, .155, .39, lamp, 3.1);
      add(new THREE.ConeGeometry(.255, .26, 6).translate(x, 2.56, 2), slate);
    }
  }
  for (const x of [-.9,0,.9]) {
    box(x, 4.18, .04, .63, 1.42, .14, shadow);
    box(x, 4.18, .12, .48, 1.22, .08, lamp, 2);
    box(x, 4.18, .19, .035, 1.23, .02, shadow);
    box(x, 4.18, .19, .48, .045, .02, shadow);
  }
  box(0, 5.96, .38, 10.96, 1.16, 1.69, 0x48252a);
  for (const y of [5.4,6.53,6.72]) {
    box(0, y, .4, 11.46, .14, 2, stone);
    box(0, y + .055, 1.41, 11.45, .046, .08, gold, 2);
  }
  const triangle = new THREE.Shape();
  triangle.moveTo(-5.65,6.76);triangle.lineTo(5.65,6.76);triangle.lineTo(0,8.94);triangle.closePath();
  add(new THREE.ExtrudeGeometry(triangle, { depth: 4, bevelEnabled: false }).translate(0,0,-2.86), stone);
  for (const side of [-1,1]) {
    box(2.84 * side, 7.89, -.84, 6.37, .23, 4.6, slate, 1, -side * .369);
    box(2.84 * side, 7.9, 1.49, 6.36, .075, .09, gold, 2, -side * .369);
    box(2.48 * side, 7.58, 1.2, 5.19, .085, .12, shadow, 1, -side * .369);
  }
  // Clock tower, belfry and copper dome.
  box(0, 9.76, -1.34, 3.42, 4.92, 3.38, stone);
  const towerStart = positions.length;
  for (const x of [-1.57,1.57]) box(x, 9.5, .43, .14, 2.94, .19, gold, 1.5);
  for (const y of [10.98,11.23]) box(0, y, -1.34, 3.87, .15, 3.98, gold, 1.4);
  for (const [radius, z, tone] of [[1.24,.45,slate],[1.13,.48,gold],[1.05,.51,lamp]]) {
    add(new THREE.CircleGeometry(radius, 64).translate(0,9.65,z), tone, 2.1);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    box(Math.sin(a)*.89,9.65+Math.cos(a)*.89,.54,.054,.207,.04,shadow,1,-a);
  }
  box(-.23,9.81,.59,.65,.081,.05,slate,1,-.61);
  box(.31,9.88,.6,.87,.062,.05,slate,1,.62);
  column(0,11.95,-1.34,.83,1.35,lamp,2.4);
  for (let i=0;i<8;i++) column(Math.cos(i*Math.PI/4)*1.12,11.94,-1.34+Math.sin(i*Math.PI/4)*1.12,.104,1.42,stone);
  column(0,12.67,-1.34,1.38,.2,gold,1.8);
  add(new THREE.SphereGeometry(1.33,32,14,0,Math.PI*2,0,Math.PI/2).scale(1,1.05,1).translate(0,12.76,-1.34),slate);
  column(0,14.46,-1.34,.055,1,gold,2);
  add(new THREE.SphereGeometry(.17,16,12).translate(0,14.49,-1.34),gold,2);
  // Clear the near edge of the pitched roof even from the entrance.
  for (let i = towerStart + 1; i < positions.length; i += 3) positions[i] += 1.2;
  const geom = keep(new THREE.BufferGeometry());
  geom.setIndex(indices);
  geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  group.add(new THREE.Mesh(geom,keep(new THREE.MeshBasicMaterial({vertexColors:true, fog:false}))));
  const map = keep(new THREE.CanvasTexture(glow('#ffd883','rgba(255,154,40,.34)')));
  const wash = keep(new THREE.MeshBasicMaterial({map, transparent:true, depthWrite:false, fog:false, blending:THREE.AdditiveBlending, opacity:.72}));
  const flare = keep(new THREE.PlaneGeometry(1.85,1.85));
  for (const x of [-5.6,-3.64,3.64,5.6]) {
    const sprite = new THREE.Mesh(flare,wash);
    sprite.position.set(x,2.24,2.25);
    sprite.raycast = () => undefined;
    group.add(sprite);
  }
}
