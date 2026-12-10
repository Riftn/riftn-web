/**
 * The whole fight: players, the gang, the boss, the street's locks and waves.
 *
 * No DOM and no clock of its own. `step(dt, inputs)` moves it on and leaves
 * what happened in `events`, which the effects, the sound and the network all
 * read. In a co-op game only the host runs this; the partner draws snapshots.
 */
import { animLen, hasAnim } from './anim.js';
import {
  BOSS, CHAINS, FIGHTERS, GANG, MOVES, PLAYER, SCORE, STREET, ZONES, gangSize,
} from './tuning.js';

export const BTN = { L: 1, R: 2, U: 4, D: 8, P: 16, K: 32, H: 64, J: 128, S: 256 };

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Animation names per fighter and per gang colour. */
export const fa = (p, stem) => `${stem}_${FIGHTERS[p.c].suffix}`;
export function ea(e, stem) {
  if (e.boss) return `${stem}_03`;
  const k = `0${e.k}`;
  switch (stem) {
    case 'stopped': return `stopped_00_color_${k}`;
    case 'walking': return `walking_00_color_${k}`;
    case 'windup': return `start_attack_00_color_${k}`;
    case 'attack_00': return `attack_00_00_color_${k}`;
    case 'attack_01': return `attack_01_00_color_${k}`;
    case 'attack_02': return `attack_02_00_color_${k}`;
    case 'damage': return `damage_00_color_${k}`;
    case 'knocked_down': return `knocked_down_00_color_${k}`;
    case 'lifting_up': return `lifting_up_00_color_${k}`;
    case 'died': return `died_00_color_${k}`;
    case 'aerial_kick': return `aerial_kick_00_color_${k}`;
    default: return `stopped_00_color_${k}`;
  }
}

export class World {
  constructor({ seed = 1, players = 1 } = {}) {
    this.rand = rng(seed);
    this.time = 0;
    this.nextId = 1;
    this.camX = 0;
    this.zi = 0; // next zone to lock
    this.fight = null; // { zone, wavesLeft, toSpawn, spawnT }
    this.trickleT = 0;
    this.players = [];
    this.enemies = [];
    this.shots = [];
    this.pickups = [];
    this.events = [];
    this.stop = 0;
    this.slow = 0;
    this.phase = 'play'; // play | clear | over
    this.bossId = 0;
    this.expected = players;
    this.maxCam = STREET.width - STREET.view;
  }

  emit(t, data = {}) {
    this.events.push({ t, ...data });
  }

  id() {
    return this.nextId++;
  }

  // ------------------------------------------------------------ players

  addPlayer({ owner, c, name }) {
    const slot = this.players.length ? Math.max(...this.players.map((p) => p.slot)) + 1 : 0;
    const p = {
      id: this.id(), owner, slot, c: clamp(c | 0, 0, FIGHTERS.length - 1), name: name || `P${slot + 1}`,
      x: this.camX + 140 + slot * 90, y: 360 + slot * 40, z: slot ? 260 : 0, vx: 0, vz: 0, face: 1,
      st: slot ? 'fall' : 'idle', t: 0, anim: '', at: 0,
      life: PLAYER.life, meter: 30, move: null, hitIds: new Set(), hits: 0,
      chain: { n: 0, until: 0 }, buffer: null, inv: 0, score: 0,
      combo: 0, comboT: 0, flash: 0, airUsed: false, prev: 0, mask: 0,
      tapDir: 0, tapT: 0, running: false, grab: 0, grabT: 0, grabN: 0, pushT: 0, reviveT: 0, kos: 0,
    };
    this.players.push(p);
    this.setAnim(p, fa(p, p.st === 'fall' ? 'falling_down' : 'stopped'));
    this.emit('join', { name: p.name, slot: p.slot });
    return p;
  }

  removePlayer(owner) {
    const p = this.players.find((q) => q.owner === owner);
    if (!p) return;
    if (p.grab) this.release(p);
    this.players = this.players.filter((q) => q !== p);
    this.emit('leave', { name: p.name });
  }

  setAnim(ent, name, keep = false) {
    if (keep && ent.anim === name) return;
    ent.anim = name;
    ent.at = 0;
  }

  // ------------------------------------------------------------ step

  step(dt, inputs) {
    if (this.phase === 'over') {
      this.time += dt;
      return;
    }
    if (this.stop > 0) {
      this.stop -= dt;
      return;
    }
    if (this.slow > 0) {
      this.slow -= dt;
      dt *= 0.3;
    }
    this.time += dt;
    for (const p of this.players) this.updatePlayer(p, dt, inputs[p.owner]);
    this.updateGang(dt);
    for (const e of this.enemies) this.updateEnemy(e, dt);
    this.separate();
    this.updateShots(dt);
    this.updatePickups(dt);
    this.enemies = this.enemies.filter((e) => !e.gone);
    this.updateStreet(dt);
    this.checkOver();
  }

  // ------------------------------------------------------------ player

  /** `inp` is { m: buttons held, e: buttons pressed since the last step }. */
  updatePlayer(p, dt, inp) {
    const mask = inp?.m ?? 0;
    const pressed = (mask & ~p.prev) | (inp?.e ?? 0);
    p.prev = mask;
    p.mask = mask;
    p.t += dt;
    p.at += dt;
    if (p.flash > 0) p.flash -= dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.comboT > 0) {
      p.comboT -= dt;
      if (p.comboT <= 0) p.combo = 0;
    }
    const f = FIGHTERS[p.c];
    const dirX = (mask & BTN.R ? 1 : 0) - (mask & BTN.L ? 1 : 0);
    const dirY = (mask & BTN.D ? 1 : 0) - (mask & BTN.U ? 1 : 0);

    // Double tap a direction to run.
    if (pressed & (BTN.L | BTN.R)) {
      const d = pressed & BTN.R ? 1 : -1;
      if (p.tapDir === d && this.time - p.tapT < 0.26) p.running = true;
      p.tapDir = d;
      p.tapT = this.time;
    }
    if (!dirX) p.running = false;

    if (pressed & (BTN.P | BTN.K | BTN.H | BTN.J | BTN.S)) p.buffer = { b: pressed, t: this.time };
    if (p.buffer && this.time - p.buffer.t > 0.3) p.buffer = null;

    switch (p.st) {
      case 'idle':
      case 'walk': {
        if (this.tryAct(p, dirX)) break;
        const speedX = (p.running ? PLAYER.runX : PLAYER.walkX) * f.speed;
        p.x += dirX * speedX * dt;
        p.y += dirY * PLAYER.walkY * f.speed * dt;
        if (dirX) p.face = dirX;
        const moving = dirX || dirY;
        p.st = moving ? 'walk' : 'idle';
        this.setAnim(p, fa(p, moving ? 'walking' : 'stopped'), true);
        this.tryGrab(p, dirX, dt);
        this.tryRevive(p, dt);
        break;
      }
      case 'jump': {
        p.x += (p.vx + dirX * PLAYER.walkX * PLAYER.airControl * 0.5) * dt;
        p.y += dirY * PLAYER.walkY * 0.6 * dt;
        p.vz -= STREET.gravity * dt;
        p.z += p.vz * dt;
        if (!p.move && !p.airUsed && p.buffer) {
          const b = p.buffer.b;
          const m = b & BTN.H ? 'dive' : b & BTN.K ? 'airKick' : b & BTN.P ? 'airPunch' : null;
          if (m) {
            p.buffer = null;
            p.airUsed = true;
            this.startMove(p, m);
          }
        }
        if (p.move) this.runMove(p, dt);
        if (p.z <= 0) {
          p.z = 0;
          p.vz = 0;
          p.move = null;
          p.st = 'idle';
          this.setAnim(p, fa(p, 'stopped'));
          this.emit('land', { x: p.x, y: p.y });
        }
        break;
      }
      case 'attack': {
        this.runMove(p, dt);
        const len = animLen('fighter', p.anim);
        if (p.at >= len) {
          p.move = null;
          p.st = 'idle';
          this.setAnim(p, fa(p, 'stopped'));
          this.tryAct(p, dirX);
        }
        break;
      }
      case 'grab': {
        const e = this.enemies.find((q) => q.id === p.grab);
        if (!e || e.st !== 'held') {
          p.grab = 0;
          p.st = 'idle';
          break;
        }
        p.grabT += dt;
        e.x = p.x + p.face * 34;
        e.y = p.y + 1;
        if (p.move) {
          this.runMove(p, dt);
          if (p.at >= animLen('fighter', p.anim)) {
            p.move = null;
            this.setAnim(p, fa(p, 'holding_and_striking_01'));
            p.at = 999;
          }
        } else if (p.buffer) {
          const b = p.buffer.b;
          p.buffer = null;
          if (b & BTN.P && p.grabN < 2) {
            p.grabN++;
            this.startMove(p, 'grabHit');
            p.st = 'grab';
          } else if (b & (BTN.P | BTN.K | BTN.H | BTN.J)) {
            this.throwHeld(p, e, b & BTN.J || dirX === -p.face ? -p.face : p.face);
          }
        } else if (p.grabT > 1.8) {
          this.release(p);
        }
        break;
      }
      case 'throw': {
        if (p.at >= animLen('fighter', p.anim)) {
          p.st = 'idle';
          this.setAnim(p, fa(p, 'stopped'));
        }
        break;
      }
      case 'special': {
        this.runMove(p, dt);
        if (p.at >= Math.min(animLen('fighter', p.anim), 1.25)) {
          p.move = null;
          p.st = 'idle';
          p.inv = Math.max(p.inv, 0.3);
          this.setAnim(p, fa(p, 'stopped'));
        }
        break;
      }
      case 'hurt': {
        p.x += p.vx * dt;
        p.vx *= Math.pow(0.02, dt);
        if (p.t > 0.32) {
          p.st = 'idle';
          this.setAnim(p, fa(p, 'stopped'));
        }
        break;
      }
      case 'fall': {
        // Dropping in: a partner joining lands from above the street.
        p.vz -= STREET.gravity * 0.6 * dt;
        p.z += p.vz * dt;
        if (p.z <= 0) {
          p.z = 0;
          p.vz = 0;
          p.st = 'idle';
          p.inv = 1.2;
          this.setAnim(p, fa(p, 'stopped'));
          this.emit('land', { x: p.x, y: p.y, big: true });
          this.emit('shake', { a: 6 });
        }
        break;
      }
      case 'fly': {
        p.x += p.vx * dt;
        p.vz -= STREET.gravity * dt;
        p.z += p.vz * dt;
        if (p.z <= 0) {
          p.z = 0;
          if (p.vz < -260 && !p.bounced) {
            p.vz = 220;
            p.vx *= 0.5;
            p.bounced = true;
            this.emit('down', { x: p.x, y: p.y });
          } else {
            p.vz = 0;
            p.st = 'lying';
            p.t = 0;
            this.setAnim(p, fa(p, 'died'));
          }
        }
        break;
      }
      case 'lying': {
        if (p.life <= 0) {
          p.st = 'out';
          p.t = 0;
          p.reviveT = 0;
          this.emit('ko', { x: p.x, y: p.y, name: p.name });
        } else if (p.t > 0.65) {
          p.st = 'getup';
          p.t = 0;
          this.setAnim(p, fa(p, 'lifting_up'));
        }
        break;
      }
      case 'getup': {
        if (p.t > Math.min(animLen('fighter', p.anim), 0.6)) {
          p.st = 'idle';
          p.inv = 0.9;
          this.setAnim(p, fa(p, 'stopped'));
        }
        break;
      }
      case 'out': {
        // Down for good alone; a partner can bring you back.
        if (this.players.length > 1 && p.t > PLAYER.selfReviveSec && this.players.some((q) => q !== p && q.st !== 'out')) {
          this.revive(p);
        }
        break;
      }
    }

    // Keep everyone on the pavement and on camera.
    p.y = clamp(p.y, STREET.top, STREET.bottom);
    p.x = clamp(p.x, this.camX + 24, this.camX + STREET.view - 24);
  }

  /** Grounded presses: special, jump, attacks. Returns true if one started. */
  tryAct(p, dirX) {
    if (!p.buffer) return false;
    const b = p.buffer.b;
    const f = FIGHTERS[p.c];
    if (b & BTN.S) {
      p.buffer = null;
      if (p.meter >= PLAYER.specialCost) {
        p.meter -= PLAYER.specialCost;
        p.st = 'special';
        p.inv = 1.2;
        this.startMove(p, 'special');
        p.st = 'special';
        this.emit('special', { x: p.x, y: p.y, c: p.c, slot: p.slot });
        this.emit('shake', { a: 10 });
        return true;
      }
      this.emit('nometer', { slot: p.slot });
      return false;
    }
    if (b & BTN.J) {
      p.buffer = null;
      p.st = 'jump';
      p.vz = PLAYER.jumpV * f.jump;
      p.vx = dirX * (p.running ? PLAYER.runX : PLAYER.walkX) * f.speed * 0.9;
      p.airUsed = false;
      p.move = null;
      this.setAnim(p, fa(p, 'jumping'));
      this.emit('sfx', { s: 'jump', x: p.x });
      return true;
    }
    let name = null;
    if (p.running && b & (BTN.P | BTN.K)) name = 'dash';
    else if (b & BTN.H) name = dirX && dirX === -p.face ? 'spin' : 'power';
    else if (b & (BTN.P | BTN.K)) {
      const kind = b & BTN.K ? 'kick' : 'punch';
      const n = this.time < p.chain.until ? p.chain.n : 0;
      name = CHAINS[kind][Math.min(n, 2)];
      p.chain.n = n >= 2 ? 0 : n + 1;
      p.chain.until = 0;
    }
    if (!name) return false;
    p.buffer = null;
    p.running = false;
    if (dirX) p.face = dirX;
    p.st = 'attack';
    this.startMove(p, name);
    return true;
  }

  startMove(ent, name) {
    const m = MOVES[name];
    ent.move = name;
    ent.hitIds = new Set();
    ent.hits = 0;
    const stem = m.a;
    const animName = ent.boss != null ? ea(ent, stem) : fa(ent, stem);
    this.setAnim(ent, hasAnim('fighter', animName) ? animName : fa(ent, 'attack_00'));
    if (m.lunge) ent.vx = ent.face * m.lunge;
    this.emit('sfx', { s: 'whoosh', x: ent.x });
  }

  runMove(p, dt) {
    const m = MOVES[p.move];
    if (!m) return;
    if (m.lunge && p.st !== 'jump') {
      p.x += p.vx * dt;
      p.vx *= Math.pow(0.012, dt);
    }
    const len = Math.min(animLen('fighter', p.anim), p.move === 'special' ? 1.25 : 9);
    const k = len ? p.at / len : 1;
    if (k < m.on[0] || k > m.on[1]) return;
    const f = FIGHTERS[p.c];
    for (const e of this.enemies) {
      if (p.hitIds.has(e.id) || !this.hittable(e)) continue;
      if (p.move === 'grabHit' && e.id !== p.grab) continue;
      const dx = (e.x - p.x) * p.face;
      const back = m.both ? -m.reach * 0.8 : -14;
      if (dx < back || dx > m.reach * (e.boss ? 1.15 : 1)) continue;
      if (Math.abs(e.y - p.y) > (m.depth || 22) * (e.boss ? 1.5 : 1)) continue;
      if (Math.abs(e.z - p.z) > 70) continue;
      p.hitIds.add(e.id);
      p.hits++;
      const dmg = Math.round(m.dmg * f.power * (0.92 + this.rand() * 0.16));
      this.hitEnemy(p, e, m, dmg, Math.sign(e.x - p.x) || p.face);
    }
  }

  /** Bodies in the gang do not stand inside each other. */
  separate() {
    const list = this.enemies.filter((e) => ['hover', 'approach', 'idle', 'enter', 'windup'].includes(e.st));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) < 34 && Math.abs(dy) < 12) {
          const push = (34 - Math.abs(dx)) * 0.5;
          const s = dx === 0 ? (a.id < b.id ? 1 : -1) : Math.sign(dx);
          a.x -= s * push * 0.5;
          b.x += s * push * 0.5;
          a.y -= Math.sign(dy || 1) * 0.6;
          b.y += Math.sign(dy || 1) * 0.6;
        }
      }
    }
  }

  hittable(e) {
    return !e.gone && e.st !== 'dying' && e.st !== 'enter' && e.st !== 'lying' && e.st !== 'getup' && !(e.inv > 0);
  }

  hitEnemy(p, e, m, dmg, dir) {
    e.life -= dmg;
    e.flash = 0.12;
    p.combo++;
    p.comboT = 1.7;
    p.chain.until = this.time + PLAYER.chainWindow + 0.2;
    p.meter = Math.min(PLAYER.meterMax, p.meter + m.meter);
    p.score += SCORE.hit + SCORE.combo * Math.min(p.combo, 30);
    this.stop = Math.max(this.stop, m.stop * (e.life <= 0 ? 1.5 : 1));
    const x = e.x - dir * 10;
    this.emit('hit', {
      x, y: e.y, z: e.z + (e.boss ? 90 : 62), dmg, heavy: Boolean(m.heavy), slot: p.slot, combo: p.combo,
      kill: e.life <= 0, boss: Boolean(e.boss), id: e.id,
    });
    if (e.boss) {
      e.stagger += dmg;
      this.emit('bosshp', { life: Math.max(0, e.life), max: e.max });
      if (e.life <= 0) {
        this.knock(e, dir, 1.4);
        this.killBoss(e, p);
        return;
      }
      if (e.stagger > 260 && m.kb === 2) {
        e.stagger = 0;
        this.knock(e, dir, 0.7);
      } else if (e.st !== 'attack' && e.st !== 'charge' && e.st !== 'slam') {
        e.st = 'hurt';
        e.t = 0;
        this.setAnim(e, ea(e, 'damage'));
      }
      return;
    }
    if (e.st === 'held' && p.move === 'grabHit') {
      if (e.life <= 0) this.throwHeld(p, e, p.face);
      return;
    }
    if (e.life <= 0 || m.kb === 2 || e.st === 'fly') {
      this.knock(e, dir, e.life <= 0 ? 1.25 : 1);
      if (e.life <= 0) {
        p.score += e.score;
        p.kos++;
      }
    } else {
      e.st = 'hurt';
      e.t = 0;
      e.vx = dir * (m.kb === 1 ? 170 : 70);
      e.token = false;
      this.setAnim(e, ea(e, 'damage'));
      e.hurtFrame = (e.hurtFrame + 1) % 2;
    }
  }

  knock(e, dir, power) {
    const juggled = e.st === 'fly';
    e.st = 'fly';
    e.t = 0;
    e.token = false;
    e.bounced = false;
    e.juggles = (e.juggles || 0) + (juggled ? 1 : 0);
    e.vx = dir * 230 * power * (e.boss ? 0.6 : 1);
    e.vz = juggled ? 260 : 380 * Math.min(power, 1.3) * (e.boss ? 0.7 : 1);
    if (e.juggles > 3) e.inv = 0.8;
    this.setAnim(e, ea(e, 'knocked_down'));
  }

  tryGrab(p, dirX, dt) {
    if (!dirX) {
      p.pushT = 0;
      return;
    }
    const e = this.enemies.find((q) => !q.boss && !q.heavy && ['idle', 'hover', 'approach', 'hurt'].includes(q.st)
      && Math.abs(q.y - p.y) < 12 && (q.x - p.x) * dirX > 0 && Math.abs(q.x - p.x) < 44 && q.z === 0);
    if (!e) {
      p.pushT = 0;
      return;
    }
    p.pushT += dt;
    if (p.pushT < 0.16) return;
    p.pushT = 0;
    p.st = 'grab';
    p.grab = e.id;
    p.grabT = 0;
    p.grabN = 0;
    p.move = null;
    p.face = dirX;
    e.st = 'held';
    e.token = false;
    e.face = -dirX;
    this.setAnim(e, ea(e, 'damage'));
    this.setAnim(p, fa(p, 'holding_and_striking_01'));
    p.at = 999;
    this.emit('sfx', { s: 'grab', x: p.x });
  }

  release(p) {
    const e = this.enemies.find((q) => q.id === p.grab);
    p.grab = 0;
    p.st = 'idle';
    this.setAnim(p, fa(p, 'stopped'));
    if (e && e.st === 'held') {
      e.st = 'hover';
      e.t = 0;
      e.x -= e.face * 20;
    }
  }

  throwHeld(p, e, dir) {
    p.grab = 0;
    p.st = 'throw';
    p.face = dir;
    p.move = null;
    this.setAnim(p, fa(p, 'flinging'));
    e.x = p.x + dir * 20;
    e.thrown = true;
    e.thrower = p.id;
    this.knock(e, dir, 1.9);
    e.vz = 300;
    e.life -= 30;
    p.meter = Math.min(PLAYER.meterMax, p.meter + 8);
    this.stop = Math.max(this.stop, 0.08);
    this.emit('throw', { x: e.x, y: e.y, slot: p.slot });
  }

  tryRevive(p, dt) {
    const down = this.players.find((q) => q !== p && q.st === 'out' && Math.abs(q.x - p.x) < 60 && Math.abs(q.y - p.y) < 26);
    if (!down) return;
    down.reviveT += dt;
    if (down.reviveT >= PLAYER.reviveSec) this.revive(down);
  }

  revive(p) {
    p.life = PLAYER.reviveLife;
    p.st = 'getup';
    p.t = 0;
    p.inv = PLAYER.respawnInvuln;
    p.reviveT = 0;
    this.setAnim(p, fa(p, 'lifting_up'));
    this.emit('revive', { x: p.x, y: p.y, name: p.name });
  }

  hurtPlayer(p, dmg, dir, kb, x) {
    if (p.inv > 0 || ['fly', 'lying', 'getup', 'out', 'fall'].includes(p.st)) return false;
    if (p.grab) this.release(p);
    const f = FIGHTERS[p.c];
    const taken = Math.round(dmg / f.guard);
    p.life = Math.max(0, p.life - taken);
    p.flash = 0.14;
    p.combo = 0;
    p.move = null;
    p.meter = Math.min(PLAYER.meterMax, p.meter + taken / 9);
    this.stop = Math.max(this.stop, kb === 2 ? 0.1 : 0.06);
    this.emit('ouch', { x: x ?? p.x, y: p.y, z: p.z + 60, dmg: taken, slot: p.slot, heavy: kb === 2 });
    if (p.life <= 0 || kb === 2) {
      p.st = 'fly';
      p.t = 0;
      p.bounced = false;
      p.vx = dir * 240;
      p.vz = 360;
      this.setAnim(p, fa(p, 'knocked_down'));
    } else {
      p.st = 'hurt';
      p.t = 0;
      p.vx = dir * (kb === 1 ? 180 : 80);
      this.setAnim(p, fa(p, 'damage'));
    }
    return true;
  }

  // ------------------------------------------------------------ gang

  spawnEnemy(k, side) {
    const center = this.camX + STREET.view / 2;
    const s = side || (this.rand() < 0.5 ? -1 : 1);
    const g = GANG[k];
    const e = {
      id: this.id(), k, boss: null, x: center + s * (STREET.maxView / 2 + 50 + this.rand() * 80),
      y: STREET.top + 10 + this.rand() * (STREET.bottom - STREET.top - 20), z: 0, vx: 0, vz: 0, face: -s,
      st: 'enter', t: 0, anim: '', at: 0, life: g.life, max: g.life, heavy: Boolean(g.heavy),
      token: false, side: s, wait: this.rand() * 1.2, flash: 0, inv: 0, score: g.score,
      hurtFrame: 0, juggles: 0, gone: false, offY: (this.rand() - 0.5) * 60, cool: 0.6 + this.rand(),
    };
    this.setAnim(e, ea(e, 'walking'));
    this.enemies.push(e);
    return e;
  }

  spawnBoss() {
    const center = this.camX + STREET.view / 2;
    const life = this.players.length > 1 ? BOSS.coopLife : BOSS.life;
    const e = {
      id: this.id(), k: 0, boss: true, c: 3, x: center + STREET.maxView / 2 + 60, y: 380, z: 0, vx: 0, vz: 0, face: -1,
      st: 'enter', t: 0, anim: '', at: 0, life, max: life, heavy: true, token: false, side: 1, wait: 0,
      flash: 0, inv: 0, score: BOSS.score, hurtFrame: 0, juggles: 0, gone: false, offY: 0, cool: 1.5, stagger: 0,
      plan: 0, adds: 8,
    };
    this.setAnim(e, ea(e, 'walking'));
    this.enemies.push(e);
    this.bossId = e.id;
    this.emit('boss', { name: BOSS.name, life, max: life });
    return e;
  }

  target(e) {
    let best = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (['out', 'fall'].includes(p.st)) continue;
      const d = Math.abs(p.x - e.x) + Math.abs(p.y - e.y) * 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** Who may swing. A crowd that all attacks at once is noise, not difficulty. */
  updateGang(dt) {
    this.tokenT = (this.tokenT || 0) - dt;
    if (this.tokenT > 0) return;
    this.tokenT = 0.2;
    const zoneBonus = Math.min(2, Math.floor((this.zi || 0) / 2));
    for (const p of this.players) {
      const mine = this.enemies.filter((e) => !e.boss && e.tgt === p.id);
      const holding = mine.filter((e) => e.token).length;
      const cap = 2 + zoneBonus;
      if (holding >= cap) continue;
      const waiting = mine
        .filter((e) => !e.token && e.st === 'hover' && e.wait <= 0)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x));
      for (const e of waiting.slice(0, cap - holding)) {
        if (this.rand() < 0.55 * GANG[e.k].aggro) e.token = true;
      }
    }
  }

  updateEnemy(e, dt) {
    e.t += dt;
    e.at += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.inv > 0) e.inv -= dt;
    if (e.wait > 0) e.wait -= dt;
    if (e.boss) {
      this.updateBoss(e, dt);
      return;
    }
    const g = GANG[e.k];
    const p = this.target(e);
    if (p) e.tgt = p.id;
    switch (e.st) {
      case 'enter': {
        const center = this.camX + STREET.view / 2;
        const goal = center + e.side * (STREET.view / 2 - 70);
        e.face = Math.sign(goal - e.x) || e.face;
        e.x += Math.sign(goal - e.x) * g.speed * 1.4 * dt;
        this.setAnim(e, ea(e, 'walking'), true);
        if (Math.abs(goal - e.x) < 20 || e.t > 4) {
          e.st = 'hover';
          e.t = 0;
        }
        break;
      }
      case 'idle':
      case 'hover':
      case 'approach': {
        if (!p) {
          this.setAnim(e, ea(e, 'stopped'), true);
          break;
        }
        // Keep to your side of the target; swap if the other side is emptier.
        if (e.t > 2.5 && this.rand() < 0.02) {
          const left = this.enemies.filter((q) => q.tgt === p.id && q.side < 0).length;
          const right = this.enemies.filter((q) => q.tgt === p.id && q.side > 0).length;
          e.side = left > right + 1 ? 1 : right > left + 1 ? -1 : e.side;
          e.t = 0;
        }
        const attacking = e.token;
        const gap = attacking ? g.reach * 0.82 : 150 + ((e.id * 37) % 70);
        const gx = p.x + e.side * gap;
        const gy = p.y + (attacking ? 0 : e.offY);
        const dx = gx - e.x;
        const dy = gy - e.y;
        const speed = g.speed * (attacking ? 1.25 : 0.85);
        const far = Math.abs(dx) > 8 || Math.abs(dy) > 6;
        if (far) {
          const n = Math.hypot(dx, dy * 1.6) || 1;
          e.x += (dx / n) * speed * dt;
          e.y += ((dy * 1.6) / n) * speed * 0.7 * dt;
        }
        e.face = Math.sign(p.x - e.x) || e.face;
        e.st = attacking ? 'approach' : 'hover';
        this.setAnim(e, ea(e, far ? 'walking' : 'stopped'), true);
        if (attacking && Math.abs(p.x - e.x) < g.reach + 6 && Math.abs(p.y - e.y) < 12) {
          e.st = 'windup';
          e.t = 0;
          this.setAnim(e, ea(e, 'windup'));
          this.emit('tell', { id: e.id });
        } else if (g.jumpKick && attacking && Math.abs(p.x - e.x) > 140 && Math.abs(p.x - e.x) < 240 && Math.abs(p.y - e.y) < 20 && this.rand() < 0.02) {
          e.st = 'jumpkick';
          e.t = 0;
          e.vz = 430;
          e.vx = e.face * 330;
          e.hitDone = false;
          this.setAnim(e, ea(e, 'aerial_kick'));
          this.emit('sfx', { s: 'whoosh', x: e.x });
        } else if (attacking && e.t > 5) {
          e.token = false;
          e.wait = 1;
        }
        break;
      }
      case 'windup': {
        if (e.t >= g.windup) {
          e.st = 'attack';
          e.t = 0;
          e.hitDone = false;
          const pick = ['attack_00', 'attack_01', 'attack_02'][Math.floor(this.rand() * 3)];
          this.setAnim(e, ea(e, pick));
          this.emit('sfx', { s: 'whoosh', x: e.x });
        }
        break;
      }
      case 'attack': {
        const len = animLen('enemy', e.anim);
        const k = e.t / len;
        if (!e.hitDone && k > 0.35 && k < 0.75) {
          for (const q of this.players) {
            const dx = (q.x - e.x) * e.face;
            if (dx < -10 || dx > g.reach + 10 || Math.abs(q.y - e.y) > 18 || q.z > 60) continue;
            if (this.hurtPlayer(q, g.dmg, e.face, g.heavy ? 2 : this.rand() < 0.2 ? 2 : 0, e.x + e.face * 30)) e.hitDone = true;
          }
        }
        if (e.t >= len) {
          e.st = 'hover';
          e.t = 0;
          e.token = false;
          e.wait = e.cool;
          this.setAnim(e, ea(e, 'stopped'));
        }
        break;
      }
      case 'jumpkick': {
        e.x += e.vx * dt;
        e.vz -= STREET.gravity * dt;
        e.z += e.vz * dt;
        if (!e.hitDone) {
          for (const q of this.players) {
            if (Math.abs(q.x - e.x) < 46 && Math.abs(q.y - e.y) < 18 && Math.abs(q.z - e.z) < 70) {
              if (this.hurtPlayer(q, g.dmg + 8, e.face, 2, e.x)) e.hitDone = true;
            }
          }
        }
        if (e.z <= 0) {
          e.z = 0;
          e.st = 'hover';
          e.t = 0;
          e.token = false;
          e.wait = 1.2;
          this.setAnim(e, ea(e, 'stopped'));
          this.emit('land', { x: e.x, y: e.y });
        }
        break;
      }
      case 'hurt': {
        e.x += e.vx * dt;
        e.vx *= Math.pow(0.03, dt);
        if (e.t > 0.34) {
          e.st = 'hover';
          e.t = 0;
          e.wait = 0.4;
          this.setAnim(e, ea(e, 'stopped'));
        }
        break;
      }
      case 'held': {
        break;
      }
      case 'fly': {
        e.x += e.vx * dt;
        e.vz -= STREET.gravity * dt;
        e.z += e.vz * dt;
        if (e.thrown) this.thrownHits(e);
        if (e.z <= 0) {
          e.z = 0;
          if (!e.bounced && e.vz < -200) {
            e.bounced = true;
            e.vz = 200;
            e.vx *= 0.45;
            this.emit('down', { x: e.x, y: e.y });
            this.emit('shake', { a: 3 });
          } else {
            e.vz = 0;
            e.st = 'lying';
            e.t = 0;
            e.thrown = false;
            e.juggles = 0;
            this.setAnim(e, ea(e, 'died'));
          }
        }
        break;
      }
      case 'lying': {
        if (e.t > (e.life <= 0 ? 0.25 : 0.8)) {
          if (e.life <= 0) {
            e.st = 'dying';
            e.t = 0;
            this.emit('dead', { x: e.x, y: e.y, k: e.k });
            this.maybeDrop(e);
          } else {
            e.st = 'getup';
            e.t = 0;
            this.setAnim(e, ea(e, 'lifting_up'));
          }
        }
        break;
      }
      case 'getup': {
        if (e.t > Math.min(animLen('enemy', e.anim), 0.6)) {
          e.st = 'hover';
          e.t = 0;
          e.inv = 0.3;
          e.wait = 0.5;
          this.setAnim(e, ea(e, 'stopped'));
        }
        break;
      }
      case 'dying': {
        if (e.t > 0.9) e.gone = true;
        break;
      }
    }
    e.y = clamp(e.y, STREET.top, STREET.bottom);
  }

  /** A thrown body bowls over whoever it hits. */
  thrownHits(e) {
    for (const o of this.enemies) {
      if (o === e || !this.hittable(o) || o.st === 'fly' || o.st === 'held') continue;
      if (Math.abs(o.x - e.x) < 40 && Math.abs(o.y - e.y) < 22 && e.z < 80) {
        const p = this.players.find((q) => q.id === e.thrower);
        const dmg = 36;
        o.life -= dmg;
        o.flash = 0.12;
        if (p) {
          p.combo++;
          p.comboT = 1.7;
          p.score += SCORE.knock;
          if (o.life <= 0) {
            p.score += o.score;
            p.kos++;
          }
        }
        this.emit('hit', { x: o.x, y: o.y, z: o.z + 60, dmg, heavy: true, slot: p?.slot ?? 0, combo: p?.combo ?? 0, kill: o.life <= 0, id: o.id });
        if (o.boss) {
          this.emit('bosshp', { life: Math.max(0, o.life), max: o.max });
          if (o.life <= 0) this.killBoss(o, p);
        } else this.knock(o, Math.sign(e.vx) || 1, 1.1);
        this.stop = Math.max(this.stop, 0.07);
      }
    }
  }

  maybeDrop(e) {
    if (this.rand() < 0.14 || (this.players.some((p) => p.life < 180) && this.rand() < 0.25)) {
      this.pickups.push({ id: this.id(), x: e.x, y: e.y, t: 0 });
      this.emit('drop', { x: e.x, y: e.y });
    }
  }

  // ------------------------------------------------------------ boss

  updateBoss(e, dt) {
    const p = this.target(e);
    const sp = BOSS.speed * (e.life < e.max / 2 ? 1.25 : 1);
    if (p) e.tgt = p.id;
    switch (e.st) {
      case 'enter': {
        const goal = this.camX + STREET.view - 150;
        e.face = -1;
        e.x -= sp * 1.2 * dt;
        this.setAnim(e, ea(e, 'walking'), true);
        if (e.x <= goal) {
          e.st = 'roar';
          e.t = 0;
          this.setAnim(e, ea(e, 'Special'));
          this.emit('roar', { x: e.x, y: e.y });
          this.emit('shake', { a: 12 });
        }
        break;
      }
      case 'roar':
        if (e.t > 1.1) {
          e.st = 'hover';
          e.t = 0;
          this.setAnim(e, ea(e, 'stopped'));
        }
        break;
      case 'hover': {
        if (!p) break;
        e.face = Math.sign(p.x - e.x) || e.face;
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const near = Math.abs(dx) < 110 && Math.abs(dy) < 16;
        e.cool -= dt;
        if (near && e.cool <= 0) {
          e.st = 'attack';
          e.t = 0;
          e.combo = 0;
          e.hitDone = false;
          this.setAnim(e, ea(e, 'attack_00'));
          this.emit('sfx', { s: 'whoosh', x: e.x });
          break;
        }
        if (e.cool <= 0 && this.rand() < dt * 0.9) {
          const r = this.rand();
          const pick = r < 0.3 ? 'charge' : r < 0.55 ? 'wave' : r < 0.8 ? 'slam' : 'sharks';
          this.bossMove(e, pick, p);
          break;
        }
        const n = Math.hypot(dx, dy * 2) || 1;
        if (!near) {
          e.x += (dx / n) * sp * dt;
          e.y += ((dy * 2) / n) * sp * 0.6 * dt;
          this.setAnim(e, ea(e, 'walking'), true);
        } else this.setAnim(e, ea(e, 'stopped'), true);
        if (e.life < e.max / 2 && e.adds > 0 && this.time - (e.addT || 0) > 11) {
          e.addT = this.time;
          e.adds -= 2;
          this.spawnEnemy(9, -1);
          this.spawnEnemy(7, 1);
          this.emit('banner', { text: 'BACKUP!' });
        }
        break;
      }
      case 'attack': {
        const len = animLen('fighter', e.anim);
        const k = e.t / len;
        if (!e.hitDone && k > 0.3 && k < 0.75) {
          for (const q of this.players) {
            const dx = (q.x - e.x) * e.face;
            if (dx < -20 || dx > 130 || Math.abs(q.y - e.y) > 24) continue;
            if (this.hurtPlayer(q, BOSS.dmg - 10 + e.combo * 8, e.face, e.combo === 2 ? 2 : 1, e.x + e.face * 50)) e.hitDone = true;
          }
        }
        if (e.t >= len) {
          e.combo++;
          if (e.combo < 3 && p && Math.abs(p.x - e.x) < 150) {
            e.t = 0;
            e.hitDone = false;
            this.setAnim(e, ea(e, `attack_0${e.combo}`));
            this.emit('sfx', { s: 'whoosh', x: e.x });
          } else this.bossRest(e, 0.9);
        }
        break;
      }
      case 'charge': {
        if (e.t < 0.5) {
          this.setAnim(e, ea(e, 'stopped'), true);
          break;
        }
        this.setAnim(e, ea(e, 'walking'), true);
        e.x += e.face * 460 * dt;
        for (const q of this.players) {
          if (Math.abs(q.x - e.x) < 60 && Math.abs(q.y - e.y) < 24 && q.z < 50) this.hurtPlayer(q, BOSS.dmg + 6, e.face, 2, e.x);
        }
        const edge = e.face > 0 ? this.camX + STREET.view - 40 : this.camX + 40;
        if ((e.x - edge) * e.face > 0 || e.t > 2.4) {
          this.emit('shake', { a: 8 });
          this.emit('land', { x: e.x, y: e.y, big: true });
          this.bossRest(e, 1.1);
        }
        break;
      }
      case 'wave': {
        if (e.t > 0.55 && !e.fired) {
          e.fired = true;
          this.shots.push({ id: this.id(), kind: 'wave', x: e.x + e.face * 60, y: e.y, z: 0, vx: e.face * 430, t: 0, hit: new Set() });
          this.emit('sfx', { s: 'wave', x: e.x });
          this.emit('shake', { a: 5 });
        }
        if (e.t > 1.1) this.bossRest(e, 0.8);
        break;
      }
      case 'sharks': {
        if (e.t > 0.5 && !e.fired) {
          e.fired = true;
          const from = this.rand() < 0.5 ? -1 : 1;
          const lanes = this.players.length > 1 ? 4 : 3;
          for (let i = 0; i < lanes; i++) {
            const y = STREET.top + 14 + ((STREET.bottom - STREET.top - 28) * i) / (lanes - 1);
            this.shots.push({
              id: this.id(), kind: 'shark', x: this.camX + STREET.view / 2 - from * (STREET.maxView / 2 + 120 + i * 90),
              y, z: 34, vx: from * 380, t: 0, hit: new Set(),
            });
          }
          this.emit('sfx', { s: 'sharks', x: e.x });
        }
        if (e.t > 1.4) this.bossRest(e, 0.6);
        break;
      }
      case 'slam': {
        e.x += e.vx * dt;
        e.vz -= STREET.gravity * dt;
        e.z += e.vz * dt;
        if (e.z <= 0 && e.vz < 0) {
          e.z = 0;
          e.vz = 0;
          for (const q of this.players) {
            if (Math.abs(q.x - e.x) < 150 && Math.abs(q.y - e.y) < 46 && q.z < 30) this.hurtPlayer(q, BOSS.dmg, Math.sign(q.x - e.x) || 1, 2, e.x);
          }
          this.emit('slam', { x: e.x, y: e.y });
          this.emit('shake', { a: 14 });
          this.bossRest(e, 1.2);
        }
        break;
      }
      case 'hurt':
        if (e.t > 0.14) {
          e.st = 'hover';
          e.t = 0;
          this.setAnim(e, ea(e, 'stopped'));
        }
        break;
      case 'rest':
        this.setAnim(e, ea(e, 'stopped'), true);
        if (e.t > e.restFor) {
          e.st = 'hover';
          e.t = 0;
        }
        break;
      case 'fly':
        e.x += e.vx * dt;
        e.vz -= STREET.gravity * dt;
        e.z += e.vz * dt;
        if (e.z <= 0) {
          e.z = 0;
          e.vz = 0;
          e.st = 'lying';
          e.t = 0;
          this.setAnim(e, ea(e, 'died'));
          this.emit('down', { x: e.x, y: e.y, big: true });
          this.emit('shake', { a: 9 });
        }
        break;
      case 'lying':
        if (e.life <= 0) {
          if (e.t > 2.2 && !e.gone) {
            e.st = 'dying';
            e.t = 0;
          }
        } else if (e.t > 1) {
          e.st = 'getup';
          e.t = 0;
          e.inv = 0.8;
          this.setAnim(e, ea(e, 'lifting_up'));
        }
        break;
      case 'getup':
        if (e.t > 0.6) {
          e.st = 'roar';
          e.t = 0.5;
          this.setAnim(e, ea(e, 'Special'));
          this.emit('roar', { x: e.x, y: e.y });
        }
        break;
      case 'dying':
        if (e.t > 1.4) e.gone = true;
        break;
    }
    e.y = clamp(e.y, STREET.top, STREET.bottom);
    if (e.st !== 'enter') e.x = clamp(e.x, this.camX + 30, this.camX + STREET.view - 30);
  }

  bossMove(e, pick, p) {
    e.st = pick;
    e.t = 0;
    e.fired = false;
    e.face = Math.sign(p.x - e.x) || e.face;
    if (pick === 'charge') {
      this.setAnim(e, ea(e, 'stopped'));
      this.emit('tell', { id: e.id, big: true });
    } else if (pick === 'wave') {
      this.setAnim(e, ea(e, 'Special'));
      this.emit('tell', { id: e.id, big: true });
    } else if (pick === 'sharks') {
      this.setAnim(e, ea(e, 'air_attack_3'));
      this.emit('banner', { text: 'SHARKS!' });
    } else if (pick === 'slam') {
      this.setAnim(e, ea(e, 'jumping'));
      e.vz = 760;
      e.vx = (p.x - e.x) * 0.95;
      this.emit('sfx', { s: 'jump', x: e.x });
    }
  }

  bossRest(e, s) {
    e.st = 'rest';
    e.t = 0;
    e.restFor = s * (e.life < e.max / 2 ? 0.7 : 1);
    e.cool = 0.4;
  }

  killBoss(e, p) {
    if (e.dead) return;
    e.dead = true;
    if (p) {
      p.score += e.score;
      p.kos++;
    }
    this.slow = 1.4;
    this.stop = 0.25;
    this.emit('bossdown', { x: e.x, y: e.y });
    this.emit('shake', { a: 18 });
    for (const o of this.enemies) {
      if (o !== e && !o.boss && o.st !== 'dying') {
        o.life = 0;
        this.knock(o, Math.sign(o.x - e.x) || 1, 1.2);
      }
    }
  }

  updateShots(dt) {
    for (const s of this.shots) {
      s.t += dt;
      s.x += s.vx * dt;
      for (const q of this.players) {
        if (s.hit.has(q.id)) continue;
        const reachX = s.kind === 'wave' ? 70 : 60;
        if (Math.abs(q.x - s.x) < reachX && Math.abs(q.y - s.y) < 22 && q.z < 90) {
          if (this.hurtPlayer(q, s.kind === 'wave' ? 46 : 34, Math.sign(s.vx), 2, s.x)) s.hit.add(q.id);
        }
      }
    }
    const left = this.camX - 500;
    const right = this.camX + STREET.view + 500;
    this.shots = this.shots.filter((s) => s.x > left && s.x < right && s.t < 6);
  }

  updatePickups(dt) {
    for (const k of this.pickups) {
      k.t += dt;
      for (const p of this.players) {
        if (k.gone || p.st === 'out' || p.life >= PLAYER.life) continue;
        if (Math.abs(p.x - k.x) < 34 && Math.abs(p.y - k.y) < 20) {
          k.gone = true;
          p.life = Math.min(PLAYER.life, p.life + PLAYER.pickupLife);
          p.score += SCORE.pickup;
          this.emit('heal', { x: k.x, y: k.y, slot: p.slot });
        }
      }
      if (k.t > 14) k.gone = true;
    }
    this.pickups = this.pickups.filter((k) => !k.gone);
  }

  // ------------------------------------------------------------ the street

  living() {
    return this.enemies.filter((e) => !e.gone && e.st !== 'dying' && !(e.life <= 0 && ['fly', 'lying'].includes(e.st)));
  }

  pickKind(mix) {
    return mix[Math.floor(this.rand() * mix.length)];
  }

  updateStreet(dt) {
    if (this.phase !== 'play' || !this.players.length) return;
    const size = gangSize(this.players.length);
    const up = this.players.filter((p) => p.st !== 'out');
    const lead = up.length ? Math.max(...up.map((p) => p.x)) : this.camX + STREET.view / 2;
    const avg = up.length ? up.reduce((s, p) => s + p.x, 0) / up.length : lead;
    const want = Math.min(lead - STREET.view * 0.6, avg - STREET.view * 0.42);
    const zone = ZONES[this.zi];
    const limit = this.fight ? this.fight.at : zone ? zone.at : this.maxCam;
    const goal = clamp(want, this.camX, Math.min(limit, this.maxCam));
    this.camX += (goal - this.camX) * Math.min(1, dt * 6);
    if (goal - this.camX < 0.5) this.camX = goal;

    if (!this.fight && zone && this.camX >= zone.at - 0.5) {
      this.fight = { at: zone.at, zone, wavesLeft: zone.waves, toSpawn: size.perWave, spawnT: 0.2, wave: 1 };
      this.emit('lock', { wave: 1, waves: zone.waves, zone: this.zi });
    }

    if (this.fight) {
      const f = this.fight;
      const alive = this.living();
      f.spawnT -= dt;
      if (f.toSpawn > 0 && f.spawnT <= 0 && alive.length < size.onScreen) {
        f.toSpawn--;
        f.spawnT = 0.3 + this.rand() * 0.35;
        this.spawnEnemy(this.pickKind(f.zone.mix));
      }
      if (f.toSpawn <= 0 && !alive.some((e) => !e.boss || !e.dead)) {
        if (f.wavesLeft > 1) {
          f.wavesLeft--;
          f.wave++;
          f.toSpawn = size.perWave + Math.round(f.wave * 0.5 * (size.perWave / 6));
          f.spawnT = 1.1;
          this.emit('banner', { text: `WAVE ${f.wave}` });
        } else if (f.zone.boss && !this.bossId) {
          f.toSpawn = 0;
          this.spawnBoss();
        } else if (f.zone.boss) {
          if (this.enemies.every((e) => e.gone || e.st === 'dying' || (e.boss && e.dead))) {
            this.phase = 'clear';
            this.emit('clear', {});
          }
        } else {
          this.fight = null;
          this.zi++;
          this.emit('go', {});
          if (this.players.some((p) => p.life < 260)) {
            this.pickups.push({ id: this.id(), x: this.camX + STREET.view * 0.7, y: 380, t: 0 });
            this.emit('drop', { x: this.camX + STREET.view * 0.7, y: 380 });
          }
        }
      }
    } else {
      this.trickleT += dt;
      if (this.trickleT > size.trickleEvery && this.living().length < Math.ceil(size.onScreen / 2)) {
        this.trickleT = 0;
        const mix = (ZONES[Math.max(0, this.zi - 1)] || ZONES[0]).mix;
        this.spawnEnemy(this.pickKind(mix), 1);
      }
    }
  }

  checkOver() {
    if (this.phase !== 'play' || !this.players.length) return;
    if (this.players.every((p) => p.st === 'out')) {
      this.phase = 'over';
      this.emit('over', {});
    }
  }

  /** How far down the street, 0..1000, for the run board. */
  progress() {
    return Math.round(clamp(this.camX / this.maxCam, 0, 1) * 1000);
  }
}
