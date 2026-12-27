import { keep } from '../core/keep.js';
import * as THREE from 'three';
import { Props } from './props.js';
import { MODES, UPGRADES } from './modes.js';


/**
 * GAME: the director. It runs the menu and the solo modes, brings units through
 * the rift, keeps score, and owns everything the player can do besides shooting:
 * rift grenades, the blade, overdrive, jump pads, the gate and pickups. Online
 * matches use the abilities only; the room owns health, kills and the clock.
 */

const GRENADE = { speed: 21, fuse: 1.5, pull: 0.55, radius: 7, damage: 165, refill: 11 };
const MELEE = { reach: 3.1, damage: 140, cooldown: 0.62 };
const OVERDRIVE = { time: 8, need: 1000 };
const COMBO_TIME = 4.5;
const RESPAWN = 2.4;
const MAX_UNITS = { phone: 6, low: 8, medium: 9, high: 11, ultra: 12 };
const CHAIN = [null, null, 'Double', 'Triple', 'Quad', 'Rampage', 'Unstoppable'];

/** Where the zone can be: four halls and the two sides of the square. */
const ZONES = [[15, 14], [-31, -31], [-15, -14], [31, 31], [31, -31], [-31, 31]];
const ZONE_R = 5;

export class GameSystem {
  static id = 'game';
  static deps = ['ai', 'player', 'weapons', 'ui', 'world', 'physics', 'fx'];

  async init(ctx) {
    this.ctx = ctx;
    this.rng = ctx.rng.fork();
    this.ai = ctx.get('ai');
    this.player = ctx.get('player');
    this.weapons = ctx.get('weapons');
    this.ui = ctx.get('ui');
    this.world = ctx.get('world');
    this.phys = ctx.get('physics');
    this.fx = ctx.get('fx');
    this.sky = ctx.peek('sky');
    this.online = !!ctx.config.multiplayer;
    this.maxUnits = MAX_UNITS[ctx.config.tier ?? ctx.config.quality] ?? 9;
    this.props = new Props(ctx);

    this.state = 'idle'; // idle | menu | ready | play | choice | over
    this.mode = null;
    this._live = [];
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._attract = 0;
    this._resetRun();

    const on = (t, fn) => (this._off ??= []).push(ctx.events.on(t, fn));
    on('damage:dealt', (e) => this._onHit(e));
    on('player:death', () => this._onDeath());
    on('damage:taken', () => this._onHurt());
    on('bullet:tracer', (e) => e.beam && this.props.trail(e.from, e.to, e.color ?? 0xffffff));
    on('agent:melee', (e) => this.sound('slash', e.position));
    on('ui:mode', (e) => this.start(e.id));
    on('ui:quit', () => this.toMenu());
    on('ui:again', () => this.start(this.mode?.id ?? 'survival'));
    on('ui:upgrade', (e) => this._takeUpgrade(e.index));
  }

  _resetRun() {
    this.score = 0;
    this.kills = 0;
    this.heads = 0;
    this.shotsAt = this.weapons?.stats?.fired ?? 0;
    this.hits = 0;
    this.deaths = 0;
    this.combo = 0;
    this.comboLeft = 0;
    this.bestCombo = 0;
    this.lives = 3;
    this.wave = 0;
    this.queue = 0;
    this.breather = 0;
    this.bossDue = false;
    this.alive = 0;
    this.clock = 0;
    this.runTime = 0;
    this._spawnWait = 1;
    this._dry = 0;
    this._lastFew = 0;
    this.deadLeft = 0;
    this.maxGrenades = 2;
    this.grenades = 2;
    this.grenadeRefill = 0;
    this.meleeWait = 0;
    this.charge = 0;
    this.chargeScale = 1;
    this.overdrive = 0;
    this.leech = 0;
    this.headScale = 1;
    this.fragile = false;
    this.taken = new Map();
    this.zonePos = null;
    this.zoneState = 'free';
    this._padWait = 0;
    this._gateWait = 0;
  }

  sound(id, pos) {
    this.ctx.peek('audio')?.event?.(id, pos);
  }

  // -------------------------------------------------------------------- flow --
  /** The front page: camera drifts round the square, no enemies, no gun. */
  toMenu() {
    this._clearWorld();
    this.state = 'menu';
    this.mode = null;
    this.ctx.time.scale = 1;
    this.player.setControlEnabled(false);
    this._showGun(false);
    this.sky?.setMood?.('dusk');
    this.ui.showTitle();
    this.ctx.peek('audio')?.music?.('menu');
  }

  start(id) {
    const mode = MODES[id] ?? MODES.survival;
    this._clearWorld();
    this._resetRun();
    this.mode = mode;
    this.lives = mode.lives;
    const w = this.weapons;
    w.damageScale = 1;
    w.rateScale = 1;
    w.setLoadout(null);
    w.setWeaponImmediate('rifle');
    w.refill(1);
    const m = this.player.movement;
    m.maxDashes = 2;
    m.dashCharges = 2;
    m.speedScale = 1;
    this.player.health.max = 100;
    this.sky?.setMood?.(mode.moods[this.rng.int(0, mode.moods.length - 1)]);
    mode.start(this);
    this.applyTuning();
    this._showGun(true);
    this.ctx.time.scale = 1;
    this.state = 'ready';
    this._readyLeft = 3;
    this._count = 4;
    this.player.respawn(0);
    // Open on the square and the gate, not on a back street.
    this.player.teleport(this._v.set(3, this.world.groundHeight(3, 27) + 1.7, 27), 0.1);
    this.player.shield = 3.5;
    this.player.setControlEnabled(true);
    w.viewmodel?.play('draw');
    this.ui.startRun(mode);
    this.ctx.input.requestPointerLock();
    this.ctx.peek('audio')?.music?.('fight');
  }

  /** The run is over: won, or out of lives. */
  finish(won) {
    if (this.state === 'over') return;
    this.state = 'over';
    this._overAt = 0;
    this._won = won;
    this.player.setControlEnabled(false);
    this.sound(won ? 'win' : 'lose');
    const r = this.mode.result(this, won);
    const fired = Math.max(1, this.weapons.stats.fired - this.shotsAt);
    const best = this._best(this.mode, r.best);
    this._result = {
      won,
      mode: this.mode,
      headline: r.headline,
      record: best.record,
      best: best.text,
      stats: [
        ['Score', this.score.toLocaleString('en-US')],
        ['Kills', this.kills],
        ['Headshots', this.heads],
        ['Accuracy', `${Math.min(100, Math.round((this.hits / fired) * 100))}%`],
        ['Best chain', `x${Math.max(1, this.bestCombo)}`],
        ['Deaths', this.deaths],
      ],
    };
    try {
      window.parent.postMessage({ source: 'war-game', type: 'result', mode: this.mode.id, score: this.score, kills: this.kills, won }, '*');
    } catch {
      /* no host */
    }
  }

  /** Remember the best run. */
  _best(mode, value) {
    const key = `best.${mode.id}`;
    const old = keep.get(key);
    const record = value !== null && Number.isFinite(value) && !(value === 0 && mode.best !== 'margin') && (old === undefined || value > old);
    if (record) keep.set(key, value);
    const b = record ? value : old;
    const text = b === undefined ? '' : { wave: `Wave ${b}`, score: `${Number(b).toLocaleString('en-US')}`, margin: `${b > 0 ? '+' : ''}${b}`, time: `${Math.floor(-b / 60)}:${(-b % 60).toFixed(1).padStart(4, '0')}`, kills: `${b} kills` }[mode.best];
    return { record, text };
  }

  _showGun(on) {
    const a = this.weapons.viewmodel?.anchor;
    if (a) a.visible = on;
  }

  _clearWorld() {
    this.ai.clearBots();
    this.weapons.sim?.clear();
    for (const g of this._live) this._dropGrenade(g);
    this._live.length = 0;
    this.props.setZone(null);
    this.ui.setObjectives([]);
  }

  setMoodForWave() {
    if (this.wave > 1 && this.wave % 3 === 1) {
      const m = this.mode.moods;
      this.sky?.setMood?.(m[Math.floor(this.wave / 3) % m.length]);
    }
  }

  applyTuning() {
    if (this.mode) Object.assign(this.ai.tuning, this.mode.tuning(this), { head: this.headScale });
  }

  surge() {
    this.world.surge?.(1);
  }

  // ------------------------------------------------------------------- score --
  addScore(points, label, minor) {
    const p = Math.round(points);
    this.score += p;
    this.ui.popScore(label, p, minor);
  }

  _onHit(e) {
    if (!e || e.source?.unit || !e.target?.unit) return; // only what the player does
    if (!e.counted) this.hits++;
    if (!e.killed || this.online || this.state !== 'play') return;
    const a = e.target;
    this.kills++;
    const cause = e.cause ?? 'gun';
    this.combo = this.comboLeft > 0 ? this.combo + 1 : 1;
    this.comboLeft = COMBO_TIME;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const mult = 1 + Math.min(4, (this.combo - 1) * 0.25);
    let points = a.unit.score;
    let label = a.unit.title;
    if (e.headshot) {
      this.heads++;
      points += 50;
      label = 'Headshot';
    } else if (cause === 'melee') {
      points += 75;
      label = 'Blade';
    } else if (cause === 'blast') {
      points += 25;
      label = 'Imploded';
    } else if (this.player.airborne) {
      points += 40;
      label = 'Airborne';
    }
    this.addScore(points * mult, label);
    this.ui.onKill(a.unit, e.headshot, cause);
    if (this.combo >= 2) {
      this.ui.chain(CHAIN[Math.min(this.combo, CHAIN.length - 1)], this.combo);
      if (this.combo <= 6) this.sound('chain', null);
    }
    if (this.overdrive <= 0) this._addCharge((a.unit.score + (e.headshot ? 50 : 0)) * 0.55);
    if (this.leech) this.player.heal(this.leech);
    // Every kill gives a little ammo back, so nobody runs dry.
    const s = this.weapons.state;
    if (s && cause === 'gun') s.reserve = Math.min(s.def.reserve, s.reserve + Math.ceil(s.def.magSize * 0.4));
    this.mode?.onKill?.(this, cause);
    if (a.unit.boss) {
      this.ui.banner.show('Warden down', 'The rift closes for a moment', 3);
      this.sound('win');
      this.player.addTrauma(0.6);
    }
  }

  _addCharge(p) {
    const before = this.charge;
    this.charge = Math.min(1, this.charge + (p * this.chargeScale) / OVERDRIVE.need);
    if (before < 1 && this.charge >= 1) {
      this.sound('ready');
      this.ui.toast('Overdrive ready', 'F');
    }
  }

  /** One Shot: any hit is the last one. */
  _onHurt() {
    if (this._ending || this.player.dead || this.online) return;
    if (!this.fragile) return;
    this._ending = true;
    this.player.applyDamage(999, null, { type: 'bullet' });
    this._ending = false;
  }

  _onDeath() {
    if (this.online || this.state !== 'play') return;
    this.deaths++;
    this.combo = 0;
    this.lives--;
    this.overdrive = 0;
    this.deadLeft = RESPAWN;
    this.sound('down');
    this.player.setControlEnabled(false);
    if (this.lives <= 0) this.finish(false);
    else this.ui.banner.show('Down', Number.isFinite(this.lives) ? `${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left` : 'Coming back', RESPAWN);
  }

  _respawn() {
    const at = this._spawnPoint(true);
    this.player.respawn(at);
    this.player.setControlEnabled(true);
    this.weapons.refill(1);
    if (this.mode?.id === 'gungame' && this.mode.steps[this.step] === 'melee') {
      const s = this.weapons.state;
      s.mag = 0;
      s.chambered = false;
      s.reserve = 0;
    }
    if (this.weapons.viewmodel) this.weapons.viewmodel.boltHold = 0;
    this.weapons.viewmodel?.play('draw');
    this.grenades = this.maxGrenades;
    this.player.shield = 1.8;
    this.sound('gate');
    this.ui.flash('#7ad7ff', 0.5);
  }

  // ------------------------------------------------------------------- units --
  /** A spawn point far from the player (near=false: for units, out of sight). */
  _spawnPoint(forPlayer) {
    const pts = this.world.spawnPoints;
    const p = this.player.feetPosition;
    const f = this.player.forward;
    let best = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const s = pts[i].position;
      let score = this.rng.float() * 14;
      if (forPlayer) {
        let near = 60;
        for (const a of this.ai.agents) if (a.alive) near = Math.min(near, a.position.distanceTo(s));
        score += near;
      } else {
        const dx = s.x - p.x;
        const dz = s.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 13) continue;
        score -= Math.abs(d - 26) * 0.5;
        if ((dx * f.x + dz * f.z) / d < 0.3) score += 6;
      }
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  spawnUnit(name) {
    const s = this.world.spawnPoints[this._spawnPoint(false)];
    const pos = this._v.copy(s.position);
    pos.x += this.rng.signed() * 2;
    pos.z += this.rng.signed() * 2;
    const grid = this.ai.grid;
    const c = grid?.nearest(pos.x, pos.z, s.position.y, 6, 1.4) ?? -1;
    if (c >= 0) pos.set(grid.worldX(c % grid.nx), grid.floor[c], grid.worldZ((c / grid.nx) | 0));
    if (name === 'warden') pos.set(0, this.ai.groundAt(0, 7, 6), 7);
    const p = this.player.feetPosition;
    const a = this.ai.spawn(name, pos.clone(), Math.atan2(p.x - pos.x, p.z - pos.z), { arrive: true });
    if (!this._squad || this._squad.members.length >= 4) this._squad = this.ai.createSquad();
    this._squad.add(a);
    a.hear(p, 400);
    a.lastKnown.copy(p).setY(p.y + 1.35);
    a.lastKnownAge = 0;
    if (a.unit.boss) this.boss = a;
    this._v2.copy(pos).setY(pos.y + 1.1 * a.scale);
    this.props.burst(this._v2, { color: a.unit.glow, from: 1.7 * a.scale, to: 0.1, life: 0.55, k: 1 });
    this.sound('arrive', this._v2);
    return a;
  }

  _director(dt) {
    let alive = 0;
    const p = this.ai.playerPosition(this._v);
    this._huntWait = (this._huntWait ?? 0) - dt;
    const hunt = this._huntWait <= 0;
    if (hunt) this._huntWait = 1.6;
    const goal = this.mode.goal?.(this);
    for (const a of this.ai.agents) {
      if (!a.alive || a.puppet) continue;
      alive++;
      // They always know roughly where you are. In Zone Control they want the
      // zone more than they want you.
      if (hunt && !a.targetVisible && !this.player.dead) {
        const to = goal && this.rng.float() < 0.75 ? this._v2.copy(goal).setY(goal.y + 1.35) : p;
        a.lastKnown.copy(to);
        a.lastKnown.x += this.rng.signed() * 3;
        a.lastKnown.z += this.rng.signed() * 3;
        a.lastKnownAge = 0.6;
        a.squad?.contact?.copy(a.lastKnown);
        a.hasTarget = true;
        a.alertness = 1;
      }
    }
    this.alive = alive;
    // The last ones of a wave come to you, so it never ends in a search.
    this._lastFew = this.mode.id === 'survival' && this.queue <= 0 && alive <= 3 && !this.boss ? this._lastFew + dt : 0;
    if (this._lastFew > 6) for (const a of this.ai.agents) a.hunting = true;
    if (this.boss && !this.boss.alive) this.boss = null;
    this._spawnWait -= dt;
    if (this._spawnWait <= 0 && alive < this.mode.cap(this)) {
      this._spawnWait = this.mode.gap(this);
      const name = this.mode.spawn(this);
      if (name) this.spawnUnit(name);
    }
  }

  // ------------------------------------------------------------- the zone --
  nextZone(time) {
    this.zoneLeft = time;
    this.zoneIndex = (this.zoneIndex + 1) % ZONES.length;
    const [x, z] = ZONES[this.zoneIndex];
    this.zonePos = (this.zonePos ?? new THREE.Vector3()).set(x, this.world.groundHeight(x, z), z);
    this.ui.setObjectives([{ id: 'zone', position: new THREE.Vector3(x, this.zonePos.y + 2.2, z), label: 'ZONE', color: '#2ee6c8' }]);
    this.sound('level');
    this.ui.toast('New zone');
  }

  inZone(p) {
    const z = this.zonePos;
    return !!z && Math.hypot(p.x - z.x, p.z - z.z) < ZONE_R && Math.abs(p.y - z.y) < 3;
  }

  // ---------------------------------------------------------------- upgrades --
  offerUpgrades() {
    const pool = UPGRADES.filter((u) => (this.taken.get(u.id) ?? 0) < (u.max ?? 99));
    const cards = [];
    while (cards.length < 3 && pool.length) cards.push(pool.splice(this.rng.int(0, pool.length - 1), 1)[0]);
    this._cards = cards;
    this.state = 'choice';
    this.ctx.time.scale = 0;
    this.player.setControlEnabled(false);
    this.ui.showUpgrades(cards, this.wave);
    this.sound('level');
  }

  _takeUpgrade(i) {
    if (this.state !== 'choice') return;
    const u = this._cards?.[i];
    if (!u) return;
    u.apply(this);
    this.applyTuning();
    this.taken.set(u.id, (this.taken.get(u.id) ?? 0) + 1);
    this.state = 'play';
    this.ctx.time.scale = 1;
    this.ui.hideUpgrades();
    this.player.setControlEnabled(true);
    this.ctx.input.requestPointerLock();
    this.sound('ready');
    this.ui.toast(u.name);
  }

  // --------------------------------------------------------------- abilities --
  _throwGrenade() {
    if (this.grenades <= 0) return;
    const mesh = this.props.grenades.find((m) => !m.visible);
    if (!mesh) return;
    this.grenades--;
    const cam = this.ctx.camera;
    const f = this._dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const from = this._v.copy(cam.position).addScaledVector(f, 0.45);
    from.y -= 0.08;
    const pv = this.player.velocity;
    const body = this.phys.addRigidBody({
      shape: 'sphere',
      radius: 0.09,
      mass: 0.6,
      position: from,
      velocity: { x: f.x * GRENADE.speed + pv.x * 0.6, y: f.y * GRENADE.speed + 3.2, z: f.z * GRENADE.speed + pv.z * 0.6 },
      restitution: 0.38,
      friction: 0.7,
      lifetime: 6,
      object3D: mesh,
      surfaceType: 'metal',
    });
    mesh.visible = true;
    mesh.position.copy(from);
    mesh.scale.setScalar(0.1);
    this._live.push({ body, mesh, t: GRENADE.fuse, stage: 0, pos: new THREE.Vector3() });
    this.weapons.viewmodel?.play('toss');
    this.sound('throw');
  }

  _dropGrenade(g) {
    if (g.body) this.phys.removeRigidBody(g.body);
    g.body = null;
    g.mesh.visible = false;
  }

  _updateGrenades(dt) {
    for (let i = this._live.length - 1; i >= 0; i--) {
      const g = this._live[i];
      g.t -= dt;
      if (g.stage === 0) {
        g.pos.copy(g.mesh.position);
        if (g.t > 0) continue;
        // The pull: everything near is dragged in before it goes off.
        g.stage = 1;
        g.t = GRENADE.pull;
        this._dropGrenade(g);
        this.props.burst(g.pos, { color: 0x35c8ff, from: GRENADE.radius * 0.62, to: 0.15, life: GRENADE.pull, k: 0.9 });
        this.sound('implode', g.pos);
        continue;
      }
      if (g.t > 0) {
        for (const a of this.ai.agents) {
          if (!a.alive || a.puppet || a.unit.boss) continue;
          const d = this._v.copy(g.pos).sub(a.position);
          d.y = 0;
          const l = d.length();
          if (l > GRENADE.radius || l < 0.6) continue;
          a.controller?.move((d.x / l) * dt * 9, 0, (d.z / l) * dt * 9);
          a.suppression = 1.2;
        }
        continue;
      }
      this.ctx.events.emit('explosion', { position: g.pos.clone(), radius: GRENADE.radius, damage: GRENADE.damage, byPlayer: true, rift: true });
      this.props.burst(g.pos, { color: 0x6b8cff, from: 0.4, to: GRENADE.radius * 0.8, life: 0.45, k: 1.6 });
      this._live.splice(i, 1);
    }
  }

  _melee() {
    this.meleeWait = MELEE.cooldown;
    this.weapons.viewmodel?.play('melee');
    this.sound('slash');
    const cam = this.ctx.camera;
    const f = this._dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    let best = null;
    let bestD = MELEE.reach;
    for (const a of this.ai.agents) {
      if (!a.alive) continue;
      const to = this._v.copy(a.position).setY(a.position.y + 1.1 * a.scale).sub(cam.position);
      const d = to.length() - a.radius;
      if (d > bestD || to.normalize().dot(f) < 0.55) continue;
      best = a;
      bestD = d;
    }
    if (!best) return;
    if (this.player.grounded && bestD > 1) {
      const v = this.player.movement.velocity;
      v.x += f.x * 7;
      v.z += f.z * 7;
    }
    const point = this._v2.copy(best.position).setY(best.position.y + 1.25 * best.scale);
    this.ctx.events.emit('damage:dealt', {
      target: best, amount: MELEE.damage, headshot: false, killed: false, part: 'torso', cause: 'melee', point: point.clone(), incident: f.clone(),
    });
    this.props.burst(point, { color: 0xffffff, from: 0.1, to: 0.7, life: 0.18, k: 1.2 });
    this.player.addTrauma(0.25);
  }

  _startOverdrive() {
    if (this.charge < 1) return;
    this.charge = 0;
    this.overdrive = OVERDRIVE.time;
    this.weapons.refill(0);
    for (const s of this.weapons.states.values()) {
      s.mag = s.def.magSize;
      s.chambered = true;
    }
    this.player.heal(60);
    this.player.movement.dashCharges = this.player.movement.maxDashes;
    this.ui.flash('#ff7adf', 0.6);
    this.ui.banner.show('Overdrive', 'Double damage. No reload.', 1.6);
    this.sound('overdrive');
    this._v.copy(this.ctx.camera.position);
    this.props.burst(this._v, { color: 0xff4fd0, from: 0.5, to: 9, life: 0.7, k: 0.8 });
  }

  _abilities(dt) {
    const input = this.ctx.input;
    const p = this.player;
    const m = p.movement;
    const can = p.controlEnabled && !p.dead && input.enabled && !input.frozen;

    if (this.grenades < this.maxGrenades) {
      this.grenadeRefill += dt / GRENADE.refill;
      if (this.grenadeRefill >= 1) {
        this.grenadeRefill = 0;
        this.grenades++;
      }
    }
    this.meleeWait -= dt;
    if (m.dashed) {
      m.dashed = false;
      this.sound('dash');
      this.ui.onDash();
      p.addKick?.(0, 0, 0);
    }
    if (m.doubleJumped) {
      m.doubleJumped = false;
      this.sound('jump2');
    }
    if (can) {
      if (input.actionPressed('grenade')) this._throwGrenade();
      if (input.actionPressed('melee') && this.meleeWait <= 0) this._melee();
      if (!this.online && input.actionPressed('use')) this._startOverdrive();
      this._padsAndGate(dt);
      this._takePickups();
    }
    this._updateGrenades(dt);

    if (this.overdrive > 0) {
      this.overdrive = Math.max(0, this.overdrive - dt);
      const s = this.weapons.state;
      if (s && s.def.id !== undefined) {
        s.mag = Math.max(s.mag, s.def.magSize - 1);
        s.chambered = true;
      }
    }
    // Overdrive doubles whatever the upgrades gave, without touching them.
    this.weapons.boost = this.overdrive > 0 ? 2 : 1;
  }

  _padsAndGate(dt) {
    const p = this.player.feetPosition;
    const m = this.player.movement;
    this._padWait -= dt;
    this._gateWait -= dt;
    if (this._padWait <= 0 && m.grounded) {
      for (const pad of this.world.jumpPads) {
        if (Math.hypot(p.x - pad.position.x, p.z - pad.position.z) > 1.25 || Math.abs(p.y - pad.position.y) > 0.8) continue;
        this._padWait = 0.6;
        m.launch(pad.velocity.x, pad.velocity.y, pad.velocity.z);
        this.sound('pad');
        this.player.addTrauma(0.15);
        break;
      }
    }
    const gate = this.world.portal;
    if (gate && this._gateWait <= 0) {
      const dx = p.x - gate.position.x;
      const dz = p.z - gate.position.z;
      if (Math.abs(dz) < 0.75 && Math.abs(dx) < gate.radius * 0.85 && p.y + 1.2 > gate.position.y && p.y < gate.position.y + gate.radius * 2) {
        this._gateWait = 1.5;
        // Come out where the fewest machines are.
        let best = gate.exits[0];
        let bestD = -1;
        for (const e of gate.exits) {
          let near = 40 + this.rng.float() * 10;
          for (const a of this.ai.agents) if (a.alive) near = Math.min(near, a.position.distanceTo(e.position));
          if (near > bestD) {
            bestD = near;
            best = e;
          }
        }
        this._v.copy(best.position).setY(best.position.y + 1.7);
        this.player.teleport(this._v, best.yaw);
        m.pitch = 0;
        this.surge();
        this.ui.flash('#c89bff', 0.7);
        this.sound('gate');
      }
    }
  }

  _takePickups() {
    const p = this.player.feetPosition;
    for (const k of this.props.pickups) {
      if (k.wait > 0 || Math.hypot(p.x - k.x, p.z - k.z) > 1.3 || Math.abs(p.y - k.y) > 1.6) continue;
      const hp = this.player.health;
      if (k.kind === 'health') {
        // Online the room owns health, so there it is a grenade instead.
        if (this.online) this.grenades = Math.min(this.maxGrenades, this.grenades + 1);
        else if (hp.value >= hp.max) continue;
        else hp.heal(60);
      } else {
        this.weapons.refill(0.6);
        this.grenades = this.maxGrenades;
      }
      k.wait = 22;
      this.sound('pickup');
      this.ui.toast(k.kind === 'health' && !this.online ? '+60 health' : k.kind === 'health' ? '+1 grenade' : 'Ammo and grenades');
      this.ui.flash(k.kind === 'health' ? '#3dff8a' : '#ffb02e', 0.25);
    }
  }

  // ------------------------------------------------------------------- frame --
  update(dt, ctx) {
    this.props.update(dt, ctx.time.elapsed);
    const rawWas = this._raw ?? ctx.time.raw;
    this._raw = ctx.time.raw;
    this._rawWas = rawWas;
    if (this.online) {
      this._abilities(dt);
      return;
    }
    switch (this.state) {
      case 'menu':
        this._orbit(dt);
        break;
      case 'ready': {
        this._readyLeft -= dt;
        const n = Math.ceil(this._readyLeft);
        if (n !== this._count && n > 0) {
          this._count = n;
          this.ui.countdown(n);
          this.sound('tick');
        }
        if (this._readyLeft <= 0) {
          this.ui.countdown('GO');
          this.sound('go');
          this.state = 'play';
        }
        this._abilities(dt);
        break;
      }
      case 'play':
        this.runTime += dt;
        if (this.comboLeft > 0) {
          this.comboLeft -= dt;
          if (this.comboLeft <= 0) this.combo = 0;
        }
        this._abilities(dt);
        if (this.deadLeft > 0) {
          this.deadLeft -= dt;
          if (this.deadLeft <= 0 && this.state === 'play') this._respawn();
        }
        this._spareMag(dt);
        this.mode.tick(this, dt);
        if (this.state === 'play') this._director(dt);
        this._zoneLook();
        this._marksmen(dt);
        break;
      case 'over':
        this._overAt += Math.min(0.1, ctx.time.raw - this._rawWas);
        ctx.time.scale = Math.max(0.12, 1 - this._overAt * 2.5);
        if (this._overAt > 0.5 && this._result) {
          ctx.time.scale = 1;
          this.ui.showResults(this._result);
          this._result = null;
          this.ai.clearBots();
          this._showGun(false);
          this.ctx.peek('audio')?.music?.('menu');
        }
        if (!this._result) this._orbit(ctx.time.raw - rawWas);
        break;
      default:
        break;
    }
  }

  /** Completely dry: one more magazine turns up after a moment. */
  _spareMag(dt) {
    const s = this.weapons.state;
    if (!s || s.mag > 0 || s.reserve > 0) {
      this._dry = 0;
      return;
    }
    this._dry += dt;
    if (this._dry < 1.5) return;
    this._dry = 0;
    s.reserve = s.def.magSize;
    this.sound('pickup');
    this.ui.toast('Spare magazine');
  }

  _zoneLook() {
    if (!this.zonePos || this.mode.id !== 'hold') return;
    const c = { mine: 0x2ee6c8, theirs: 0xff3b4e, fight: 0xffc02e, free: 0xffffff }[this.zoneState];
    this.props.setZone(this.zonePos, ZONE_R, c, this.zoneState === 'free' ? 0.45 : 0.8);
  }

  /** A thin beam warns you before a marksman fires. */
  _marksmen(dt) {
    this.props.beginBeams();
    for (const a of this.ai.agents) {
      if (!a.alive || !a.unit.tell || !a.wantFire || !a.targetVisible) continue;
      const wait = Math.max(a.burstCooldown, a.fireCooldown);
      if (wait > a.unit.tell || wait <= 0) continue;
      this._v.copy(a.animator.muzzleWorld);
      this._v2.copy(a.aimTarget);
      this.props.beam(this._v, this._v2, a.unit.glow, 0.6 + (1 - wait / a.unit.tell) * 2.4);
    }
    this.props.endBeams();
  }

  /** Slow camera ride round the square, used behind the menus. */
  _orbit(dt) {
    this._attract += dt * 0.055;
    const t = this._attract;
    const cam = this.ctx.camera;
    const r = 25 + Math.sin(t * 1.7) * 4;
    cam.position.set(Math.sin(t) * r, 5.5 + Math.sin(t * 2.3) * 2, Math.cos(t) * r);
    this._v.set(Math.sin(t + 2) * 3, 5.6, Math.cos(t + 2) * 3);
    cam.lookAt(this._v);
    if (cam.fov !== 62) {
      cam.fov = 62;
      cam.updateProjectionMatrix();
    }
  }

  /** What the screen shows about the run. */
  hud() {
    const m = this.player.movement;
    const h = (this._hud ??= {});
    h.live = this.online || this.state === 'play' || this.state === 'ready' || this.state === 'choice';
    h.grenades = this.grenades;
    h.maxGrenades = this.maxGrenades;
    h.grenadeRefill = this.grenadeRefill;
    h.dashes = m.dashCharges;
    h.maxDashes = m.maxDashes;
    h.dashRefill = m.dashRefill;
    h.charge = this.online ? -1 : this.overdrive > 0 ? this.overdrive / OVERDRIVE.time : this.charge;
    h.overdrive = this.overdrive > 0;
    h.score = this.score;
    h.combo = this.combo;
    h.comboLeft = this.comboLeft / COMBO_TIME;
    h.lives = this.lives;
    h.top = !this.online && this.mode ? this.mode.hud(this) : null;
    h.boss = this.boss ? Math.max(0, this.boss.health / this.boss.maxHealth) : -1;
    return h;
  }

  dispose() {
    for (const off of this._off ?? []) off();
    this.props.dispose();
  }
}


