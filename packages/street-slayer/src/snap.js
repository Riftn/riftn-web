/**
 * What the host sends its partner thirty times a second, and how the partner
 * turns a stream of those back into something smooth to draw.
 *
 * Positions are rounded to a tenth of a pixel and animations travel as
 * numbers, so a full street of fighters is a few hundred bytes.
 */
import { animId, animName, frameAt } from './anim.js';
import { PLAYER, ZONES } from './tuning.js';
import { World, ea, fa } from './world.js';

const ST = ['idle', 'walk', 'jump', 'attack', 'grab', 'throw', 'special', 'hurt', 'fall', 'fly', 'lying', 'getup', 'out',
  'enter', 'hover', 'approach', 'windup', 'jumpkick', 'held', 'dying', 'roar', 'charge', 'wave', 'sharks', 'slam', 'rest'];
const stId = (s) => Math.max(0, ST.indexOf(s));

const r1 = (n) => Math.round(n * 10) / 10;

/** Everything the drawing needs, straight from the live world. */
export function viewOf(w) {
  return {
    camX: w.camX,
    time: w.time,
    phase: w.phase,
    players: w.players.map((p) => ({
      id: p.id, owner: p.owner, slot: p.slot, c: p.c, name: p.name, x: p.x, y: p.y, z: p.z, face: p.face,
      anim: p.anim, frame: frameAt('fighter', p.anim, p.at), life: p.life, meter: p.meter, flash: p.flash,
      inv: p.inv, st: p.st, score: p.score, kos: p.kos, reviveT: p.reviveT, combo: p.combo,
    })),
    enemies: w.enemies.map((e) => ({
      id: e.id, k: e.k, boss: e.boss, x: e.x, y: e.y, z: e.z, face: e.face, anim: e.anim,
      frame: frameAt(e.boss ? 'fighter' : 'enemy', e.anim, e.at), life: e.life, max: e.max, flash: e.flash, st: e.st, t: e.t,
    })),
    shots: w.shots.map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, z: s.z, vx: s.vx, t: s.t })),
    pickups: w.pickups.map((k) => ({ id: k.id, x: k.x, y: k.y })),
    zone: w.zi,
    progress: w.progress(),
  };
}

export function encode(w, seq, events) {
  return {
    q: seq,
    t: r1(w.time * 100) / 100,
    cx: r1(w.camX),
    ph: w.phase,
    zi: w.zi,
    fw: w.fight ? [w.fight.wave, w.fight.zone.waves] : 0,
    p: w.players.map((p) => [
      p.id, p.slot, p.c, r1(p.x), r1(p.y), r1(p.z), p.face, animId('fighter', p.anim), frameAt('fighter', p.anim, p.at),
      Math.round(p.life), Math.round(p.meter), (p.flash > 0 ? 1 : 0) | (p.inv > 0 ? 2 : 0), stId(p.st), p.score, p.owner,
      Math.round(p.reviveT * 10), p.kos, p.name,
    ]),
    e: w.enemies.map((e) => [
      e.id, e.boss ? 0 : e.k, r1(e.x), r1(e.y), r1(e.z), e.face, animId(e.boss ? 'fighter' : 'enemy', e.anim),
      frameAt(e.boss ? 'fighter' : 'enemy', e.anim, e.at), Math.round(e.life), e.max, e.flash > 0 ? 1 : 0, stId(e.st), r1(e.t),
    ]),
    s: w.shots.map((s) => [s.id, s.kind === 'wave' ? 1 : 2, r1(s.x), r1(s.y), r1(s.z), Math.sign(s.vx), r1(s.t)]),
    k: w.pickups.map((k) => [k.id, r1(k.x), r1(k.y)]),
    ev: events,
  };
}

function decodeView(s) {
  return {
    t: s.t,
    camX: s.cx,
    phase: s.ph,
    zone: s.zi,
    fight: s.fw,
    players: s.p.map((a) => ({
      id: a[0], slot: a[1], c: a[2], x: a[3], y: a[4], z: a[5], face: a[6], anim: animName('fighter', a[7]), frame: a[8],
      life: a[9], meter: a[10], flash: a[11] & 1 ? 1 : 0, inv: a[11] & 2 ? 1 : 0, st: ST[a[12]], score: a[13], owner: a[14],
      reviveT: a[15] / 10, kos: a[16], name: a[17],
    })),
    enemies: s.e.map((a) => ({
      id: a[0], k: a[1], boss: a[1] === 0 ? true : null, x: a[2], y: a[3], z: a[4], face: a[5],
      anim: animName(a[1] === 0 ? 'fighter' : 'enemy', a[6]), frame: a[7], life: a[8], max: a[9], flash: a[10], st: ST[a[11]], t: a[12],
    })),
    shots: s.s.map((a) => ({ id: a[0], kind: a[1] === 1 ? 'wave' : 'shark', x: a[2], y: a[3], z: a[4], vx: a[5] * 400, t: a[6] })),
    pickups: s.k.map((a) => ({ id: a[0], x: a[1], y: a[2] })),
    progress: 0,
  };
}

/**
 * The partner's side: keeps the last few snapshots and draws a moment slightly
 * in the past, blending between the two either side of it. The player's own
 * fighter is drawn from the newest snapshot instead, so their own moves show
 * as soon as the host has them.
 */
export class Mirror {
  constructor() {
    this.buf = [];
    this.offset = null;
    this.delay = 0.085;
    this.last = null;
  }

  push(s, now) {
    const v = decodeView(s);
    const off = now - v.t;
    // Track the clock gap, leaning toward the quickest arrivals.
    this.offset = this.offset == null ? off : off < this.offset ? off : this.offset + (off - this.offset) * 0.02;
    this.buf.push(v);
    if (this.buf.length > 12) this.buf.shift();
    this.last = v;
    return v;
  }

  view(now, myOwner) {
    if (!this.buf.length) return null;
    const target = now - this.offset - this.delay;
    let a = this.buf[0];
    let b = this.buf[this.buf.length - 1];
    for (let i = 0; i < this.buf.length - 1; i++) {
      if (this.buf[i].t <= target && this.buf[i + 1].t >= target) {
        a = this.buf[i];
        b = this.buf[i + 1];
        break;
      }
    }
    const span = b.t - a.t;
    const k = span > 0 ? Math.max(0, Math.min(1.2, (target - a.t) / span)) : 1;
    const lerp = (x, y) => x + (y - x) * k;
    const blend = (la, lb) => {
      const byId = new Map(la.map((o) => [o.id, o]));
      return lb.map((o) => {
        const p = byId.get(o.id);
        if (!p) return o;
        // Snap rather than slide when something teleported (respawn, throw start).
        if (Math.abs(p.x - o.x) > 160) return o;
        return { ...o, x: lerp(p.x, o.x), y: lerp(p.y, o.y), z: lerp(p.z, o.z) };
      });
    };
    const newest = this.last;
    const players = blend(a.players, b.players).map((p) => {
      if (p.owner !== myOwner) return p;
      return newest.players.find((q) => q.id === p.id) || p;
    });
    return {
      camX: lerp(a.camX, b.camX),
      time: target,
      phase: newest.phase,
      zone: newest.zone,
      players,
      enemies: blend(a.enemies, b.enemies),
      shots: blend(a.shots, b.shots),
      pickups: newest.pickups,
      progress: 0,
    };
  }
}

/**
 * The host left mid-fight: the partner takes over from the last snapshot.
 * The gang keeps its places and health; their plans start over.
 */
export function adopt(snap, seed, myOwner, myName) {
  const v = decodeView(snap);
  const w = new World({ seed, players: 1 });
  w.camX = v.camX;
  w.time = v.t;
  w.zi = v.zone;
  // Fresh ids well clear of the host's, which the gang keeps below.
  w.nextId = 1e6;
  const zone = ZONES[v.zone];
  if (v.fight && zone) {
    w.fight = { at: zone.at, zone, wavesLeft: Math.max(1, v.fight[1] - v.fight[0] + 1), toSpawn: 0, spawnT: 1, wave: v.fight[0] };
  }
  let maxId = 1;
  for (const p of v.players) {
    if (p.owner !== myOwner) continue;
    const me = w.addPlayer({ owner: myOwner, c: p.c, name: myName || p.name });
    Object.assign(me, { x: p.x, y: p.y, z: 0, life: Math.max(1, p.life), meter: p.meter, score: p.score, kos: p.kos, st: 'idle' });
    if (p.st === 'out') me.life = PLAYER.reviveLife;
    w.setAnim(me, fa(me, 'stopped'));
  }
  w.events.length = 0;
  for (const e of v.enemies) {
    maxId = Math.max(maxId, e.id);
    if (e.st === 'dying') continue;
    const boss = e.boss === true;
    const ent = boss ? w.spawnBoss() : w.spawnEnemy(e.k, 1);
    Object.assign(ent, { id: e.id, x: e.x, y: e.y, z: 0, life: e.life, max: e.max, st: 'hover', face: e.face, t: 0 });
    if (boss) w.bossId = e.id;
    w.setAnim(ent, ea(ent, 'stopped'));
  }
  w.nextId = Math.max(w.nextId, maxId + 100);
  w.events.length = 0;
  return w;
}
