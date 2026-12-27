import * as T from 'three';
import { surface } from './kit';

type Pen = CanvasRenderingContext2D;
type Look = { color: string; size?: number; ears?: string; hat?: 'bow' | 'top' | 'party' | 'bun' | 'cap'; specs?: boolean; tash?: boolean; pearls?: boolean; tie?: boolean; tv?: boolean; phone?: boolean; wave?: boolean; wink?: boolean; antenna?: boolean };

const CELL = { w: 320, h: 256, across: 4, down: 4 };
/** Every picture and label on the desks, by its place on one sheet, so all of them are one draw. */
export const pictures = ['echos', 'gary', 'ideas', 'miras', 'moon', 'orbit', 'kais', 'crush', 'poem', 'junos', 'headshot', 'clapper', 'atlases', 'team', 'plate', 'popcorn'] as const;
export type Picture = (typeof pictures)[number];

const pill = (g: Pen, x: number, y: number, w: number, h: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const dot = (g: Pen, x: number, y: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const wall = (g: Pen, from: string, to: string) => { const f = g.createLinearGradient(0, 0, 0, CELL.h); f.addColorStop(0, from); f.addColorStop(1, to); g.fillStyle = f; g.fillRect(0, 0, CELL.w, CELL.h); };
const words = (g: Pen, text: string, x: number, y: number, font: string, color: string, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, 0, 0); g.restore(); };
const heart = (g: Pen, x: number, y: number, s: number, color: string) => { g.fillStyle = color; g.beginPath(); g.moveTo(x, y + s); g.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.2, x, y - s * 0.35); g.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.6, y - s * 0.2, x, y + s); g.fill(); };

/** One of the family from the chest up: a metal head with a glass visor and lit ears, with whatever makes them them. `y` is the chin. */
function relative(g: Pen, x: number, y: number, { color, size = 1, ears = '#eef4ff', hat, specs, tash, pearls, tie, tv, phone, wave, wink, antenna }: Look) {
  g.save(); g.translate(x, y); g.scale(size, size);
  if (wave) { g.strokeStyle = color; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(34, 34); g.quadraticCurveTo(62, 22, 58, -22); g.stroke(); dot(g, 58, -30, 9, '#1b1f2a'); }
  pill(g, -8, -8, 16, 20, 4, '#14171f');
  const chest = g.createLinearGradient(-44, 0, 44, 0); chest.addColorStop(0, color); chest.addColorStop(0.35, color); chest.addColorStop(1, '#0b0e16');
  g.fillStyle = color; g.beginPath(); g.roundRect(-44, 8, 88, 150, 30); g.fill();
  g.globalAlpha = 0.35; g.fillStyle = chest; g.fill(); g.globalAlpha = 1;
  if (tv) {
    pill(g, -40, -70, 80, 62, 10, '#1a1412'); pill(g, -33, -63, 66, 48, 8, '#cfe6ff'); g.strokeStyle = '#1a1412'; g.lineWidth = 4; g.beginPath(); g.moveTo(-4, -70); g.lineTo(-22, -92); g.moveTo(4, -70); g.lineTo(24, -90); g.stroke();
    dot(g, -13, -42, 5, '#1a1412'); dot(g, 13, -42, 5, '#1a1412'); g.lineWidth = 3; g.beginPath(); g.arc(0, -36, 9, 0.3, Math.PI - 0.3); g.stroke();
  } else {
    // A metal head with a glass visor, and lights behind it for a face.
    const shell = g.createLinearGradient(-30, -72, 30, 0); shell.addColorStop(0, '#f4f7fc'); shell.addColorStop(0.5, '#c2cad8'); shell.addColorStop(1, '#7f899b');
    for (const side of [-1, 1]) { dot(g, side * 34, -36, 10, color); dot(g, side * 37, -36, 5, ears); }
    pill(g, -33, -72, 66, 68, 27, '#c2cad8'); g.fillStyle = shell; g.fill();
    pill(g, -26, -56, 52, 38, 17, '#10192c'); pill(g, -20, -53, 26, 7, 3.5, '#ffffff22');
    for (const side of [-1, 1]) pill(g, side * 11 - 5, wink && side > 0 ? -39 : -46, 10, wink && side > 0 ? 4 : 14, wink && side > 0 ? 2 : 5, '#7fe6ff');
    if (!tash) for (let i = -1; i <= 1; i++) pill(g, i * 6 - 2, i ? -27 : -25, 4, 4, 1, '#7fe6ff');
  }
  if (phone) { pill(g, -30, -84, 60, 15, 7, '#7a2f22'); dot(g, -28, -72, 12, '#7a2f22'); dot(g, 28, -72, 12, '#7a2f22'); }
  if (antenna) { g.strokeStyle = '#aab3c4'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -70); g.lineTo(4, -92); g.stroke(); dot(g, 4, -94, 6, '#ffcf5a'); }
  if (specs) { g.strokeStyle = '#d9b45a'; g.lineWidth = 3; for (const side of [-1, 1]) { g.beginPath(); g.arc(side * 11, -39, 11, 0, Math.PI * 2); g.stroke(); } }
  if (tash) { g.fillStyle = '#4a5263'; g.beginPath(); g.ellipse(-9, -16, 12, 5, 0.25, 0, Math.PI * 2); g.ellipse(9, -16, 12, 5, -0.25, 0, Math.PI * 2); g.fill(); }
  if (hat === 'bow') { g.fillStyle = '#ff6fa3'; g.beginPath(); g.moveTo(14, -70); g.lineTo(0, -82); g.lineTo(0, -58); g.fill(); g.beginPath(); g.moveTo(14, -70); g.lineTo(30, -80); g.lineTo(28, -56); g.fill(); dot(g, 14, -69, 5, '#d64a80'); }
  if (hat === 'top') { pill(g, -30, -74, 60, 7, 3, '#11131a'); pill(g, -20, -112, 40, 42, 4, '#11131a'); pill(g, -20, -84, 40, 7, 0, color); }
  if (hat === 'party') { g.fillStyle = '#ffcf5a'; g.beginPath(); g.moveTo(-17, -66); g.lineTo(17, -66); g.lineTo(3, -110); g.fill(); dot(g, 3, -110, 6, '#ff6fa3'); }
  if (hat === 'bun') { dot(g, 0, -76, 14, '#c9ced8'); }
  if (hat === 'cap') { g.fillStyle = color; g.beginPath(); g.arc(0, -48, 32, Math.PI, 0); g.fill(); pill(g, 0, -53, 50, 8, 4, color); }
  if (pearls) for (let i = -3; i <= 3; i++) dot(g, i * 8, 12 + (9 - i * i) * 0.9, 4.2, '#fff');
  if (tie) { g.fillStyle = '#c23b4a'; g.beginPath(); g.moveTo(-6, 10); g.lineTo(6, 10); g.lineTo(9, 52); g.lineTo(0, 62); g.lineTo(-9, 52); g.fill(); }
  g.restore();
}

const draw: Record<Picture, (g: Pen) => void> = {
  // Everybody talks at once, nobody stands still, and one was too quick for the camera.
  echos(g) {
    wall(g, '#ffd98a', '#f29a5c'); for (let i = 0; i < 26; i++) dot(g, (i * 73) % 320, (i * 41) % 150, 4, ['#ff6fa3', '#fff', '#7a5cff'][i % 3]);
    relative(g, 74, 150, { color: '#8d5bf0', tash: true, hat: 'party', size: 1.05 }); relative(g, 246, 152, { color: '#b58cff', hat: 'bow', pearls: true, wave: true });
    relative(g, 160, 168, { color: '#7440de', size: 0.9, wave: true, antenna: true }); relative(g, 112, 214, { color: '#a77bff', size: 0.62, wink: true, hat: 'party' });
    g.globalAlpha = 0.35; for (let i = 0; i < 4; i++) relative(g, 206 + i * 9, 218, { color: '#8d5bf0', size: 0.55, antenna: true }); g.globalAlpha = 1;
  },
  gary(g) {
    wall(g, '#bfe9ff', '#7fc0e8'); pill(g, 52, 84, 216, 92, 14, '#2b2f3c'); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) pill(g, 62 + i * 22, 94 + r * 24, 18, 19, 4, (i * 3 + r) % 7 ? '#eef1f7' : '#8d5bf0');
    dot(g, 128, 74, 11, '#fff'); dot(g, 190, 74, 11, '#fff'); dot(g, 131, 76, 5, '#12141b'); dot(g, 193, 76, 5, '#12141b'); words(g, 'GARY', 160, 226, '800 40px Manrope,system-ui', '#12304a'); heart(g, 252, 206, 13, '#ff4f78');
  },
  ideas(g) { wall(g, '#ffe27a', '#ffd24f'); words(g, 'IDEAS!', 160, 92, '800 58px Manrope,system-ui', '#3a2a08', -0.06); words(g, 'more ideas!!', 160, 158, '600 36px Manrope,system-ui', '#6a4a10', 0.03); words(g, 'soup?', 214, 218, '600 34px Manrope,system-ui', '#8d5bf0', -0.1); },
  miras(g) {
    wall(g, '#dfe7f2', '#aab9d2'); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.arc(160, 128, 116, 0, Math.PI * 2); g.stroke();
    relative(g, 92, 150, { color: '#c3cede', tie: true, specs: true, size: 1.02 }); relative(g, 228, 150, { color: '#f7f9fd', hat: 'bun', pearls: true, size: 1.02 }); relative(g, 160, 202, { color: '#eef3fb', hat: 'bow', size: 0.74 });
  },
  // Nobody has ever proved it is not a lamp.
  moon(g) {
    wall(g, '#a9764a', '#8a5a36'); for (const [x, y, t] of [[62, 70, -0.08], [248, 62, 0.07], [76, 188, 0.05], [252, 190, -0.06]] as const) { g.save(); g.translate(x, y); g.rotate(t); pill(g, -42, -34, 84, 68, 3, '#f6f2e8'); g.restore(); }
    dot(g, 62, 70, 22, '#c9ced8'); dot(g, 54, 64, 5, '#a7adba'); dot(g, 70, 78, 6, '#a7adba'); pill(g, 232, 44, 32, 24, 12, '#ffd24a'); pill(g, 243, 66, 10, 16, 3, '#8b93a3'); words(g, 'DOOR?', 76, 197, '800 24px Manrope,system-ui', '#20242f'); words(g, 'WHO?', 252, 199, '800 26px Manrope,system-ui', '#20242f', -0.06);
    g.strokeStyle = '#e0303f'; g.lineWidth = 4; g.beginPath(); g.moveTo(62, 44); g.lineTo(248, 36); g.lineTo(76, 164); g.lineTo(252, 164); g.lineTo(62, 44); g.stroke(); for (const [x, y] of [[62, 44], [248, 36], [76, 164], [252, 164]]) dot(g, x, y, 7, '#ff5560'); words(g, '=', 160, 80, '800 54px Manrope,system-ui', '#e0303f');
  },
  orbit(g) { wall(g, '#f4f6fa', '#dfe5ee'); for (let i = 0; i < 5; i++) { g.strokeStyle = ['#8fd0ff', '#c5b2ff', '#ffb3d2', '#ffd9a0', '#a8efc6'][i]; g.lineWidth = 9; g.beginPath(); g.arc(160, 128, 20 + i * 21, i, i + 4.6); g.stroke(); } },
  // Grandma was a telephone. Everyone in the family still answers on the first ring.
  kais(g) {
    wall(g, '#7fd0c8', '#3f8fae'); relative(g, 84, 146, { color: '#2e6fd0', hat: 'cap', size: 1 }); relative(g, 240, 148, { color: '#c85a3a', phone: true, specs: true, pearls: true, size: 1.02 }); relative(g, 160, 190, { color: '#4f9bff', size: 0.78, wave: true, antenna: true });
  },
  // Printed small, kept close, never mentioned.
  crush(g) { wall(g, '#ffd6e4', '#ff9fbf'); relative(g, 160, 158, { color: '#f7f9fd', size: 1.3 }); heart(g, 60, 70, 20, '#ff3f70'); heart(g, 262, 96, 14, '#ff3f70'); heart(g, 74, 160, 10, '#fff'); },
  poem(g) { wall(g, '#f7f3e7', '#ece5d0'); for (let i = 0; i < 6; i++) { g.fillStyle = '#9db6d8'; g.fillRect(20, 66 + i * 34, 280, 2); } g.textAlign = 'left'; g.font = 'italic 600 29px Georgia,serif'; g.fillStyle = '#23407a'; ['Dear Mira,', 'you are like 5 bars.', 'I am like a cable.', 'beep beep beep'].forEach((line, i) => g.fillText(line, 28, 60 + i * 34)); g.strokeStyle = '#c23b4a'; g.lineWidth = 4; g.beginPath(); g.moveTo(26, 152); g.lineTo(236, 158); g.stroke(); heart(g, 268, 200, 16, '#c23b4a'); },
  junos(g) {
    wall(g, '#9d1f2f', '#5e0f1d'); for (let i = 0; i < 11; i++) { g.fillStyle = i % 2 ? '#00000030' : '#ffffff10'; g.fillRect(i * 30, 0, 15, 256); } g.fillStyle = '#ffe2a855'; g.beginPath(); g.ellipse(160, 232, 170, 46, 0, 0, Math.PI * 2); g.fill();
    relative(g, 82, 152, { color: '#d8662f', tv: true, tie: true }); relative(g, 238, 152, { color: '#ffb04a', tv: true, pearls: true }); relative(g, 160, 186, { color: '#ff6a36', hat: 'top', size: 0.84, wave: true });
  },
  headshot(g) { wall(g, '#23262f', '#0d0f15'); const f = g.createRadialGradient(160, 90, 10, 160, 110, 170); f.addColorStop(0, '#ffcf8a88'); f.addColorStop(1, '#ffcf8a00'); g.fillStyle = f; g.fillRect(0, 0, 320, 256); relative(g, 160, 150, { color: '#ff6a36', size: 1.35, wink: true, hat: 'top' }); words(g, 'To me, love Juno', 176, 234, 'italic 700 32px Georgia,serif', '#fff', -0.07); },
  clapper(g) { wall(g, '#14161d', '#14161d'); for (let i = -1; i < 8; i++) { g.fillStyle = '#f3f5f9'; g.beginPath(); g.moveTo(i * 52, 0); g.lineTo(i * 52 + 26, 0); g.lineTo(i * 52 + 50, 54); g.lineTo(i * 52 + 24, 54); g.fill(); } g.fillStyle = '#f3f5f9'; g.fillRect(14, 66, 292, 3); words(g, 'JUNO: THE MOVIE', 160, 122, '800 31px Manrope,system-ui', '#f3f5f9'); words(g, 'SCENE 1   TAKE 40', 160, 172, '700 28px Manrope,system-ui', '#ffb04a'); words(g, 'DIRECTOR: JUNO', 160, 220, '600 24px Manrope,system-ui', '#aab3c4'); },
  // He was the baby.
  atlases(g) {
    wall(g, '#cfd8e6', '#8494ad'); g.fillStyle = '#5d6b84'; g.beginPath(); g.moveTo(0, 210); g.lineTo(90, 120); g.lineTo(180, 200); g.lineTo(250, 130); g.lineTo(320, 190); g.lineTo(320, 256); g.lineTo(0, 256); g.fill();
    relative(g, 160, 118, { color: '#8a94a8', size: 1.62, hat: 'bow' }); relative(g, 48, 206, { color: '#6c7689', tash: true, hat: 'top', size: 0.72 }); relative(g, 274, 206, { color: '#b4bccb', hat: 'bun', pearls: true, size: 0.72 });
  },
  team(g) { wall(g, '#132038', '#0a1020'); for (let i = 0; i < 40; i++) dot(g, (i * 97) % 320, (i * 53) % 170, 1.6, '#dfe8ff'); relative(g, 160, 128, { color: '#9aa3b5', size: 1.1 }); relative(g, 48, 168, { color: '#8d5bf0', size: 0.82, wave: true, antenna: true }); relative(g, 118, 188, { color: '#f7f9fd', size: 0.8 }); relative(g, 204, 188, { color: '#4f9bff', size: 0.8 }); relative(g, 274, 172, { color: '#ff6a36', size: 0.82, wink: true }); },
  plate(g) { wall(g, '#d9b45a', '#a9812f'); words(g, 'ATLAS', 160, 108, '800 74px Manrope,system-ui', '#2a1e08'); words(g, 'CHIEF OF SAYING NO', 160, 176, '800 28px Manrope,system-ui', '#2a1e08'); },
  popcorn(g) { for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#f6f2ea' : '#d42f3c'; g.fillRect(i * 32, 0, 32, 256); } pill(g, 70, 84, 180, 78, 39, '#f6f2ea'); words(g, 'BOLTS', 160, 138, '800 44px Manrope,system-ui', '#d42f3c'); },
};

/** The sheet with all of them, and a flat piece that shows one. */
export function album() {
  const { ctx: g, map } = surface(CELL.w * CELL.across, CELL.h * CELL.down);
  pictures.forEach((name, i) => {
    g.save(); g.translate((i % CELL.across) * CELL.w, Math.floor(i / CELL.across) * CELL.h); g.beginPath(); g.rect(0, 0, CELL.w, CELL.h); g.clip();
    draw[name](g); g.restore();
  });
  map.needsUpdate = true;
  const material = new T.MeshBasicMaterial({ map, color: 0xb9bec9 });
  /** Cuts a shape's picture out of the sheet. */
  const cut = (shape: T.BufferGeometry, name: Picture, turns = 1) => {
    const i = pictures.indexOf(name), uv = shape.attributes.uv, u = i % CELL.across, v = CELL.down - 1 - Math.floor(i / CELL.across), edge = 0.006;
    for (let k = 0; k < uv.count; k++) {
      const across = Math.min(1, uv.getX(k) * turns);
      uv.setXY(k, (u + edge + across * (1 - edge * 2)) / CELL.across, (v + edge + uv.getY(k) * (1 - edge * 2)) / CELL.down);
    }
    return shape;
  };
  return { material, cut };
}
