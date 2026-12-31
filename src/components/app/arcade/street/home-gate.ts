import * as THREE from 'three';
import { HOME } from '../arcade-view';
import { paintMarquee, panelHeight, panelWidth, pickedScore, type Marquee } from './marquee';
import { gateArch } from './gate-arch';
import { ARCH } from './portal';

type Keep = <T extends { dispose: () => void }>(obj: T) => T;
/** One mesh for both lanterns, their finials and the flowers along the planters. */
function garden(keep: Keep) {
  const vertices: number[] = [], colors: number[] = [];
  const color = new THREE.Color();
  const add = (geometry: THREE.BufferGeometry, tint: number) => {
    const points = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
    color.setHex(tint);
    const indices = geometry.index;
    for (let i = 0; i < (indices?.count ?? points.count); i++) {
      const v = indices ? indices.getX(i) : i;
      const lit = .64 + .32 * normals.getY(v) + .28 * normals.getZ(v);
      vertices.push(points.getX(v), points.getY(v), points.getZ(v));
      colors.push(color.r * lit, color.g * lit, color.b * lit);
    }
    geometry.dispose();
  };
  for (const side of [-1, 1]) {
    const x = side * 8.4;
    const lathe = (top: number, bottom: number, h: number, y: number, tint: number, n = 8) =>
      add(new THREE.CylinderGeometry(top, bottom, h, n).translate(x, y, 1.18), tint);
    lathe(.074,.131,5.6,4.29,0x30222b);
    lathe(.23,.32,1.7,2.38,0x36292b);
    for (const y of [2.95,3.15,5.96,6.12,6.84]) lathe(.22,.22,.07,y,0xe29247);
    lathe(.41,.25,.13,7.01,0x654130);
    lathe(.47,.32,.94,7.54,0xffe491,6);
    for (let k=0;k<6;k++) {
      add(new THREE.CylinderGeometry(.036,.036,.99,4).rotateZ(-.15).translate(.41,0,0)
        .rotateY(k*Math.PI/3 + Math.PI/6).translate(x,7.54,1.18),0x362132);
    }
    lathe(.58,.58,.09,8.04,0xc2833b);
    lathe(.14,.61,.35,8.25,0x382932);
    lathe(.01,.12,.43,8.6,0xd18c45);
    // Flower heads follow the top and the front edge of the shrubs, clear of the leaves.
    for (const [offset, y, z] of [[-1.08,3.06,1.56],[.1,3.54,1.64],[1.16,3.22,1.6],[.56,2.51,2.23],[-.65,2.46,2.28]]) {
      for (let k=0;k<17;k++) {
        const t = k * 2.4, r = Math.sqrt(k / 17) * .46;
        add(new THREE.IcosahedronGeometry(.107 + .034 * Math.cos(k),0)
          .translate(x + side * (offset + Math.cos(t) * r), y + Math.sin(t) * r * .66, z + .34 - r * .68),
        [0xff549e,0xbd2354,0xffc7cf,0xda338a][k%4]);
      }
    }
  }
  const geometry = keep(new THREE.BufferGeometry());
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const mesh = new THREE.Mesh(geometry, keep(new THREE.MeshBasicMaterial({ vertexColors:true })));
  mesh.raycast = () => undefined;
  return mesh;
}

/** Fit the two columns in portrait and keep the marquee under the header in landscape. */
export function gateFraming(distance: number, aspect: number, fov: number, lens: number) {
  const halfHeight = Math.max(10.9, 11.6 / aspect);
  return { halfHeight, zoom: Math.min(lens, Math.max(.1, distance - .6) * Math.tan(fov * Math.PI / 360) / halfHeight) };
}

export function homeGate(keep: Keep, scale: number, small: boolean, redraw: () => void) {
  const group = new THREE.Group();
  group.scale.setScalar(1 / scale);
  const height = 12, radius = ARCH.width * scale / 2, spring = ARCH.height * scale - radius;
  const texture = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const map = keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = small ? 1 : 4;
    return { pen: canvas.getContext('2d')!, map };
  };
  const dark = keep(new THREE.MeshBasicMaterial({ color:0x211c23 }));
  const arch = gateArch(keep, radius, spring, height + .45, small);
  arch.traverse((part) => { part.userData = { index:HOME, part:'surround' }; });
  group.add(arch, garden(keep));

  const w = 20.7, h = w * panelHeight / panelWidth;
  const frame = new THREE.Mesh(keep(new THREE.BoxGeometry(w-1.6,h-1.12,.8)),dark);
  frame.position.set(0,height+h/2-.48,.16);
  frame.userData = { index:HOME, part:'scores' };
  const display = texture(panelWidth,panelHeight);
  const panel = new THREE.Mesh(keep(new THREE.PlaneGeometry(w,h)),
    keep(new THREE.MeshBasicMaterial({map:display.map,alphaTest:.5})));
  panel.position.set(0,height+h/2-.12,.6);
  panel.userData = { index:HOME, part:'scores' };
  group.add(frame, panel);
  let sign: Marquee = { id:'', title:'', rows:[] }, previous = '';
  const album = new Map<string, HTMLImageElement | null | undefined>();
  /** Undefined while a picture is on its way, null when there is none. */
  const pictures = (src: string | undefined) => {
    if (!src) return null;
    if (!album.has(src)) {
      album.set(src, undefined);
      const image = new Image();
      image.crossOrigin = 'anonymous';
      const done = (found: HTMLImageElement | null) => { album.set(src, found); if (!closed) draw(); };
      image.onload = () => done(image);
      image.onerror = () => done(null);
      image.src = src;
    }
    return album.get(src);
  };
  const draw = () => {
    paintMarquee(display.pen,sign,pictures);
    display.map.needsUpdate = true;
    redraw();
  };
  let closed = false, started = false;
  const update = (next: Marquee) => {
    const key = JSON.stringify(next);
    if (previous === key || closed) return;
    previous = key; sign = next;
    draw();
    if (started || !document.fonts?.load) return;
    started = true;
    void document.fonts.load('39px "Arcade score"').then(() => { if (!closed) draw(); }).catch(() => undefined);
  };
  return {
    group, update, panel,
    pick: (uv: THREE.Vector2) => pickedScore(sign,uv.x),
    close: () => { closed = true; },
  };
}
