import * as THREE from 'three';
import { installStyles, removeStyles } from './style.js';
import { el, clamp, clamp01, setStyle } from './util.js';
import { Crosshair } from './crosshair.js';
import { Hitmarkers } from './hitmarkers.js';
import { DamageArcs } from './damage.js';
import { Sight } from './sight.js';
import { WorldMarkers } from './markers.js';
import { Radar } from './radar.js';
import { Hud } from './hud.js';
import { Screens } from './screens.js';

const MAX_BLIPS = 32;
const SCOPE = '<svg viewBox="-100 -100 200 200"><circle r="96" fill="none" stroke="#070905" stroke-width="8"/><g stroke="#12150e" stroke-width=".7"><path d="M-92 0H-7M7 0H92M0 92V7"/><path d="M-3 14h6M-4 26h8M-3 38h6M14-3v6M26-4v8M38-3v6M-14-3v6M-26-4v8M-38-3v6"/></g><circle r="1.300" fill="#d2402a"/></svg>';

/**
 * UI: the HUD and the full screens, as plain DOM over the canvas. Reads the
 * other systems once a frame after the camera has settled and writes only what
 * changed.
 *
 * Used by the online code as well: hitmarker, killfeed.push, banner.show,
 * intro.show, setMatch, menu.open, pause.
 */
export class UiSystem {
  static id = 'ui';
  static deps = ['render'];

  async init(ctx) {
    this.ctx = ctx;
    this.rng = ctx.rng.fork();
    installStyles();
    // The page around the game puts its own exit in the top right corner.
    if (window.parent !== window) document.documentElement.dataset.embed = '';
    this.root = el('div', 'ow-hud', document.getElementById('ui') ?? document.body);

    this.hurtLayer = el('div', 'ow-layer', this.root);
    this.scope = el('div', 'scope', this.root);
    this.scope.innerHTML = SCOPE;
    this.play = el('div', 'ow-layer', this.root);
    this.markers = new WorldMarkers(el('div', 'ow-layer', this.play), this.rng.fork());
    const aim = el('div', 'ow-layer', this.play);
    this.arcs = new DamageArcs(aim);
    this.sight = new Sight(aim);
    this.crosshair = new Crosshair(aim);
    this.hit = new Hitmarkers(aim);
    const chrome = el('div', 'ow-layer', this.play);
    this.radar = new Radar(chrome);
    this.hud = new Hud(chrome, this.hurtLayer);
    this.menu = new Screens(this, this.root);

    this.banner = { show: (t, s, life) => this.hud.banner(t, s, life) };
    this.intro = { show: (t, s) => this.hud.banner(t, s, 3) };
    this.killfeed = { push: (e) => this.hud.kill(e) };

    this.state = {
      time: 0, health: 100, maxHealth: 100, ammo: 0, reserve: 0, magSize: 0, reloading: false, reloadProgress: 0,
      weaponName: '', move: 0, sprint: false, crouch: false, ads: false, airborne: false, baseSpread: 5.5, match: null, hidden: false,
    };
    this._match = { label: '', value: '', unit: '' };
    this._objectives = [];
    this._blips = Array.from({ length: MAX_BLIPS }, () => ({ x: 0, z: 0, big: false, color: '' }));
    this._tmp = new THREE.Vector3();
    this._lastRaw = ctx.time.raw;
    this._lastKillAt = -10;
    this._hadLock = false;
    this._visible = true;

    this._off = [];
    const on = (t, fn) => this._off.push(ctx.events.on(t, fn));
    on('weapon:fire', (e) => e?.weapon !== 'ai_rifle' && this.crosshair.onFire(e?.recoil ?? 1));
    on('damage:dealt', (e) => {
      if (!e || !e.target?.unit) return;
      this.hitmarker(e.killed ? 'kill' : e.headshot ? 'head' : 'hit');
      if (e.point && e.amount > 0.5) this.markers.spawnDamage(e.point, e.amount, e.killed ? 'kill' : e.headshot ? 'hs' : 'hit');
      if (e.killed) this._lastKillAt = ctx.time.elapsed;
    });
    on('damage:taken', (e) => {
      const k = clamp01((e?.amount ?? 10) / 40);
      if (e?.from) {
        this._tmp.copy(e.from).sub(ctx.camera.position);
        this.arcs.spawn(this._tmp.x, this._tmp.z, 0.45 + k * 0.55);
      }
      this.hud.hurt(k);
      this.crosshair.onFlinch(0.5 + k);
      this.sfx('player_hurt', 0.6 + k * 0.4);
    });
    this.resize(ctx.canvas.clientWidth || innerWidth, ctx.canvas.clientHeight || innerHeight);
    if (!ctx.config.multiplayer) this.setHudVisible(false);
  }

  /** Sound is feedback: it may be missing, it must never break the screen. */
  sfx(id, gain = 1) {
    try {
      this.ctx.peek('audio')?.playUi?.(id, gain);
    } catch {
      /* no sound */
    }
  }

  /* -- called by the other systems -- */
  hitmarker(kind = 'hit') {
    this.hit.spawn(kind);
    this.crosshair.onHit();
    this.sfx(kind === 'kill' ? 'hit_kill' : kind === 'head' ? 'hit_head' : 'hit_flesh', kind === 'kill' ? 1 : 0.7);
  }
  setObjectives(list) {
    this._objectives = list ?? [];
  }
  setHudVisible(on) {
    this._visible = on;
  }
  setMatch(m) {
    const t = Math.max(0, m.timeLeft | 0);
    const s = this._match;
    s.label = m.mode === 'WARM-UP' ? 'Warm-up' : 'Free for all';
    s.value = m.mode === 'WARM-UP' ? 'Waiting' : `${(t / 60) | 0}:${String(t % 60).padStart(2, '0')}`;
    s.unit = m.mode === 'WARM-UP' ? 'for another player' : `You ${m.scoreUs}, best rival ${m.scoreThem}`;
    this.state.match = s;
  }
  popScore(label, points) {
    this.hud.pop(label, points);
  }
  onKill() {}
  chain(word, n) {
    this.hud.chain(word, n);
  }
  toast(text, key) {
    this.hud.toast(text, matchMedia('(hover:none)').matches ? null : key);
  }
  flash(color, k) {
    this.hud.flash(color, k);
  }
  onDash() {
    this.hud.dash();
  }
  countdown(v) {
    this.hud.count(v);
  }

  showTitle() {
    this.hud.clear();
    this.setHudVisible(false);
    this.menu.showTitle();
  }
  startRun(mode) {
    this.hud.clear();
    this.markers.clear();
    this.menu._last = mode.id;
    this.setHudVisible(true);
    this.menu.hide();
    this.hud.banner(mode.name, mode.tag, 2.6);
  }
  showUpgrades(cards, wave) {
    this.menu.showUpgrades(cards, wave);
  }
  hideUpgrades() {
    this.menu.hide();
  }
  showResults(r) {
    this.setHudVisible(false);
    this.menu.showResults(r);
  }
  pause() {
    this.menu.pause();
  }
  resume() {
    this.menu.closePause();
  }

  /** For the picture harness. */
  debugState(name) {
    if (name === 'clean') {
      this.setHudVisible(false);
      this.hud.clear();
      this.menu.hide();
    } else if (name === 'title') this.showTitle();
    else if (name === 'pause') this.menu.pause();
    else {
      this.setHudVisible(true);
      this.debugHud = { live: true, grenades: 1, maxGrenades: 2, dashes: 1, maxDashes: 2, dashRefill: 0.4, charge: 0.7, adrenaline: false, score: 12450, combo: 4, comboLeft: 0.6, lives: 2, top: { label: 'Wave 5', value: 9, unit: 'left' }, boss: 0.62 };
      this.hud.chain('Four down', 4);
      this.hud.pop('Strider', 175);
      this.hud.pop('Through the lens', 225);
      this.hitmarker('kill');
    }
  }

  /* -- frame -- */
  lateUpdate(dt, ctx) {
    const raw = clamp(ctx.time.raw - this._lastRaw, 0, 0.1);
    this._lastRaw = ctx.time.raw;
    const s = this.state;
    s.time = ctx.time.elapsed;
    const input = ctx.input;
    this.menu.pollPad();

    if (input.enabled && !input.frozen && !this.menu.name) {
      if (input.actionPressed('pause')) this.menu.pause();
      // Losing the mouse in a match means the same as pressing Escape.
      if (input.pointerLocked) this._hadLock = true;
      else if (this._hadLock) {
        this._hadLock = false;
        this.menu.pause();
      }
    } else if (this.menu.name) this._hadLock = false;

    const game = ctx.peek('game');
    const g = this.debugHud ?? game?.hud?.() ?? null;
    const on = this._visible && (g?.live ?? true) && !this.menu.name;
    setStyle(this.play, 'opacity', on ? '1' : '0');
    setStyle(this.hurtLayer, 'display', on ? '' : 'none');

    const w = ctx.peek('weapons');
    const ws = w?.getHudState?.();
    if (ws) {
      s.weaponName = ws.name;
      s.ammo = ws.ammo;
      s.reserve = ws.reserve;
      s.magSize = ws.magSize;
      s.reloading = ws.reloading;
      s.reloadProgress = ws.reloadProgress;
      s.ads = ws.ads;
      s.baseSpread = 4 + ws.spread * 40;
    }
    // The crossbow looks through a real scope: the gun leaves the screen.
    const scoped = on && w?.state?.def.id === 'rail' && (w.viewmodel?.adsT ?? 0) > 0.93 && !ws?.reloading;
    setStyle(this.scope, 'opacity', scoped ? '1' : '0');
    if (w?.viewmodel?.rig) w.viewmodel.rig.visible = !scoped;

    const ps = ctx.peek('player')?.getHudState?.();
    if (ps) {
      s.health = ps.health;
      s.maxHealth = ps.maxHealth;
      s.move = ps.move;
      s.sprint = ps.sprint;
      s.crouch = ps.crouch;
      s.airborne = ps.airborne;
      s.hidden = ps.dead;
    }
    if (!on) return;

    const n = this._collectBlips();
    const cam = ctx.camera;
    const e = cam.matrixWorld.elements;
    const rl = Math.hypot(e[0], e[2]) || 1;
    const fl = Math.hypot(e[8], e[10]) || 1;
    const fx = -e[8] / fl;
    const fz = -e[10] / fl;
    this.crosshair.update(dt, s);
    this.hit.update(dt);
    this.arcs.update(dt, e[0] / rl, e[2] / rl, fx, fz);
    const known = this.sight.update(dt, ctx.peek('ai')?.agents, cam.position, e[0] / rl, e[2] / rl, fx, fz, !ctx.config.multiplayer);
    this.hud.watch(dt, known, ctx.peek('ai')?.playerHidden ?? 0, ctx.config.multiplayer || (g?.live && game?.state !== 'play'));
    this.hud.update(raw, s, g);
    this.markers.updateObjectives(this._objectives, cam, this.vw, this.vh, this.k);
    this.markers.updateDamage(dt, cam, this.vw, this.vh, this.k);
    this.radar.draw(raw, ctx.peek('ai')?.grid, cam.position.x, cam.position.z, Math.atan2(-fx, -fz), this._blips, n, this._objectives);
  }

  _collectBlips() {
    const ai = this.ctx.peek('ai');
    const list = ai?.getHudActors?.();
    let n = 0;
    if (list) for (const a of list) {
      if (n >= MAX_BLIPS) break;
      if (!a?.position || a.alive === false || a.friendly) continue;
      const b = this._blips[n++];
      b.x = a.position.x;
      b.z = a.position.z;
      b.big = !!a.unit?.boss;
      b.color = a.puppet || a.hasTarget ? '#e2603f' : a.awareness > 0.15 ? '#e8b04a' : '#f1ead8';
    }
    return n;
  }

  resize(w, h) {
    this.vw = w;
    this.vh = h;
    this.k = clamp(Math.min(h / 900, w / 1260), 0.5, 2.6);
    this.root.style.setProperty('--k', this.k.toFixed(4));
    this.crosshair.setScale(this.k);
    this.radar.resize(this.k);
  }

  dispose() {
    for (const off of this._off) off();
    this.menu.dispose();
    this.root.remove();
    removeStyles();
  }
}
