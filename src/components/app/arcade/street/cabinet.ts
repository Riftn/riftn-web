import * as THREE from 'three';
import { controls } from './controls';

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
  const shell: number[] = [], colours: number[] = [], rail: number[] = [], shades: number[] = [];
  const normal = new THREE.Vector3(), key = new THREE.Vector3(-.35, .76, .55).normalize();
  const gleam = new THREE.Vector3(-.28, .61, .74).normalize();
  function add(shape: THREE.BufferGeometry, hex: number, trim = false, gloss = 0) {
    const pos = shape.getAttribute('position'), normals = shape.getAttribute('normal');
    const paint = new THREE.Color(hex), xyz = trim ? rail : shell, rgb = trim ? shades : colours;
    for (let i = 0; i < (shape.index?.count ?? pos.count); i++) {
      const j = shape.index ? shape.index.getX(i) : i;
      normal.set(normals.getX(j), normals.getY(j), normals.getZ(j));
      const light = .23 + .8 * Math.max(0, normal.dot(key)) + .15 * Math.abs(normal.x);
      const shine = gloss * (Math.pow(Math.max(0, normal.dot(gleam)), 24)
        + .7 * Math.pow(Math.max(0, normal.y * .84 + normal.z * .54), 45));
      xyz.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      rgb.push(paint.r * light + shine, paint.g * light + shine, paint.b * light + shine);
    }
    shape.dispose();
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: number, tilt = 0, trim = false) =>
    add(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), colour, trim);
  const dark = 0x171922, metal = 0x67718b, black = 0x080811;
  const lip = profile.getPoints(8);
  for (const side of [-1, 1]) {
    const x = side * (half - .14);
    add(new THREE.ExtrudeGeometry(profile, { depth: .2, bevelSize: .04, bevelThickness: .04,
      bevelSegments: 2, curveSegments: 8 }).rotateY(-Math.PI / 2).translate(x + .1, 0, 0), dark);
    const path = new THREE.CurvePath<THREE.Vector3>();
    const at = (i: number) => new THREE.Vector3(x, lip[i].y, lip[i].x + .03);
    for (let i = 2; i < lip.length - 1; i++) path.add(new THREE.LineCurve3(at(i - 1), at(i)));
    add(new THREE.TubeGeometry(path, small ? 64 : 144, .15, small ? 6 : 10, false), 0xffffff, true, 1);
    const stripe = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 2; i < lip.length - 1; i++) {
      const tip = (k: number) => at(k).add(new THREE.Vector3(-side * .085, 0, .068));
      stripe.add(new THREE.LineCurve3(tip(i - 1), tip(i)));
    }
    add(new THREE.TubeGeometry(stripe, small ? 64 : 144, .016, small ? 3 : 4, false), 0xffefd7);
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
  const body = geometry(shell, colours), edge = geometry(rail, shades);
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
    const accent = keep(new THREE.MeshBasicMaterial({ vertexColors: true }));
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
      if (id === 'tide-crown') accent.color.setHex(0xffb03d);
      else if (id === 'street-slayer') accent.color.setHex(0xff369e);
      else accent.color.copy(colour);
      accent.color.multiplyScalar(1.58);
    };
  };
}
