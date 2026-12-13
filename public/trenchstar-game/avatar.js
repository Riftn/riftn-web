import * as THREE from 'three';
import { isV2, cleanLook2, buildAvatar2 } from './avatar2.js?v=20261213-atelier';

// Earlier looks used different palette indices and part numbers.
export function cleanLook(input) {
  if (!input || isV2(input)) return cleanLook2(input);
  const cloth = [0,1,2,4,6,7,8,9,10,11,12,14,15,16,17,3];
  const map = {
    sk:[1,2,4,5,6,7,8,9,10,11], hc:[0,2,3,4,5,6,7,8,9,10,13,15],
    tc:cloth, bc:cloth, sc:cloth, hr:[7,3,2,0,5,2,5,4], tp:[0,1,2,0],
    bt:[0,1,2,0], hat:[0,1,2,0,3,0], ac:[0,1,2,0,0], ey:[0,1,3,3,2,4],
  };
  const look = { v:2, st:1, ft:0, h:input.h };
  for (const [key, values] of Object.entries(map)) look[key] = values[input[key]] ?? values[0];
  return cleanLook2(look);
}
export const buildAvatar = input => buildAvatar2(cleanLook(input));

const STORE = 'chartopia.look';
export function savedLook() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return cleanLook(JSON.parse(raw));
  } catch (e) {}
  return null;
}
export function saveLook(look) {
  try { localStorage.setItem(STORE, JSON.stringify(cleanLook(look))); } catch (e) {}
}

/** A name tag that always faces the camera and stays readable over anything. */
export function nameTag(text, opts = {}) {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d');
  const font = '600 34px "Chakra Petch", system-ui, sans-serif';
  c.font = font;
  const label = String(text || '').slice(0, 26);
  const w = Math.ceil(c.measureText(label).width) + 44 + (opts.dot ? 22 : 0);
  cv.width = Math.max(96, w) + 52;
  cv.height = 60;
  function paint(speaking) {
    c.clearRect(0,0,cv.width,cv.height);
    const width = cv.width - (speaking ? 0 : 52);
    c.font = font;
    c.fillStyle = 'rgba(12,18,24,0.82)';
    const r = 18;
    c.beginPath();
    c.roundRect ? c.roundRect(2, 4, width - 4, 52, r) : c.rect(2, 4, width - 4, 52);
    c.fill();
    c.strokeStyle = opts.me ? 'rgba(47,232,140,0.85)' : 'rgba(255,255,255,0.22)';
    c.lineWidth = 2;
    c.stroke();
    let x = 22;
    if (opts.dot) {
      c.fillStyle = '#2fe88c';
      c.beginPath();
      c.arc(x + 6, 30, 7, 0, Math.PI * 2);
      c.fill();
      x += 22;
    }
    c.fillStyle = '#eef6fb';
    c.textBaseline = 'middle';
    c.fillText(label, x, 31);
    if (speaking) {
      const x = width - 53;
      c.fillStyle = c.strokeStyle = '#63ffc3';
      c.beginPath();
      c.moveTo(x,24); c.lineTo(x+7,24); c.lineTo(x+17,15);
      c.lineTo(x+17,45); c.lineTo(x+7,36); c.lineTo(x,36);
      c.closePath(); c.fill();
      c.lineWidth = 4; c.lineCap = 'round';
      for (const radius of [10,18]) {
        c.beginPath(); c.arc(x+16,30,radius,-.83,.83); c.stroke();
      }
    }
  }
  paint(false);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  const h = 0.2;
  sp.scale.set(h * (cv.width / cv.height), h, 1);
  let active = false;
  sp.center.x = (cv.width - 52) / (2 * cv.width);
  sp.setSpeaking = on => {
    if (active === on) return;
    active = on;
    paint(on);
    sp.center.x = on ? .5 : (cv.width - 52) / (2 * cv.width);
    tex.needsUpdate = true;
  };
  sp.releaseTag = () => { tex.dispose(); sp.material.dispose(); };
  sp.renderOrder = 999;
  return sp;
}

const EMOJI = { wave: '👋', clap: '👏', heart: '❤️', laugh: '😂', fire: '🔥', dance: '🕺' };
export const EMOTES = Object.keys(EMOJI);
export function emoteGlyph(e) { return EMOJI[e] || ''; }

/** A floating emoji that rises and fades; call tick(dt) until it returns false. */
export function emoteBubble(e) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const c = cv.getContext('2d');
  c.font = '72px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(EMOJI[e] || '✨', 48, 54);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  sp.renderOrder = 1000;
  sp.scale.set(0.42, 0.42, 1);
  let t = 0;
  return {
    sprite: sp,
    tick(dt) {
      t += dt;
      sp.position.y += dt * 0.35;
      const s = 0.42 * Math.min(1, t * 6);
      sp.scale.set(s, s, 1);
      sp.material.opacity = t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / 0.6);
      if (t > 2.2) {
        sp.removeFromParent();
        tex.dispose();
        sp.material.dispose();
        return false;
      }
      return true;
    },
  };
}
