import { keep } from '../core/keep.js';
import { el, setText } from './util.js';
import { icon } from './icons.js';
import { ORIGINALS } from './originals.js';
import { GAME_NAME } from '../core/brand.js';
import { MODES, MODE_ORDER } from '../game/modes.js';

const EMBEDDED = window.parent !== window;
const leaveGame = () => {
  try {
    window.parent.postMessage({ source: 'war-game', type: 'exit' }, '*');
  } catch {
    /* the host page is gone */
  }
};

const KEYS = [
  ['WASD', 'Move'], ['Shift', 'Sprint'], ['Space', 'Jump, climb'], ['E', 'Dodge'], ['C', 'Crouch, slide, hide'],
  ['Mouse', 'Aim and fire'], ['R', 'Reload'], ['1 to 5', 'Guns'], ['Q', 'Last gun'], ['G', 'Ticking bomb'], ['V', 'Strike by hand'], ['F', 'Adrenaline'],
];

const button = (parent, text, cls, fn) => {
  const b = el('button', cls, parent, text);
  b.type = 'button';
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    fn();
  });
  return b;
};

/** Settings survive a reload where the browser lets a framed page keep them. */
/**
 * Every full screen: title and mode picker, upgrades, results and pause.
 * One is up at a time. Mouse, touch, keyboard and controller all work the same
 * list of buttons, so nothing here needs a cursor.
 */
export class Screens {
  constructor(ui, parent) {
    this.ui = ui;
    this.ctx = ui.ctx;
    this.name = null;
    this.open = false; // the pause menu, read by the online code
    this.pages = {};
    this._title(parent);
    this._perks(parent);
    this._over(parent);
    this._pause(parent);
    this._saved = { ...keep.get('settings') };
    this._apply(this._saved);
    keep.onLoad(() => this._apply((this._saved = { ...keep.get('settings'), ...this._saved })));
    this._key = (e) => this._onKey(e);
    addEventListener('keydown', this._key, true);
  }

  _page(name, parent) {
    const p = el('div', 'scr', parent);
    // A tap on a menu must never reach the game underneath.
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'pointerdown', 'pointerup']) p.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    this.pages[name] = p;
    return p;
  }

  _show(name, list = [], start = 0) {
    for (const k in this.pages) this.pages[k].classList.toggle('on', k === name);
    this.name = name;
    this.list = list;
    this._shownAt = performance.now();
    this._select(start, true);
    document.documentElement.dataset.screen = name ?? 'play';
    if (name) document.exitPointerLock?.();
    try {
      window.parent.postMessage({ source: 'war-game', type: 'screen', screen: name ?? 'play' }, '*');
    } catch {
      /* no host */
    }
  }

  hide() {
    this._show(null);
  }

  _select(i, quiet) {
    const n = this.list?.length ?? 0;
    if (!n) return;
    this.index = (i + n) % n;
    this.list.forEach((b, j) => b.classList.toggle('sel', j === this.index));
    this.list[this.index]._sel?.();
    if (!quiet) this.ui.sfx('ui_move', 0.5);
  }

  _onKey(e) {
    if (!this.name || e.repeat || this.ctx.input.frozen) return;
    const k = e.code;
    if (this.name === 'pause' && k === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.closePause();
      return;
    }
    if (e.target?.tagName === 'INPUT') return;
    if (k === 'ArrowRight' || k === 'KeyD' || k === 'ArrowDown' || k === 'KeyS') this._select(this.index + 1);
    else if (k === 'ArrowLeft' || k === 'KeyA' || k === 'ArrowUp' || k === 'KeyW') this._select(this.index - 1);
    else if (k === 'Enter' || k === 'Space') {
      e.preventDefault();
      if (performance.now() - this._shownAt > 350) this.list?.[this.index]?.click();
    } else if (/^Digit[1-6]$/.test(k)) this.list?.[Number(k[5]) - 1]?.click();
    else return;
    e.stopPropagation();
  }

  /** Controller: stick or d-pad moves, A picks, Start or B leaves pause. */
  pollPad() {
    let p = null;
    try {
      for (const g of navigator.getGamepads?.() ?? []) if (g?.connected && g.buttons.length > 9) p = g;
    } catch {
      return;
    }
    if (!p) return;
    const b = (i) => !!p.buttons[i]?.pressed;
    const x = (b(15) || b(13) || p.axes[0] > 0.6 ? 1 : 0) - (b(14) || b(12) || p.axes[0] < -0.6 ? 1 : 0);
    const a = b(0);
    const back = b(1) || b(9);
    if (this.name && performance.now() - this._shownAt > 350) {
      if (x && x !== this._px) this._select(this.index + x);
      if (a && !this._pa) this.list?.[this.index]?.click();
      else if (back && !this._pb && this.name === 'pause') this.closePause();
    }
    this._px = x;
    this._pa = a;
    this._pb = back;
  }

  /* ---------------------------------------------------------------- title -- */
  _title(parent) {
    const p = this._page('title', parent);
    el('div', 'shade', p);
    const w = el('h1', 'word hv', p);
    w.insertAdjacentHTML('afterbegin', ORIGINALS);
    w.append(GAME_NAME);
    el('small', null, w, 'Overgrown');
    const c = el('div', 'corner', p);
    button(c, 'Settings', null, () => this.pause());
    if (EMBEDDED) button(c, 'Leave', null, leaveGame);
    this.pitch = el('p', 'pitch', p);
    const cards = el('div', 'cards', p);
    this.cards = MODE_ORDER.map((id, i) => {
      const m = MODES[id];
      const b = button(cards, undefined, 'card', () => this.ctx.events.emit('ui:mode', { id }));
      const inn = el('div', 'in', b);
      el('b', 'hv', inn, m.name);
      b._tag = el('span', null, inn, m.tag);
      b._sel = () => setText(this.pitch, m.text);
      b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && this.index !== i && this._select(i));
      return b;
    });
  }

  showTitle() {
    const game = this.ctx.peek('game');
    MODE_ORDER.forEach((id, i) => {
      const best = game?._best(MODES[id], null).text;
      setText(this.cards[i]._tag, best ? `Best: ${best}` : MODES[id].tag);
    });
    this._show('title', this.cards, Math.max(0, MODE_ORDER.indexOf(this._last ?? 'hunt')));
  }

  /* ------------------------------------------------------------- upgrades -- */
  _perks(parent) {
    const p = this._page('perks', parent);
    el('div', 'shade full', p);
    const m = el('div', 'mid', p);
    this.perksT = el('h2', null, m, 'Patch yourself up');
    this.perksS = el('p', null, m);
    const row = el('div', 'perks', m);
    this.perkCards = [0, 1, 2].map((i) => {
      const b = button(row, undefined, 'perk', () => performance.now() - this._shownAt > 300 && this.ctx.events.emit('ui:upgrade', { index: i }));
      const inn = el('div', 'in', b);
      b._i = el('div', null, inn);
      b._t = el('b', 'hv', inn);
      b._s = el('span', null, inn);
      el('kbd', null, inn, String(i + 1));
      return b;
    });
  }

  showUpgrades(cards, wave) {
    setText(this.perksS, `Wave ${wave} is down. Take one thing with you, it lasts for the whole run.`);
    this.perkCards.forEach((b, i) => {
      const c = cards[i];
      b.style.display = c ? '' : 'none';
      if (!c) return;
      b._i.innerHTML = icon(c.icon);
      setText(b._t, c.name);
      setText(b._s, c.text);
    });
    this._show('perks', this.perkCards.slice(0, cards.length));
  }

  /* -------------------------------------------------------------- results -- */
  _over(parent) {
    const p = this._page('over', parent);
    el('div', 'shade full', p);
    const m = el('div', 'mid', p);
    this.overT = el('h2', null, m);
    this.overB = el('h2', 'big', m);
    this.overS = el('p', null, m);
    this.overStats = el('div', 'stats', m);
    this.overRank = el('div', 'rank', m);
    const go = el('div', 'go', m);
    this.overList = [
      button(go, 'Play again', 'main', () => this.ctx.events.emit('ui:again', {})),
      button(go, 'Change mode', null, () => this.ctx.events.emit('ui:quit', {})),
    ];
    if (EMBEDDED) this.overList.push(button(go, 'Leave', null, leaveGame));
  }

  showResults(r) {
    this._last = r.mode.id;
    setText(this.overT, r.won ? `${r.mode.name} complete` : r.mode.name);
    setText(this.overB, r.headline);
    setText(this.overS, r.record ? 'New personal best' : r.best ? `Your best: ${r.best}` : '');
    this.overStats.replaceChildren();
    for (const [k, v] of r.stats) {
      const d = el('div', null, this.overStats);
      el('b', 'hv', d, String(v));
      el('span', null, d, k);
    }
    this.overRank.replaceChildren();
    window.arcadeBoard?.over('war-game', [], this.overRank);
    this._show('over', this.overList);
  }

  /* ---------------------------------------------------------------- pause -- */
  _pause(parent) {
    const p = this._page('pause', parent);
    el('div', 'shade full', p);
    const m = el('div', 'mid', p);
    this.pauseT = el('h2', null, m, 'Paused');
    const set = el('div', 'set', m);
    const cfg = this.ctx.config;

    const row = (name) => {
      const r = el('div', 'row', set);
      el('span', null, r, name);
      return r;
    };
    const slider = (name, key, min, max, step, show, apply) => {
      const r = row(name);
      const box = el('div', null, r);
      box.style.cssText = 'display:flex;align-items:center;gap:.6em';
      const i = el('input', null, box);
      Object.assign(i, { type: 'range', min, max, step });
      i.setAttribute('aria-label', name);
      const o = el('output', null, box);
      const put = (v) => {
        i.value = v;
        setText(o, show(v));
        apply(v);
      };
      i.addEventListener('input', () => {
        put(Number(i.value));
        this._save(key, Number(i.value));
      });
      return put;
    };
    const choice = (name, key, options, apply) => {
      const seg = el('div', 'seg', row(name));
      const put = (v) => {
        for (const b of seg.children) b.classList.toggle('on', b._v === v);
        apply(v);
      };
      for (const [label, v] of options) {
        const b = button(seg, label, null, () => {
          put(v);
          this._save(key, v);
        });
        b._v = v;
      }
      put.mark = (v) => {
        for (const b of seg.children) b.classList.toggle('on', b._v === v);
      };
      return put;
    };
    this.controls = {
      sens: slider('Look speed', 'sens', 0.2, 3, 0.05, (v) => v.toFixed(2), (v) => {
        cfg.sensitivity = 0.0022 * v;
        this.ctx.events.emit('ui:sensitivity', { value: cfg.sensitivity, multiplier: v });
      }),
      sound: slider('Sound', 'sound', 0, 1, 0.05, (v) => `${Math.round(v * 100)}`, (v) => this.ctx.events.emit('ui:setting', { key: 'sound', value: v })),
      fov: slider('Field of view', 'fov', 65, 115, 1, (v) => String(v), (v) => {
        cfg.fov = v;
        this.ctx.events.emit('ui:fov', { value: v });
      }),
      music: slider('Music', 'music', 0, 1, 0.05, (v) => `${Math.round(v * 100)}`, (v) => this.ctx.events.emit('ui:setting', { key: 'music', value: v })),
      invert: choice('Flip up and down', 'invert', [['Off', false], ['On', true]], (v) => {
        cfg.invertY = v;
        this.ctx.events.emit('ui:setting', { key: 'invertY', value: v });
      }),
      quality: choice('Graphics', null, [['Low', 'low'], ['Medium', 'medium'], ['High', 'high'], ['Ultra', 'ultra']], (v) => {
        cfg.setQuality(v);
        this.ctx.events.emit('ui:quality', { quality: v });
      }),
    };
    this.controls.quality.mark(cfg.quality);
    const keys = el('div', 'keys', m);
    for (const [k, t] of KEYS) {
      const s = el('span', null, keys);
      el('kbd', null, s, k);
      s.append(t);
    }
    const go = el('div', 'go', m);
    this.pauseList = [button(go, 'Back', 'main', () => this.closePause())];
    if (!this.ctx.config.multiplayer) {
      this.quitBtn = button(go, 'Change mode', null, () => {
        this.open = false;
        this.ctx.events.emit('ui:pause', { paused: false });
        this.ctx.events.emit('ui:quit', {});
      });
      this.pauseList.push(this.quitBtn);
    }
    if (EMBEDDED) this.pauseList.push(button(go, 'Leave', null, leaveGame));
  }

  _save(key, v) {
    if (!key) return;
    this._saved[key] = v;
    keep.set('settings', this._saved);
  }

  _apply(s) {
    const n = (v, d) => (Number.isFinite(v) ? v : d);
    this.controls.sens(n(s.sens, 1));
    this.controls.sound(n(s.sound, 0.8));
    this.controls.fov(n(s.fov, this.ctx.config.fov ?? 85));
    this.controls.music(n(s.music, 0.55));
    this.controls.invert(s.invert === true);
  }

  pause() {
    if (this.open || this.name === 'perks' || this.name === 'over') return;
    this._from = this.name;
    this.open = true;
    const t = this.ctx.time;
    const online = this.ctx.config.multiplayer;
    if (this._from !== 'title') {
      if (!online) {
        this._scale = t.scale;
        t.scale = 0;
      }
      this._had = this.ctx.peek('player')?.controlEnabled ?? true;
      this.ctx.peek('player')?.setControlEnabled?.(false);
    }
    setText(this.pauseT, this._from === 'title' ? 'Settings' : online ? 'Menu' : 'Paused');
    if (this.quitBtn) this.quitBtn.style.display = this._from === 'title' ? 'none' : '';
    this._show('pause', this.pauseList.filter((b) => b.style.display !== 'none'));
    this.ctx.events.emit('ui:pause', { paused: true });
  }

  closePause() {
    if (!this.open) return;
    this.open = false;
    this.ctx.events.emit('ui:pause', { paused: false });
    if (this._from === 'title') {
      this.showTitle();
      return;
    }
    if (!this.ctx.config.multiplayer) this.ctx.time.scale = this._scale ?? 1;
    this.ctx.peek('player')?.setControlEnabled?.(this._had);
    this.hide();
    this.ctx.input.requestPointerLock();
  }

  dispose() {
    removeEventListener('keydown', this._key, true);
    for (const k in this.pages) this.pages[k].remove();
  }
}
