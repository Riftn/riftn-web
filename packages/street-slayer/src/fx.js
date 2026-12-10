/**
 * Everything that makes a hit feel like a hit: sparks, dust, impact sprites,
 * blood, damage numbers, combo callouts, screen shake, zoom punches, flashes
 * and the light a blow throws on the wet street. Driven only by world events,
 * so a partner watching over the network gets exactly the same show.
 */
import { animLen } from './anim.js';
import { FIGHTERS } from './tuning.js';

const SLOT_COLOURS = ['#ffd54a', '#5fd3ff', '#ff6bd6', '#8dff6b'];

export const COMBO_WORDS = [
  [50, 'SLAYER'],
  [35, 'SAVAGE'],
  [20, 'BRUTAL'],
  [12, 'WICKED'],
  [6, 'NICE'],
];

export class Fx {
  constructor(sound) {
    this.sound = sound;
    this.parts = [];
    this.sprites = [];
    this.texts = [];
    this.lights = [];
    this.shakeA = 0;
    this.zoom = 0;
    this.flashA = 0;
    this.flashColor = '#fff';
    this.banner = null;
    this.bossBar = null;
    this.bossIntro = 0;
    this.combo = {}; // slot -> { n, t, word }
    this.goT = 0;
    this.specialT = 0;
    this.specialColor = '#fff';
    this.lock = null;
    this.tells = new Map();
    this.notes = [];
  }

  note(text, seconds = 2.4) {
    this.notes.push({ text, t: 0, life: seconds });
  }

  spark(x, y, n, power, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (180 + Math.random() * 420) * power;
      this.parts.push({
        kind: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 - 60, life: 0.18 + Math.random() * 0.22, t: 0,
        color, w: 1.5 + Math.random() * 1.5 * power,
      });
    }
  }

  dust(x, y, n, big = false) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        kind: 'dust', x: x + (Math.random() - 0.5) * 40, y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * (big ? 260 : 140), vy: -20 - Math.random() * 50, life: 0.45 + Math.random() * 0.4, t: 0,
        r: (big ? 10 : 6) + Math.random() * 8,
      });
    }
  }

  drops(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        kind: 'drop', x, y, vx: (Math.random() - 0.5) * 300, vy: -120 - Math.random() * 260, g: 900,
        life: 0.5 + Math.random() * 0.3, t: 0, color, floor: y + 40 + Math.random() * 30, r: 1.5 + Math.random() * 1.5,
      });
    }
  }

  ring(x, y, color, max = 140, life = 0.4) {
    this.parts.push({ kind: 'ring', x, y, life, t: 0, color, max });
  }

  anim(role, name, x, y, opts = {}) {
    this.sprites.push({ role, name, x, y, t: 0, len: animLen(role, name), ...opts });
  }

  light(x, y, color, r, life) {
    this.lights.push({ x, y, color, r, life, t: 0 });
  }

  shake(a) {
    this.shakeA = Math.min(22, Math.max(this.shakeA, a));
  }

  text(x, y, str, color, size, opts = {}) {
    this.texts.push({ x, y, str, color, size, t: 0, life: opts.life ?? 0.75, vy: opts.vy ?? -70, pop: opts.pop ?? 1 });
  }

  /** Read one world event and stage its effects. `cam` is the camera left. */
  event(ev, cam, mySlot = 0) {
    const s = this.sound;
    const sx = { x: ev.x, camX: cam };
    switch (ev.t) {
      case 'hit': {
        const heavy = ev.heavy || ev.kill;
        const y = ev.y - ev.z;
        const col = heavy ? '#fff2a8' : '#ffffff';
        this.spark(ev.x, y, heavy ? 16 : 8, heavy ? 1.3 : 0.8, col);
        this.anim('impact', heavy ? 'impact_effect2' : 'impact_effect', ev.x, y, { scale: heavy ? 1.4 : 1, add: true });
        this.light(ev.x, y, heavy ? 'rgba(255,220,140,' : 'rgba(255,255,255,', heavy ? 150 : 90, 0.16);
        if (ev.kill && !ev.boss) {
          this.anim('blood', 'blood_effect', ev.x, y, { scale: 0.7 });
          this.drops(ev.x, y, 10, '#c4122f');
          s.play('blood', { ...sx, vol: 0.7 });
        }
        s.play(heavy ? 'sword' : 'punch', { ...sx, vol: heavy ? 0.95 : 0.8 });
        if (heavy) s.thump(ev.kill ? 1.2 : 0.9);
        this.shake(heavy ? (ev.kill ? 9 : 6) : 2.5);
        if (heavy) this.zoom = Math.max(this.zoom, ev.kill ? 0.05 : 0.03);
        const colour = SLOT_COLOURS[ev.slot] || '#fff';
        this.text(ev.x + (Math.random() - 0.5) * 20, y - 14, String(ev.dmg), heavy ? '#ffe066' : colour, heavy ? 26 : 19, { pop: heavy ? 1.5 : 1.15 });
        if (ev.combo > 1) this.setCombo(ev.slot, ev.combo);
        break;
      }
      case 'ouch': {
        const y = ev.y - ev.z;
        this.spark(ev.x, y, ev.heavy ? 12 : 6, 1, '#ff5d5d');
        this.anim('impact', 'impact_effect', ev.x, y, { scale: 1.1, add: true, tint: true });
        this.light(ev.x, y, 'rgba(255,60,60,', 120, 0.2);
        s.play(ev.heavy ? 'sword' : 'punch', { ...sx, vol: 0.9, rate: 0.85 });
        if (ev.heavy) s.thump(1);
        this.shake(ev.heavy ? 8 : 4);
        this.text(ev.x, y - 10, `-${ev.dmg}`, '#ff5a5a', ev.heavy ? 24 : 18, { pop: 1.2 });
        if (ev.slot === mySlot) {
          this.flashA = Math.max(this.flashA, ev.heavy ? 0.35 : 0.18);
          this.flashColor = '#ff1b3b';
        }
        delete this.combo[ev.slot];
        break;
      }
      case 'down':
        this.dust(ev.x, ev.y, ev.big ? 16 : 9, ev.big);
        s.play('down', { ...sx, vol: 0.8 });
        break;
      case 'land':
        this.dust(ev.x, ev.y, ev.big ? 14 : 5, ev.big);
        s.play('land', { ...sx, vol: ev.big ? 1 : 0.5 });
        if (ev.big) this.ring(ev.x, ev.y, 'rgba(150,200,255,', 160, 0.45);
        break;
      case 'dead':
        this.anim('ice', 'rock_effect', ev.x, ev.y - 6, { scale: 0.8 });
        break;
      case 'sfx':
        s.play(ev.s, { ...sx, vol: ev.s === 'whoosh' ? 0.45 : 0.8 });
        break;
      case 'special': {
        const c = FIGHTERS[ev.c]?.color || '#fff';
        this.specialT = 1;
        this.specialColor = c;
        this.flashA = 0.55;
        this.flashColor = c;
        this.ring(ev.x, ev.y - 50, hexA(c), 260, 0.6);
        this.ring(ev.x, ev.y - 50, 'rgba(255,255,255,', 180, 0.4);
        this.spark(ev.x, ev.y - 60, 40, 1.6, c);
        this.light(ev.x, ev.y - 40, hexA(c), 320, 0.7);
        s.play('special', { ...sx, vol: 1 });
        s.riser(0.5);
        s.thump(1.4);
        this.zoom = 0.07;
        break;
      }
      case 'nometer':
        if (ev.slot === mySlot) {
          s.play('no', { vol: 0.6 });
          this.meterNudge = 0.5;
        }
        break;
      case 'tell':
        this.tells.set(ev.id, { t: 0, big: ev.big });
        break;
      case 'throw':
        s.play('whoosh', { ...sx, vol: 0.9, rate: 0.8 });
        this.shake(4);
        break;
      case 'drop':
        this.ring(ev.x, ev.y - 30, 'rgba(90,255,160,', 60, 0.5);
        break;
      case 'heal':
        s.play('heal', { ...sx });
        this.text(ev.x, ev.y - 90, '+150', '#62ffb0', 24, { pop: 1.4 });
        this.ring(ev.x, ev.y - 40, 'rgba(90,255,160,', 90, 0.5);
        this.light(ev.x, ev.y - 40, 'rgba(90,255,160,', 140, 0.4);
        break;
      case 'lock':
        this.lock = { t: 0 };
        if (ev.zone > 0) this.setBanner(`WAVE 1 / ${ev.waves}`, '#ffffff', 1.3);
        else this.setBanner('FIGHT!', '#ffd54a', 1.3, true);
        s.play('ok', { vol: 0.7 });
        break;
      case 'banner':
        this.setBanner(ev.text, '#ffffff', 1.3);
        s.play('select', { vol: 0.6 });
        break;
      case 'go':
        this.goT = 4;
        this.lock = null;
        s.play('ok', { vol: 0.8 });
        break;
      case 'boss':
        this.bossIntro = 3.2;
        this.bossBar = { life: ev.life, max: ev.max, shown: ev.life, name: ev.name };
        s.riser(2.4);
        s.duck(true);
        setTimeout(() => s.duck(false), 2600);
        break;
      case 'bosshp':
        if (this.bossBar) this.bossBar.life = ev.life;
        break;
      case 'roar':
        s.play('roar', { ...sx, vol: 1 });
        this.ring(ev.x, ev.y - 80, 'rgba(80,170,255,', 220, 0.6);
        this.shake(10);
        break;
      case 'slam':
        this.dust(ev.x, ev.y, 26, true);
        this.ring(ev.x, ev.y, 'rgba(255,255,255,', 180, 0.45);
        this.anim('ice', 'rock_effect', ev.x, ev.y, { scale: 1.6 });
        s.play('slam', { ...sx, vol: 1 });
        s.thump(1.5);
        break;
      case 'bossdown':
        this.flashA = 0.8;
        this.flashColor = '#ffffff';
        this.spark(ev.x, ev.y - 80, 60, 2, '#9fd8ff');
        this.ring(ev.x, ev.y - 80, 'rgba(255,255,255,', 400, 0.9);
        s.play('roar', { ...sx, vol: 1, rate: 0.7 });
        s.thump(2);
        this.setBanner('K.O.!', '#ff4d4d', 2.2, true);
        if (this.bossBar) this.bossBar.life = 0;
        break;
      case 'clear':
        this.setBanner('STREET CLEARED', '#ffd54a', 4, true);
        for (let i = 0; i < 6; i++) setTimeout(() => this.confetti(), i * 220);
        break;
      case 'ko':
        this.note(`${ev.name} is down`);
        break;
      case 'revive':
        this.ring(ev.x, ev.y - 40, 'rgba(90,255,160,', 120, 0.5);
        this.note(`${ev.name} is back up`);
        s.play('heal', { ...sx });
        break;
      case 'join':
        if (ev.slot > 0) this.note(`${ev.name} joined the fight`);
        break;
      case 'leave':
        this.note(`${ev.name} left`);
        break;
      case 'shake':
        this.shake(ev.a);
        break;
      default:
        break;
    }
  }

  confetti() {
    this.confettiAt = (this.confettiAt || 0) + 1;
    this.burstConfetti = true;
  }

  setBanner(text, color, life, big = false) {
    this.banner = { text, color, t: 0, life, big };
  }

  setCombo(slot, n) {
    let word = '';
    for (const [min, w] of COMBO_WORDS) {
      if (n >= min) {
        word = w;
        break;
      }
    }
    const prev = this.combo[slot];
    if (word && prev?.word !== word) this.sound.play('ok', { vol: 0.5, rate: 1.2 });
    this.combo[slot] = { n, t: 0, word, pop: 1 };
  }

  update(dt) {
    for (const p of this.parts) {
      p.t += dt;
      if (p.kind === 'spark') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.02, dt);
        p.vy = p.vy * Math.pow(0.02, dt) + 500 * dt;
      } else if (p.kind === 'dust') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.08, dt);
      } else if (p.kind === 'drop') {
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y > p.floor) {
          p.y = p.floor;
          p.vy = 0;
          p.vx *= 0.3;
        }
      } else if (p.kind === 'confetti') {
        p.vy += 220 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.a += p.va * dt;
      }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const s of this.sprites) s.t += dt;
    this.sprites = this.sprites.filter((s) => s.t < s.len);
    for (const t of this.texts) {
      t.t += dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.15, dt);
    }
    this.texts = this.texts.filter((t) => t.t < t.life);
    for (const l of this.lights) l.t += dt;
    this.lights = this.lights.filter((l) => l.t < l.life);
    this.shakeA *= Math.pow(0.0025, dt);
    if (this.shakeA < 0.2) this.shakeA = 0;
    this.zoom *= Math.pow(0.004, dt);
    this.flashA *= Math.pow(0.02, dt);
    if (this.specialT > 0) this.specialT = Math.max(0, this.specialT - dt * 1.6);
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.life) this.banner = null;
    }
    for (const [slot, c] of Object.entries(this.combo)) {
      c.t += dt;
      c.pop = Math.max(0, c.pop - dt * 5);
      if (c.t > 1.9) delete this.combo[slot];
    }
    if (this.goT > 0) this.goT -= dt;
    if (this.bossIntro > 0) this.bossIntro -= dt;
    if (this.bossBar) this.bossBar.shown += (this.bossBar.life - this.bossBar.shown) * Math.min(1, dt * 3);
    for (const [id, tl] of this.tells) {
      tl.t += dt;
      if (tl.t > 0.5) this.tells.delete(id);
    }
    for (const n of this.notes) n.t += dt;
    this.notes = this.notes.filter((n) => n.t < n.life);
    if (this.meterNudge > 0) this.meterNudge -= dt;
  }

  spawnConfetti(camX, viewW) {
    if (!this.burstConfetti) return;
    this.burstConfetti = false;
    const colours = ['#ffd54a', '#ff4fa3', '#5fd3ff', '#8dff6b', '#ffffff'];
    for (let i = 0; i < 60; i++) {
      this.parts.push({
        kind: 'confetti', x: camX + Math.random() * viewW, y: -10 - Math.random() * 80, vx: (Math.random() - 0.5) * 120,
        vy: 40 + Math.random() * 80, a: Math.random() * 6, va: (Math.random() - 0.5) * 12, life: 3.5, t: 0,
        color: colours[i % colours.length],
      });
    }
  }
}

/** '#rrggbb' to the 'rgba(r,g,b,' prefix the light and ring code finishes with an alpha. */
export function hexA(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},`;
}

export { SLOT_COLOURS };
