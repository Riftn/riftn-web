/**
 * Keyboard, gamepad and touch, folded into one button mask.
 *
 * `held` is what is down now; `pressed` collects every press since the last
 * simulation step, so a tap shorter than a frame is never lost (the same mask
 * goes over the network to the host for a partner's fighter).
 */
import { BTN } from './world.js';

const KEYS = {
  ArrowLeft: BTN.L, KeyA: BTN.L,
  ArrowRight: BTN.R, KeyD: BTN.R,
  ArrowUp: BTN.U, KeyW: BTN.U,
  ArrowDown: BTN.D, KeyS: BTN.D,
  KeyJ: BTN.P, KeyX: BTN.P,
  KeyK: BTN.K, KeyC: BTN.K,
  KeyL: BTN.H, KeyV: BTN.H,
  Space: BTN.J, KeyZ: BTN.J,
  KeyI: BTN.S, KeyB: BTN.S, ShiftLeft: BTN.S, ShiftRight: BTN.S,
};

/** Touch buttons, placed for a thumb on the right of a landscape phone. CSS pixels. */
export function touchLayout(w, h) {
  const u = Math.min(h / 5.2, w / 9.5, 78);
  const r = u * 0.46;
  const right = w - u * 0.95 - 8;
  const bottom = h - u * 0.95 - 8;
  return {
    stickZone: { x: 0, y: h * 0.28, w: w * 0.45, h: h * 0.72 },
    stickR: u * 0.85,
    buttons: [
      { id: 'punch', bit: BTN.P, frame: 0, x: right - u * 1.15, y: bottom, r },
      { id: 'kick', bit: BTN.K, frame: 2, x: right, y: bottom - u * 0.55, r },
      { id: 'jump', bit: BTN.J, frame: 1, x: right - u * 2.2, y: bottom + u * 0.12, r: r * 0.9 },
      { id: 'power', bit: BTN.H, frame: 3, x: right - u * 0.9, y: bottom - u * 1.15, r: r * 0.9 },
      { id: 'special', bit: BTN.S, frame: 4, x: right, y: bottom - u * 1.75, r: r * 0.86 },
      { id: 'pause', bit: 0, frame: 6, x: w - u * 0.5 - 6, y: u * 0.5 + 6, r: r * 0.62 },
    ],
  };
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = 0;
    this.pressed = 0;
    this.keys = 0;
    this.pad = 0;
    this.touch = 0;
    this.menu = []; // queued menu actions: left/right/up/down/ok/back/pause
    this.touches = new Map();
    this.stick = null; // { id, ox, oy, x, y }
    this.touchMode = matchMedia('(hover: none) and (pointer: coarse)').matches;
    this.taps = [];
    this.onFirst = null;
    this.padPrev = 0;
    this.layout = null;

    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => {
      this.keys = 0;
      this.touch = 0;
    });
    const opts = { passive: false };
    canvas.addEventListener('touchstart', (e) => this.touches_(e, 'start'), opts);
    canvas.addEventListener('touchmove', (e) => this.touches_(e, 'move'), opts);
    canvas.addEventListener('touchend', (e) => this.touches_(e, 'end'), opts);
    canvas.addEventListener('touchcancel', (e) => this.touches_(e, 'end'), opts);
    canvas.addEventListener('mousedown', (e) => {
      this.first();
      const r = canvas.getBoundingClientRect();
      this.taps.push({ x: e.clientX - r.left, y: e.clientY - r.top });
    });
  }

  first() {
    if (this.onFirst) {
      const f = this.onFirst;
      this.onFirst = null;
      f();
    }
  }

  key(e, down) {
    if (e.repeat && down) {
      const menuKey = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.code];
      if (menuKey) this.menu.push(menuKey);
      e.preventDefault();
      return;
    }
    this.first();
    this.touchMode = false;
    const bit = KEYS[e.code];
    if (bit) {
      e.preventDefault();
      if (down) {
        this.keys |= bit;
        this.pressed |= bit;
      } else this.keys &= ~bit;
    }
    if (!down) return;
    const m = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      Enter: 'ok', KeyJ: 'ok', KeyX: 'ok', Space: 'ok', KeyZ: 'ok', Escape: 'pause', KeyP: 'pause', Backspace: 'back',
    }[e.code];
    if (m) this.menu.push(m);
  }

  touches_(e, phase) {
    e.preventDefault();
    this.first();
    this.touchMode = true;
    const rect = this.canvas.getBoundingClientRect();
    const L = this.layout;
    for (const t of e.changedTouches) {
      const x = t.clientX - rect.left;
      const y = t.clientY - rect.top;
      if (phase === 'start') {
        this.taps.push({ x, y });
        const btn = L?.buttons.find((b) => Math.hypot(b.x - x, b.y - y) < b.r * 1.35);
        if (btn) {
          if (btn.id === 'pause') this.menu.push('pause');
          this.touches.set(t.identifier, { btn });
          this.pressed |= btn.bit;
        } else if (L && x < rect.width * 0.5) {
          this.stick = { id: t.identifier, ox: x, oy: y, x, y };
          this.touches.set(t.identifier, { stick: true });
        } else this.touches.set(t.identifier, {});
      } else if (phase === 'move') {
        const rec = this.touches.get(t.identifier);
        if (rec?.stick && this.stick) {
          this.stick.x = x;
          this.stick.y = y;
          // A thumb that drifts far drags the stick's centre with it.
          const R = L.stickR;
          const dx = x - this.stick.ox;
          const dy = y - this.stick.oy;
          const d = Math.hypot(dx, dy);
          if (d > R * 1.4) {
            this.stick.ox = x - (dx / d) * R * 1.4;
            this.stick.oy = y - (dy / d) * R * 1.4;
          }
        } else if (rec && !rec.stick) {
          // Slide between buttons without lifting, like a real pad.
          const btn = L?.buttons.find((b) => b.bit && Math.hypot(b.x - x, b.y - y) < b.r * 1.2);
          if (btn && btn !== rec.btn) {
            rec.btn = btn;
            this.pressed |= btn.bit;
          }
        }
      } else {
        const rec = this.touches.get(t.identifier);
        if (rec?.stick) this.stick = null;
        this.touches.delete(t.identifier);
      }
    }
    let m = 0;
    for (const rec of this.touches.values()) if (rec.btn) m |= rec.btn.bit;
    if (this.stick) {
      const dx = this.stick.x - this.stick.ox;
      const dy = this.stick.y - this.stick.oy;
      const dead = L.stickR * 0.28;
      if (dx < -dead) m |= BTN.L;
      if (dx > dead) m |= BTN.R;
      if (dy < -dead * 1.1) m |= BTN.U;
      if (dy > dead * 1.1) m |= BTN.D;
    }
    // Pushing the stick also counts as a press, so a double flick runs.
    this.pressed |= m & ~this.touch & (BTN.L | BTN.R);
    this.touch = m;
  }

  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let m = 0;
    for (const p of pads) {
      if (!p) continue;
      const b = (i) => p.buttons[i]?.pressed;
      const ax = p.axes[0] || 0;
      const ay = p.axes[1] || 0;
      if (b(14) || ax < -0.4) m |= BTN.L;
      if (b(15) || ax > 0.4) m |= BTN.R;
      if (b(12) || ay < -0.4) m |= BTN.U;
      if (b(13) || ay > 0.4) m |= BTN.D;
      if (b(2)) m |= BTN.P;
      if (b(3)) m |= BTN.K;
      if (b(1)) m |= BTN.H;
      if (b(0)) m |= BTN.J;
      if (b(5) || b(7) || b(4) || b(6)) m |= BTN.S;
      if (b(9) && !(this.padPrev & 1024)) this.menu.push('pause');
      if (b(9)) m |= 1024;
    }
    const fresh = m & ~this.padPrev;
    if (fresh) {
      this.first();
      this.touchMode = false;
      if (fresh & BTN.L) this.menu.push('left');
      if (fresh & BTN.R) this.menu.push('right');
      if (fresh & BTN.U) this.menu.push('up');
      if (fresh & BTN.D) this.menu.push('down');
      if (fresh & (BTN.P | BTN.J)) this.menu.push('ok');
      if (fresh & BTN.H) this.menu.push('back');
    }
    this.pressed |= fresh & 1023;
    this.padPrev = m;
    this.pad = m & 1023;
  }

  /** The mask for one simulation step: held buttons plus every press since the last one. */
  take() {
    this.pollPad();
    this.held = this.keys | this.pad | this.touch;
    const out = { m: this.held, e: this.pressed };
    this.pressed = 0;
    return out;
  }

  takeMenu() {
    const m = this.menu;
    this.menu = [];
    return m;
  }

  takeTaps() {
    const t = this.taps;
    this.taps = [];
    return t;
  }
}
