import * as THREE from 'three';
import { HOME } from '../arcade-view';
import { paintMarquee, panelHeight, panelWidth, pickedScore, type Marquee } from './marquee';
import { ARCH } from './portal';

type Keep = <T extends { dispose: () => void }>(obj: T) => T;
type Pen = CanvasRenderingContext2D;

function halo(p: Pen, x: number, y: number, radius: number, light: string) {
  const gradient = p.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, 'transparent');
  p.fillStyle = gradient;
  p.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Work in metres. Only the masonry and its brass inlay are painted here. */
function masonry(p: Pen, width: number, height: number, radius: number, spring: number) {
  p.save();
  p.scale(p.canvas.width / width, -p.canvas.height / height);
  p.translate(width / 2, -height);
  let seed = 127;
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  p.fillStyle = '#100f19';
  p.fillRect(-width / 2, 0, width, height);
  for (let j = 0; j < 20; j++) {
    for (let i = -10; i < 10; i++) {
      const x = i * 1.14 + (j % 2) * .57, y = j * .56;
      const grain = 31 + Math.floor(next() * 18);
      p.fillStyle = 'rgb(' + grain + ',' + (grain - 3) + ',' + (grain + 7) + ')';
      p.fillRect(x, y, 1.12, .54);
      p.fillStyle = '#ccab9347';
      p.fillRect(x, y + .516, 1.12, .024);
    }
  }
  for (let n = 0; n < 8000; n++) {
    p.fillStyle = n % 2 ? '#f6d5aa0e' : '#04050c18';
    p.fillRect((next() - .5) * width, next() * height, next() * .075, .025);
  }
  const cap = p.createLinearGradient(0, height, 0, height - 1.05);
  cap.addColorStop(0, '#ffb66699'); cap.addColorStop(1, '#ff883300');
  p.fillStyle = cap; p.fillRect(-width / 2, height - 1.05, width, 1.05);
  for (const side of [-1,1]) {
    halo(p, side * 8.38, 7.5, 4.65, '#ff9038be');
    p.save();
    p.scale(side, 1);
    p.lineJoin = 'round';
    p.beginPath(); p.moveTo(6,0); p.lineTo(6,7.66); p.lineTo(6.6,8.35); p.lineTo(6.6,height);
    for (const [w, c] of [[1.17,'#171219'],[1.09,'#836657'],[1,'#302d39'],[.76,'#16131b'],[.62,'#574743'],[.56,'#2c2730']] as const) {
      p.strokeStyle = c; p.lineWidth = w; p.stroke();
    }
    for (const [x,y,h] of [[6,2,.75],[6,5.6,1.8],[6.6,9,.88]]) {
      p.shadowColor = '#ff7b13'; p.shadowBlur = 12;
      p.fillStyle = '#ff8414'; p.fillRect(x-.083,y,.166,h);
      p.fillStyle = '#fff8c6'; p.fillRect(x-.037,y,.074,h);
    }
    p.restore();
  }
  p.beginPath();
  p.moveTo(-radius,0); p.lineTo(-radius,spring);
  p.arc(0,spring,radius,Math.PI,0,true); p.lineTo(radius,0);
  for (const [w,c] of [[.98,'#0c0d10'],[.88,'#a5a8b0'],[.81,'#3a3c43'],[.6,'#14151a'],[.22,'#d3d8e1']] as const) {
    p.strokeStyle = c; p.lineWidth = w; p.stroke();
  }
  p.restore();
}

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
  const height = 10.86, width = 19, radius = ARCH.width * scale / 2, spring = ARCH.height * scale - radius;
  const wall = new THREE.Shape();
  wall.moveTo(-width/2,0); wall.lineTo(-radius,0); wall.lineTo(-radius,spring);
  wall.absarc(0,spring,radius,Math.PI,0,true);
  wall.lineTo(radius,0); wall.lineTo(width/2,0); wall.lineTo(width/2,height); wall.lineTo(-width/2,height); wall.closePath();
  const texture = (w: number, h: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const map = keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = small ? 1 : 4;
    return { pen: canvas.getContext('2d')!, map };
  };
  const stone = texture(small ? 768 : 1536, small ? 448 : 896);
  masonry(stone.pen, width, height, radius, spring);
  const wallGeometry = keep(new THREE.ExtrudeGeometry(wall,{ depth:.64, bevelEnabled:false, curveSegments:32 }));
  const uv = wallGeometry.getAttribute('uv'), position = wallGeometry.getAttribute('position');
  for (let i=0;i<uv.count;i++) uv.setXY(i,position.getX(i)/width+.5,position.getY(i)/height);
  const dark = keep(new THREE.MeshBasicMaterial({ color:0x211c23 }));
  const stonework = new THREE.Mesh(wallGeometry, [keep(new THREE.MeshBasicMaterial({map:stone.map})), dark]);
  stonework.position.z = -.72;
  stonework.userData = { index:HOME, part:'surround' };
  group.add(stonework, garden(keep));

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
