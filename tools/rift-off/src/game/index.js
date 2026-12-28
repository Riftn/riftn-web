import { keep } from '../core/keep.js';
import * as THREE from 'three';
import { Props } from './props.js';
import { MODES, UPGRADES } from './modes.js';

/**
 * GAME: the director. It runs the menu and the solo modes, wakes the machines
 * that lie in the grass, keeps score, and owns everything the player can do
 * besides shooting: ticking bombs, the knife, adrenaline and supplies. Online
 * matches use the abilities only; the room owns health, kills and the clock.
 */

/** `lure`: how far away its ticking makes a machine come and look. */
const GRENADE = { speed: 17, fuse: 2.3, lure: 17, radius: 7, damage: 165, refill: 11 };
const MELEE = { reach: 3.1, damage: 140, cooldown: 0.62 };
const ADRENALINE = { time: 8, need: 1000 };
const COMBO_TIME = 4.5;
const RESPAWN = 2.4;
const MAX_UNITS = { phone: 6, low: 8, medium: 9, high: 11, ultra: 12 };
const CHAIN = [null, null, 'Two down', 'Three down', 'Four down', 'Scrapyard', 'Nothing left standing'];

/** Where the flare can be: always under open sky, so you see the smoke from anywhere. */
const ZONES = [[1, 20], [-16, -16], [38, 4], [0, -20], [-38, -4], [-16, 16]];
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
    on('bullet:tracer', (e) => e.arrow && this.props.shoot(e.from, e.to));
    on('agent:step', (e) => this._onStep(e));
    on('agent:spotted', (e) => this._onSpotted(e));
    on('agent:melee', (e) => this.sound('clang', e.position));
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
    this.adrenaline = 0;
    this.leech = 0;
    this.headScale = 1;
    this.fragile = false;
    this.taken = new Map();
    this.zonePos = null;
    this.zoneState = 'free';
    this.stealth = false;
    this._found = false;
    this.ghosts = 0;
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
    this.sky?.setMood?.('gold');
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
    w.setWeaponImmediate(mode.gun ?? 'rifle');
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
    // Open on the street with the great tree at the end of it.
    const [x, z, yaw] = mode.from ?? [3, 27, 0.1];
    this.player.teleport(this._v.set(x, this.world.groundHeight(x, z) + 1.7, z), yaw);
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
        ['Never saw you', this.ghosts],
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
    this.world.gust?.(1);
  }

  /** You feel the heavy ones before you see them. */
  _onStep(e) {
    const w = e.agent.def.build?.weight ?? 1;
    const d = this.ctx.camera.position.distanceTo(e.position);
    if (w > 1.4 && d < 26) this.player.addTrauma(0.11 * (w - 1) * (1 - d / 26) ** 2);
    if (w > 1 && d < 40) this.fx.dust?.(e.position.x, e.position.y, e.position.z, 0.35 + w * 0.3);
  }

  _onSpotted(e) {
    if (!this.stealth || this.state !== 'play' || this._found) return;
    this._found = true;
    this.sound('found');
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
      label = 'By hand';
    } else if (cause === 'blast') {
      points += 25;
      label = 'Blown apart';
    } else if (this.player.airborne) {
      points += 40;
      label = 'From the air';
    }
    if (e.unseen) {
      this.ghosts++;
      points += 100;
      label = 'It never saw you';
    }
    this.addScore(points * mult, label);
    this.ui.onKill(a.unit, e.headshot, cause);
    if (this.combo >= 2) {
      this.ui.chain(CHAIN[Math.min(this.combo, CHAIN.length - 1)], this.combo);
      if (this.combo <= 6) this.sound('chain', null);
    }
    if (this.adrenaline <= 0) this._addCharge((a.unit.score + (e.headshot ? 50 : 0)) * 0.55);
    if (this.leech) this.player.heal(this.leech);
    // Every kill gives a little ammo back, so nobody runs dry.
    const s = this.weapons.state;
    if (s && cause === 'gun') s.reserve = Math.min(s.def.reserve, s.reserve + Math.ceil(s.def.magSize * 0.4));
    this.mode?.onKill?.(this, cause);
    if (a.unit.boss) {
      this.ui.banner.show('The King is down', 'The city goes quiet for a moment', 3);
      this.sound('win');
      this.player.addTrauma(0.6);
    }
  }

  _addCharge(p) {
    const before = this.charge;
    this.charge = Math.min(1, this.charge + (p * this.chargeScale) / ADRENALINE.need);
    if (before < 1 && this.charge >= 1) {
      this.sound('ready');
      this.ui.toast('Adrenaline ready', 'F');
    }
  }

  /** One Arrow: any hit is the last one. */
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
    this.adrenaline = 0;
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
    this.sound('wake');
    this.ui.flash('#0b0d08', 1.4);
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
    this._v2.copy(pos).setY(pos.y + 1.1);
    this.fx.dust?.(pos.x, pos.y, pos.z, 0.8 + (a.def.build?.weight ?? 1) * 0.5);
    this.sound(a.unit.boss ? 'king' : 'arrive', this._v2);
    return a;
  }

  /** One that walks its own round and has no idea you are here. */
  spawnPatrol(name, away = 20) {
    const pts = this.world.spawnPoints;
    const p = this.player.feetPosition;
    const free = pts.filter((s) => s.position.distanceTo(p) > away && !this.ai.agents.some((a) => a.alive && a.position.distanceTo(s.position) < 6));
    const s = free[this.rng.int(0, Math.max(0, free.length - 1))] ?? pts[pts.length - 1];
    const round = pts.map((q) => q.position).sort((a, b) => a.distanceTo(s.position) - b.distanceTo(s.position));
    const route = [round[0], round[this.rng.int(1, 3)], round[this.rng.int(4, 7)], round[this.rng.int(1, 3)]].map((q) => q.clone());
    const to = this._v2.copy(route[1]).sub(route[0]);
    const a = this.ai.spawn(name, s.position.clone(), Math.atan2(to.x, to.z), { patrol: route });
    a.patrolIndex = 1;
    return a;
  }

  _director(dt) {
    let alive = 0;
    let seen = false;
    const p = this.ai.playerPosition(this._v);
    this._huntWait = (this._huntWait ?? 0) - dt;
    // Down in the grass they lose you, and in The Hunt nobody tells them anything.
    const hunt = this._huntWait <= 0 && !this.stealth && this.ai.playerHidden < 0.5;
    if (this._huntWait <= 0) this._huntWait = 1.6;
    const goal = this.mode.goal?.(this);
    for (const a of this.ai.agents) {
      if (!a.alive || a.puppet) continue;
      alive++;
      if (a.hasTarget) seen = true;
      // They always know roughly where you are. In Signal Fire they want the
      // flare more than they want you.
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
    if (!seen) this._found = false;
    // The last ones of a wave come to you, so it never ends in a search.
    this._lastFew = this.mode.id === 'survival' && this.queue <= 0 && alive <= 3 && !this.boss ? this._lastFew + dt : 0;
    if (this._lastFew > 6 && this.ai.playerHidden < 0.5) for (const a of this.ai.agents) a.hunting = true;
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
    this.ui.setObjectives([{ id: 'zone', position: new THREE.Vector3(x, this.zonePos.y + 2.2, z), label: 'FLARE', color: '#e8a33c' }]);
    this.sound('level');
    this.ui.toast('New flare');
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
    this._live.push({ body, mesh, t: GRENADE.fuse, tick: 0.35, pos: new THREE.Vector3() });
    this.weapons.viewmodel?.play('toss');
    this.sound('throw');
  }

  _dropGrenade(g) {
    if (g.body) this.phys.removeRigidBody(g.body);
    g.body = null;
    g.mesh.visible = false;
  }

  /** It ticks, they come to look, it goes off. */
  _updateGrenades(dt) {
    for (let i = this._live.length - 1; i >= 0; i--) {
      const g = this._live[i];
      g.t -= dt;
      g.tick -= dt;
      g.pos.copy(g.mesh.position);
      const lamp = g.mesh.userData.lamp;
      if (g.tick <= 0) {
        g.tick = Math.max(0.09, g.t * 0.19);
        g.lit = 0.06;
        this.sound('tock', g.pos);
        if (!this.online) for (const a of this.ai.agents) if (a.alive && !a.targetVisible) a.hear(g.pos, GRENADE.lure);
      }
      g.lit = (g.lit ?? 0) - dt;
      lamp.color.setRGB(g.lit > 0 ? 9 : 0.35, g.lit > 0 ? 0.7 : 0.02, 0.02);
      if (g.t > 0) continue;
      this._dropGrenade(g);
      this.ctx.events.emit('explosion', { position: g.pos.clone(), radius: GRENADE.radius, damage: GRENADE.damage, byPlayer: true, wide: true });
      this.fx.dust?.(g.pos.x, g.pos.y, g.pos.z, 2.4);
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
    this.sound('clang', point);
    this.player.addTrauma(0.25);
  }

  _startAdrenaline() {
    if (this.charge < 1) return;
    this.charge = 0;
    this.adrenaline = ADRENALINE.time;
    this.weapons.refill(0);
    for (const s of this.weapons.states.values()) {
      s.mag = s.def.magSize;
      s.chambered = true;
    }
    this.player.heal(60);
    this.player.movement.dashCharges = this.player.movement.maxDashes;
    this.ui.flash('#c8412e', 0.8);
    this.ui.banner.show('Adrenaline', 'Double damage. No reload.', 1.6);
    this.sound('adrenaline');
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
    if (can) {
      if (input.actionPressed('grenade')) this._throwGrenade();
      if (input.actionPressed('melee') && this.meleeWait <= 0) this._melee();
      if (!this.online && input.actionPressed('use')) this._startAdrenaline();
      this._takePickups();
    }
    this._updateGrenades(dt);

    if (this.adrenaline > 0) {
      this.adrenaline = Math.max(0, this.adrenaline - dt);
      const s = this.weapons.state;
      if (s && s.def.id !== undefined) {
        s.mag = Math.max(s.mag, s.def.magSize - 1);
        s.chambered = true;
      }
    }
    // Adrenaline doubles whatever the upgrades gave, without touching them.
    this.weapons.boost = this.adrenaline > 0 ? 2 : 1;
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
      this.ui.toast(k.kind === 'health' && !this.online ? '+60 health' : k.kind === 'health' ? '+1 bomb' : 'Ammo and bombs');
    }
  }

  // ------------------------------------------------------------------- frame --
  update(dt, ctx) {
    this.props.update(dt, ctx.time.elapsed, this._near ??= (p) => this.ai.agents.some((a) => a.position.distanceTo(p) < 2.6));
    this._pressGrass();
    const at = this.player.feetPosition;
    if (at.y < -4) this.player.teleport(this._v.set(at.x, this.world.groundHeight(at.x, at.z) + 2, at.z));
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
        // One a second, so nothing has to be built once you are playing.
        this._prep = (this._prep ?? 0.6) - dt;
        if (this._prep <= 0) this._prep = this.ai.prepare() ? 0.9 : Infinity;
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
    this.ui.toast('Found some rounds');
  }

  _zoneLook() {
    if (!this.zonePos || this.mode.id !== 'hold') return;
    const c = { mine: 0x8fb04a, theirs: 0xb8341f, fight: 0xe39a2c, free: 0xd9d2c0 }[this.zoneState];
    this.props.setZone(this.zonePos, ZONE_R, c, this.zoneState === 'free' ? 0.6 : 0.8);
  }

  /** You and the nearest machines leave a trail in the grass. */
  _pressGrass() {
    const p = this.player.feetPosition;
    this.world.press?.(0, p.x, p.z, this.player.airborne ? 0 : 0.75, 0.7);
    const near = (this._nearest ??= []);
    near.length = 0;
    for (const a of this.ai.agents) if (a.position.distanceToSquared(p) < 1600) near.push(a);
    near.sort((a, b) => a.position.distanceToSquared(p) - b.position.distanceToSquared(p));
    for (let i = 0; i < 5; i++) {
      const a = near[i];
      this.world.press?.(i + 1, a?.position.x ?? 0, a?.position.z ?? 0, a ? a.radius * (a.alive ? 1.7 : 3) : 0, a?.alive === false ? 0.85 : 0.6);
    }
  }

  /** A thin red line warns you before a Watcher fires. */
  _marksmen(dt) {
    this.props.beginBeams();
    for (const a of this.ai.agents) {
      if (!a.alive || !a.unit.tell || !a.wantFire || !a.targetVisible) continue;
      const wait = Math.max(a.burstCooldown, a.fireCooldown);
      if (wait > a.unit.tell || wait <= 0) continue;
      this._v.copy(a.animator.muzzleWorld);
      this._v2.copy(a.aimTarget);
      this.props.beam(this._v, this._v2, 0.6 + (1 - wait / a.unit.tell) * 3);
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
    h.charge = this.online ? -1 : this.adrenaline > 0 ? this.adrenaline / ADRENALINE.time : this.charge;
    h.adrenaline = this.adrenaline > 0;
    h.hidden = this.ai.playerHidden;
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


