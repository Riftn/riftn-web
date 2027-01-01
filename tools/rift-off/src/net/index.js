/**
 * NET — multiplayer for a game that is embedded in a host page.
 *
 * TRANSPORT
 *   The game never opens a socket. It is framed by a host page that has already
 *   signed the player in and put them in a room; the two talk over postMessage
 *   and the host relays to the match server. That keeps the player's session
 *   out of this frame entirely.
 *
 *     game -> host   { source:'war-game', type:'net', ev, data }
 *     host -> game   { source:'war-host', type:'net', ev, data }
 *
 * MODEL
 *   - Every player simulates only themselves and reports position 15 times a
 *     second. Everyone else is a "puppet": a soldier body from `ai` with its
 *     brain switched off, replayed 120 ms in the past between two reports.
 *   - The shooter decides whether a round landed (it is their screen the target
 *     was on). The server owns health, deaths, respawns, score and the clock,
 *     and rate-limits what a shooter may claim.
 *   - A room with one player in it is a warm-up: the usual computer squads
 *     patrol until a second player arrives. Warm-up kills are not scored.
 *
 * EVENTS consumed: weapon:fire, damage:taken, player:death
 */

import * as THREE from 'three';
import { ACTIONS } from '../core/input.js';
import { installNetStyles } from './style.js';
import { NetHud } from './hud.js';
import { GAME_NAME } from '../core/brand.js';

const SEND_HZ = 15;
/** The room refuses anything above this in one hit. */
const MAX_HIT = 160;
const INTERP_DELAY = 0.12;
const MAX_EXTRAPOLATE = 0.2;
const VARIANTS = ['vanguard', 'irregular', 'marksman'];
/** Every rival glows in a colour of their own, the same on every screen. */
const GLOWS = [0xe0492a, 0xe8b23a, 0xd97a2e, 0x7fb08a, 0xc96a5a, 0x9db24a, 0x7a9cb8, 0xe9dcae];

const F_CROUCH = 1;
const F_PRONE = 2;
const F_SPRINT = 4;
const F_ADS = 8;
const F_AIR = 16;

const STREAKS = [
  null, null,
  ['Double Down', 2],
  ['Hat Trick', 3],
  ['On a Tear', 4],
  ['Untouchable', 5],
];

export class NetSystem {
  static id = 'net';
  static deps = ['ai', 'player', 'weapons', 'ui', 'physics', 'world'];

  async init(ctx) {
    this.ctx = ctx;
    this.ai = ctx.get('ai');
    this.player = ctx.get('player');
    this.weapons = ctx.get('weapons');
    this.ui = ctx.get('ui');
    this.phys = ctx.get('physics');
    this.world = ctx.get('world');

    /** id -> remote player record */
    this.peers = new Map();
    this.me = null;
    this.room = null;
    this.phase = 'connecting'; // connecting | live | ended | lost
    this.endsAt = 0; // local performance.now() ms when the match clock hits 0
    this.limit = 30;
    this.myKills = 0;
    this.myDeaths = 0;
    this.myStreak = 0;
    this.deadUntil = 0;
    this.bots = false;

    this._inbox = [];
    this._sendAccum = 0;
    this._offset = -Infinity; // server ms - local ms, best (largest) seen
    this._fromServer = false;
    this._state = [0, 0, 0, 0, 0, 0];
    this._lastSent = '';
    this._idle = 0;

    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._proj = new THREE.Vector3();
    this._fire = {
      weapon: 'ai_rifle',
      origin: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      seed: 0,
      intensity: 0.3,
      light: 0.01,
      flashScale: 0.8,
    };
    this._tracer = { from: new THREE.Vector3(), to: new THREE.Vector3(), speed: 800 };

    // Tab shows the scoreboard here, so it stops being a weapon swap.
    ACTIONS.swapWeapon = ACTIONS.swapWeapon.filter((c) => c !== 'Tab');

    installNetStyles();
    this.hud = new NetHud(document.getElementById('ui') ?? document.body);
    this.hud.setStatus('Joining match', 'Getting you a spawn');

    // Another player's body took a round on this screen.
    this._hits = new Map();
    this.ai.onPuppetDamage = (agent, amount, part, point) => {
      if (amount <= 0.5 || this.phase !== 'live' || !agent.netId) return;
      // A shotgun lands nine pellets at once: one message per target and frame.
      const h = this._hits.get(agent.netId) ?? { a: 0, head: false };
      h.a += amount;
      h.head = h.head || part === 'head';
      this._hits.set(agent.netId, h);
    };
    // Radar: a rival shows only for a moment after firing.
    this.ai.getHudActors = () => this._radar();
    this._radarList = [];

    this._off = [];
    const on = (t, fn) => this._off.push(ctx.events.on(t, fn));

    on('weapon:fire', (e) => {
      if (!e || e.weapon === 'ai_rifle' || e.empty || this.phase !== 'live') return;
      if (!e.origin || !e.dir) return;
      this._post('fire', {
        o: [r2(e.origin.x), r2(e.origin.y), r2(e.origin.z)],
        d: [r3(e.dir.x), r3(e.dir.y), r3(e.dir.z)],
      });
    });

    // Damage the server did not hand us: a warm-up squad, a blast, a fall.
    on('damage:taken', (e) => {
      if (this._fromServer || !e?.amount || this.phase !== 'live') return;
      this._post('self', { a: Math.round(e.amount) });
    });
    on('player:death', () => {
      if (this._fromServer || this.phase !== 'live') return;
      this._post('self', { a: 999 });
    });

    this._onMessage = (e) => {
      if (e.source !== window.parent) return;
      const m = e.data;
      if (!m || m.source !== 'war-host' || m.type !== 'net' || typeof m.ev !== 'string') return;
      this._inbox.push(m);
    };
    window.addEventListener('message', this._onMessage);

    // The level is built and the player is standing in it: ask to be let in.
    this._post('ready', { spawns: this.world?.spawnPoints?.length ?? 1 });
    this._readyAt = 0;
  }

  _post(ev, data) {
    try {
      window.parent.postMessage({ source: 'war-game', type: 'net', ev, data }, '*');
    } catch {
      /* the host went away; the lost-connection overlay covers it */
    }
  }

  /* ==================================================================== */
  /* frame                                                                */
  /* ==================================================================== */

  update(dt, ctx) {
    const raw = this._rawDt();

    for (let i = 0; i < this._inbox.length; i++) {
      const m = this._inbox[i];
      try {
        this._handle(m.ev, m.data ?? {});
      } catch (err) {
        console.warn('[net] bad message', m.ev, err);
      }
    }
    this._inbox.length = 0;

    // The host never answered: say so rather than leave a silent empty level.
    if (!this._readyAt) this._readyAt = performance.now();
    if (this.phase === 'connecting' && performance.now() - this._readyAt > 12000) {
      this._readyAt = performance.now();
      this._post('ready', { spawns: this.world?.spawnPoints?.length ?? 1 });
      this.hud.setStatus('Still connecting', 'Check your connection');
    }

    if (this._hits.size) {
      for (const [t, h] of this._hits) this._post('hit', { t, a: Math.min(MAX_HIT, Math.round(h.a)), head: h.head });
      this._hits.clear();
    }
    if (this.phase === 'live') {
      this._sendAccum += raw;
      if (this._sendAccum >= 1 / SEND_HZ) {
        this._sendAccum %= 1 / SEND_HZ;
        this._sendState();
      }
    }

    this._drivePuppets(raw);
  }

  lateUpdate(dt, ctx) {
    const now = performance.now();
    const left = Math.max(0, (this.endsAt - now) / 1000);
    if (this.phase === 'live' || this.phase === 'ended') {
      let best = 0;
      for (const p of this.peers.values()) if (p.k > best) best = p.k;
      this.ui.setMatch({
        scoreUs: this.myKills,
        scoreThem: best,
        timeLeft: this.phase !== 'live' ? 0 : this.bots ? 600 : left,
        mode: this.bots ? 'WARM-UP' : 'FFA',
      });
    }
    if (this.deadUntil) {
      this.hud.setRespawn(Math.max(0, (this.deadUntil - now) / 1000));
    }
    this.hud.showBoard(
      this.phase === 'ended' || (this.phase === 'live' && ctx.input.held('Tab')),
      this.phase === 'ended'
    );
    this.hud.tick(now);
    if (this.phase === 'ended') this.hud.setNext(Math.max(0, (this.nextAt - now) / 1000));
    this._nametags();
  }

  _rawDt() {
    const t = performance.now();
    const d = this._lastRaw ? (t - this._lastRaw) / 1000 : 0;
    this._lastRaw = t;
    return Math.min(0.25, d);
  }

  /* ==================================================================== */
  /* outgoing                                                             */
  /* ==================================================================== */

  _sendState() {
    const p = this.player;
    const m = p.movement;
    if (!m) return;
    const f = p.feetPosition;
    let flags = 0;
    if (m.stance === 'crouch' || m.sliding) flags |= F_CROUCH;
    if (m.stance === 'prone') flags |= F_PRONE;
    if (m.sprinting || m.tacticalSprint) flags |= F_SPRINT;
    if (p.adsAmount > 0.5) flags |= F_ADS;
    if (!m.grounded) flags |= F_AIR;
    const s = this._state;
    s[0] = r2(f.x);
    s[1] = r2(f.y);
    s[2] = r2(f.z);
    s[3] = r3(m.yaw);
    s[4] = r3(m.pitch ?? 0);
    s[5] = flags;
    // Standing still costs one report a second, not fifteen.
    const key = s.join(',');
    if (key === this._lastSent && ++this._idle < SEND_HZ) return;
    this._idle = 0;
    this._lastSent = key;
    this._post('s', s);
  }

  /* ==================================================================== */
  /* incoming                                                             */
  /* ==================================================================== */

  _handle(ev, d) {
    switch (ev) {
      case 'welcome': return this._onWelcome(d);
      case 'snap': return this._onSnap(d);
      case 'join': return this._onJoin(d);
      case 'left': return this._onLeft(d);
      case 'fire': return this._onFire(d);
      case 'dmg': return this._onDamage(d);
      case 'kill': return this._onKill(d);
      case 'spawn': return this._onSpawn(d);
      case 'end': return this._onEnd(d);
      case 'start': return this._onStart(d);
      case 'closed': return this._onClosed(d);
      default: return undefined;
    }
  }

  _onWelcome(d) {
    this.me = d.you;
    this.myName = d.name ?? 'You';
    this.room = d.room ?? null;
    this.limit = d.limit ?? 30;
    this.endsAt = performance.now() + (d.left ?? 600000);
    this.myKills = d.k ?? 0;
    this.myDeaths = d.d ?? 0;
    for (const id of [...this.peers.keys()]) this._dropPeer(id);
    for (const p of d.players ?? []) if (p.id !== this.me) this._addPeer(p);
    this.phase = d.ended ? 'ended' : 'live';
    this.hud.setStatus(null);
    this.hud.setRoom(this.room);
    this._place();
    this._syncBots();
    this._board();
    if (d.ended) {
      this.nextAt = performance.now() + (d.next ?? 8000);
      this._freeze(true);
    } else {
      this.ui.banner.show(
        this.bots ? 'Warm-up' : 'Free for all',
        this.bots ? 'Waiting for players' : `First to ${this.limit}`,
        3.2
      );
    }
  }

  _onSnap(d) {
    const now = performance.now();
    const off = (d.t ?? 0) - now;
    // The report that crossed the network fastest is the best clock sample.
    this._offset = this._offset === -Infinity ? off : Math.max(this._offset - 0.02, off);
    const list = d.p ?? [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const peer = this.peers.get(s[0]);
      if (!peer) continue;
      const buf = peer.buf;
      const slot = buf.length < 12 ? new Float64Array(7) : buf.shift();
      slot[0] = d.t;
      slot[1] = s[1];
      slot[2] = s[2];
      slot[3] = s[3];
      slot[4] = s[4];
      slot[5] = s[5];
      slot[6] = s[6];
      buf.push(slot);
      peer.seen = true;
    }
  }

  _onJoin(d) {
    if (d.id === this.me) return;
    const peer = this._addPeer(d);
    peer.buf.length = 0;
    this.hud.note(`${peer.name} joined`, performance.now());
    this._syncBots();
    this._board();
  }

  _onLeft(d) {
    const p = this.peers.get(d.id);
    if (!p) return;
    this.hud.note(`${p.name} left`, performance.now());
    this._dropPeer(d.id);
    this._syncBots();
    this._board();
  }

  _onFire(d) {
    const peer = this.peers.get(d.id);
    if (!peer || !d.o || !d.d) return;
    const fe = this._fire;
    fe.origin.set(d.o[0], d.o[1], d.o[2]);
    fe.dir.set(d.d[0], d.d[1], d.d[2]).normalize();
    // Show the flash at the puppet's own muzzle when it is on screen, so the
    // fire comes out of the rifle and not out of where the shooter's camera was.
    const a = peer.agent;
    if (a?.alive) {
      a.animator.fire(1);
      const mz = a.animator.muzzleWorld;
      if (mz && Number.isFinite(mz.x) && mz.distanceToSquared(fe.origin) < 9) fe.origin.copy(mz);
    }
    fe.seed = (this.ctx.time.frame * 2654435761) >>> 0;
    this.ctx.events.emit('weapon:fire', fe);
    peer.firedAt = performance.now();

    // The round itself: world impacts only. Who it wounded is the shooter's call.
    let end = null;
    const impacts = this.phys.fireBullet({
      origin: fe.origin,
      dir: fe.dir,
      damage: 0,
      penetration: 0.9,
      maxDist: 200,
      mask: this.phys.MASK.WORLD,
    });
    if (impacts.length) end = impacts[0].point;
    const tr = this._tracer;
    tr.from.copy(fe.origin);
    if (end) tr.to.copy(end);
    else tr.to.copy(fe.origin).addScaledVector(fe.dir, 120);
    if ((peer.shots = (peer.shots ?? 0) + 1) % 3 === 0) this.ctx.events.emit('bullet:tracer', tr);

    // A round that passes close cracks past the ear.
    const p = this.ai.playerPosition(this._v);
    const px = p.x - fe.origin.x, py = p.y - fe.origin.y, pz = p.z - fe.origin.z;
    const t = px * fe.dir.x + py * fe.dir.y + pz * fe.dir.z;
    const maxT = end ? fe.origin.distanceTo(end) : 200;
    if (t > 0.5 && t < maxT) {
      const miss = Math.hypot(px - fe.dir.x * t, py - fe.dir.y * t, pz - fe.dir.z * t);
      if (miss < 1.6) this.player.onNearMiss?.(miss);
    }
  }

  _onDamage(d) {
    if (d.t === this.me) {
      const h = this.player.health;
      const from = d.o ? this._v2.set(d.o[0], d.o[1], d.o[2]) : null;
      this._fromServer = true;
      try {
        // Feel the hit locally, then take the server's number as the truth.
        if (!h.dead) this.player.applyDamage(Math.max(1, d.a ?? 1), from, { type: 'bullet' });
        if (d.hp > 0) {
          h.value = d.hp;
          h.dead = false;
        }
      } finally {
        this._fromServer = false;
      }
      return;
    }
    const peer = this.peers.get(d.t);
    peer?.agent?.flinch(d.head ? 'head' : 'torso', d.a ?? 20);
  }

  _onKill(d) {
    const mine = d.by === this.me;
    const victimMe = d.t === this.me;
    const killer = d.by == null ? null : mine ? this : this.peers.get(d.by);
    const victim = victimMe ? null : this.peers.get(d.t);
    const killerName = d.by == null ? null : mine ? 'YOU' : killer?.name ?? 'RIVAL';
    const victimName = victimMe ? 'YOU' : victim?.name ?? 'RIVAL';

    if (killer && killer !== this && d.k != null) killer.k = d.k;
    if (victim && d.d != null) victim.d = d.d;

    if (killerName) {
      this.ui.killfeed.push({
        attacker: killerName,
        victim: victimName,
        headshot: !!d.head,
        mine: mine || victimMe,
        attackerFriendly: mine,
      });
    }

    if (victim?.agent?.alive) {
      // Fall away from whoever fired.
      const a = victim.agent;
      const from = mine ? this.ai.playerPosition(this._v) : killer?.agent?.position ?? null;
      const dir = from
        ? this._dir.set(a.position.x - from.x, 0, a.position.z - from.z).normalize()
        : this._dir.set(0, 0, 1);
      this.ui._lastKillAt = this.ctx.time.elapsed; // our row above is the only one
      a.die(this._v3.set(a.position.x, a.position.y + (d.head ? 1.62 : 1.2), a.position.z), dir, 40);
      victim.alive = false;
    }

    if (mine) {
      this.myKills = d.k ?? this.myKills + 1;
      this.myStreak = d.streak ?? this.myStreak + 1;
      this.ui.hitmarker('kill');
      const s = STREAKS[Math.min(this.myStreak, STREAKS.length - 1)];
      this.ui.banner.show(
        s ? s[0] : d.head ? 'Headshot' : 'Eliminated',
        `${victimName} · ${this.myKills} / ${this.limit}`,
        s ? 2.6 : 2.1
      );
    }

    if (victimMe) {
      this.myDeaths = d.d ?? this.myDeaths + 1;
      this.myStreak = 0;
      const h = this.player.health;
      this._fromServer = true;
      try {
        if (!h.dead) this.player.applyDamage(h.value + 1, null, { type: 'bullet' });
        h.value = 0;
        h.dead = true;
      } finally {
        this._fromServer = false;
      }
      this.deadUntil = performance.now() + (d.respawn ?? 3000);
      this.player.setControlEnabled(false);
      this.hud.setDeath(killerName && !mine ? killerName : null, !!d.head);
    }
    this._board();
  }

  _onSpawn(d) {
    if (d.id === this.me) {
      this._place();
      return;
    }
    const peer = this.peers.get(d.id);
    if (!peer) return;
    peer.alive = true;
    peer.loading = false;
    peer.buf.length = 0;
    peer.seen = false;
    this._respawnBody(peer);
    this._syncBots();
  }

  _onEnd(d) {
    this.phase = 'ended';
    this.nextAt = performance.now() + (d.next ?? 10000);
    for (const row of d.board ?? []) {
      if (row.id === this.me) {
        this.myKills = row.k;
        this.myDeaths = row.d;
      } else {
        const p = this.peers.get(row.id);
        if (p) {
          p.k = row.k;
          p.d = row.d;
        }
      }
    }
    this._freeze(true);
    this.deadUntil = 0;
    this.hud.setDeath(undefined);
    this._board(d.winner);
    const won = d.winner === this.me;
    this.ui.banner.show(won ? 'Victory' : 'Match over', won ? 'Top of the board' : 'Next match starts soon', 4);
  }

  _onStart(d) {
    this.phase = 'live';
    this.endsAt = performance.now() + (d.left ?? 600000);
    this.myKills = 0;
    this.myDeaths = 0;
    this.myStreak = 0;
    for (const p of this.peers.values()) {
      p.k = 0;
      p.d = 0;
      // Everyone starts the match on their feet, somewhere new.
      if (!p.loading) {
        p.alive = true;
        p.buf.length = 0;
        this._respawnBody(p);
      }
    }
    this._freeze(false);
    this._place();
    this._board();
    this.ui.intro.show(GAME_NAME, `Free for all · First to ${this.limit}`, '');
  }

  _onClosed(d) {
    if (this.phase === 'lost') return;
    this.phase = 'lost';
    for (const id of [...this.peers.keys()]) this._dropPeer(id);
    this.hud.setDeath(undefined);
    this.hud.setStatus('Connection lost', d?.reason ?? 'Leave and rejoin to get back in', true);
  }

  /* ==================================================================== */
  /* local player                                                         */
  /* ==================================================================== */

  /** Put the local player on a spawn point with full health and a full rifle. */
  _place() {
    this._fromServer = true;
    try {
      this.player.respawn(this._pickSpawn());
    } finally {
      this._fromServer = false;
    }
    for (const s of this.weapons.states?.values?.() ?? []) {
      if (!s?.def) continue;
      s.mag = s.def.magSize;
      s.chambered = true;
      s.reserve = s.def.reserve;
    }
    if (this.weapons.viewmodel) this.weapons.viewmodel.boltHold = 0;
    this.deadUntil = 0;
    this.hud.setDeath(undefined);
    if (this.phase !== 'ended' && !this.ui.menu?.open) this.player.setControlEnabled(true);
    this._lastSent = '';
  }

  /**
   * The spawn point furthest from every rival still standing. With nobody to
   * avoid, each player gets their own point so two arrivals do not share one.
   */
  _pickSpawn() {
    const spawns = this.world?.spawnPoints ?? [];
    const n = spawns.length;
    if (n < 2) return 0;
    let best = -1;
    let bestD = -1;
    let rivals = 0;
    for (let i = 0; i < n; i++) {
      const sp = spawns[i].position;
      let near = Infinity;
      for (const p of this.peers.values()) {
        if (!p.alive || p.loading) continue;
        const b = p.buf[p.buf.length - 1];
        if (!b) continue;
        rivals++;
        const d = Math.hypot(sp.x - b[1], sp.z - b[3]);
        if (d < near) near = d;
      }
      if (near !== Infinity && near > bestD) {
        bestD = near;
        best = i;
      }
    }
    if (best >= 0 && rivals) return best;
    let h = this._spawnTurn = (this._spawnTurn ?? 0) + 1;
    const id = String(this.me ?? '');
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % n;
  }

  _freeze(on) {
    if (on) this.player.setControlEnabled(false);
    else if (!this.ui.menu?.open) this.player.setControlEnabled(true);
  }

  /* ==================================================================== */
  /* remote players                                                       */
  /* ==================================================================== */

  _addPeer(p) {
    const known = this.peers.get(p.id);
    if (known) {
      // Seen while they were still loading: this is them arriving.
      known.alive = p.alive !== false;
      known.loading = !!p.loading;
      known.k = p.k ?? known.k;
      known.d = p.d ?? known.d;
      return known;
    }
    const peer = {
      id: p.id,
      name: String(p.name ?? 'Player').slice(0, 24),
      k: p.k ?? 0,
      d: p.d ?? 0,
      alive: p.alive !== false,
      loading: !!p.loading,
      buf: [],
      seen: false,
      agent: null,
      firedAt: 0,
      speed: 0,
      px: 0,
      pz: 0,
      tag: this.hud.makeTag(String(p.name ?? 'Player').slice(0, 24)),
    };
    this.peers.set(p.id, peer);
    return peer;
  }

  _dropPeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    if (p.agent) this.ai.remove(p.agent);
    p.tag.remove();
    this.peers.delete(id);
  }

  _respawnBody(peer) {
    if (peer.agent) {
      this.ai.remove(peer.agent);
      peer.agent = null;
    }
  }

  /** Bodies are created on the first position report, never at the origin. */
  _ensureBody(peer, x, y, z, yaw) {
    if (peer.agent) return peer.agent;
    let h = 0;
    for (let i = 0; i < peer.id.length; i++) h = (h * 31 + peer.id.charCodeAt(i)) >>> 0;
    peer.agent = this.ai.spawn(VARIANTS[h % VARIANTS.length], this._v.set(x, y, z), yaw, {
      puppet: true,
      netId: peer.id,
      name: peer.name,
      glow: GLOWS[(h >>> 8) % GLOWS.length],
      arrive: true,
    });
    peer.agent.aimWeight = 1;
    peer.px = x;
    peer.pz = z;
    return peer.agent;
  }

  _drivePuppets(dt) {
    if (this._offset === -Infinity) return;
    const t = performance.now() + this._offset - INTERP_DELAY * 1000;
    for (const peer of this.peers.values()) {
      if (!peer.alive || peer.loading) continue;
      const buf = peer.buf;
      const n = buf.length;
      if (!n) continue;

      let a = buf[0];
      let b = buf[n - 1];
      for (let i = n - 1; i > 0; i--) {
        if (buf[i - 1][0] <= t) {
          a = buf[i - 1];
          b = buf[i];
          break;
        }
      }
      let u = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 1;
      if (a === b) u = 1;
      // Past the newest report: coast a little, then hold.
      const maxU = b[0] > a[0] ? 1 + (MAX_EXTRAPOLATE * 1000) / (b[0] - a[0]) : 1;
      u = Math.max(0, Math.min(maxU, u));

      const x = a[1] + (b[1] - a[1]) * u;
      const y = a[2] + (b[2] - a[2]) * Math.min(1, u);
      const z = a[3] + (b[3] - a[3]) * u;
      const yaw = lerpAngle(a[4], b[4], Math.min(1, u));
      const pitch = a[5] + (b[5] - a[5]) * Math.min(1, u);
      const flags = (u < 0.5 ? a : b)[6] | 0;

      const ag = this._ensureBody(peer, x, y, z, yaw + Math.PI);
      if (!ag.alive) continue;

      if (dt > 0) {
        const sp = Math.hypot(x - peer.px, z - peer.pz) / dt;
        peer.speed += (Math.min(9, sp) - peer.speed) * Math.min(1, dt * 12);
      }
      peer.px = x;
      peer.pz = z;

      ag.position.set(x, y, z);
      ag.yaw = yaw + Math.PI;
      ag.speed = peer.speed;
      ag.crouch = (flags & (F_CROUCH | F_PRONE)) !== 0;
      ag.aimWeight = flags & F_SPRINT ? 0.15 : 1;
      const eyeH = ag.crouch ? 1.05 : 1.6;
      const cp = Math.cos(pitch);
      ag.aimTarget.set(
        x - Math.sin(yaw) * cp * 30,
        y + eyeH + Math.sin(pitch) * 30,
        z - Math.cos(yaw) * cp * 30
      );
      ag.lastKnown.copy(ag.aimTarget);
      ag.lastKnownAge = 0;
      ag.hasTarget = true;
    }
  }

  /* ==================================================================== */
  /* warm-up squads                                                       */
  /* ==================================================================== */

  _syncBots() {
    let others = 0;
    for (const p of this.peers.values()) if (!p.loading) others++;
    const want = others === 0 && this.phase === 'live';
    if (want === this.bots) return;
    this.bots = want;
    if (want) {
      try {
        this.ai.populate();
      } catch (err) {
        console.warn('[net] warm-up squads unavailable', err);
      }
    } else {
      this.ai.clearBots();
      this.ui.banner.show('Player joined', 'Free for all is live', 2.6);
    }
  }

  /* ==================================================================== */
  /* hud feeds                                                            */
  /* ==================================================================== */

  _board(winner) {
    const rows = [{ id: this.me, name: this.myName ?? 'You', k: this.myKills, d: this.myDeaths, me: true }];
    for (const p of this.peers.values()) rows.push({ id: p.id, name: p.name, k: p.k, d: p.d, me: false });
    rows.sort((a, b) => b.k - a.k || a.d - b.d || (a.name < b.name ? -1 : 1));
    this.hud.setBoard(rows, this.limit, winner);
  }

  _radar() {
    const out = this._radarList;
    out.length = 0;
    const now = performance.now();
    for (const p of this.peers.values()) {
      const a = p.agent;
      if (!a?.alive || now - p.firedAt > 2200) continue;
      out.push(a);
    }
    if (this.bots) for (const a of this.ai.agents) if (!a.puppet && a.alive) out.push(a);
    return out;
  }

  /** A rival's name shows only when the crosshair is on them, or they are close. */
  _nametags() {
    const cam = this.ctx.camera;
    const w = this.ctx.canvas.clientWidth || innerWidth;
    const h = this.ctx.canvas.clientHeight || innerHeight;
    const cp = cam.position;
    cam.getWorldDirection(this._dir);
    for (const p of this.peers.values()) {
      const a = p.agent;
      let show = false;
      if (a?.alive && this.phase === 'live') {
        const hx = a.position.x, hy = a.position.y + (a.crouch ? 1.45 : 2.02), hz = a.position.z;
        const dx = hx - cp.x, dy = hy - cp.y, dz = hz - cp.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        const dot = (dx * this._dir.x + dy * this._dir.y + dz * this._dir.z) / dist;
        if (dist < 70 && (dot > 0.9925 || (dist < 7 && dot > 0.5))) {
          this._v.set(hx, hy - 0.3, hz);
          if (this.phys.lineOfSight(cp, this._v, this.phys.MASK.SIGHT)) {
            this._proj.set(hx, hy, hz).project(cam);
            if (this._proj.z < 1) {
              show = true;
              p.tag.style.transform =
                `translate(-50%,-100%) translate(${((this._proj.x + 1) * 0.5 * w).toFixed(1)}px,` +
                `${((1 - this._proj.y) * 0.5 * h).toFixed(1)}px)`;
            }
          }
        }
      }
      if (p.tagOn !== show) {
        p.tagOn = show;
        p.tag.style.display = show ? '' : 'none';
      }
    }
  }

  dispose() {
    window.removeEventListener('message', this._onMessage);
    for (const off of this._off) off?.();
    for (const id of [...this.peers.keys()]) this._dropPeer(id);
    this.hud.dispose();
    this.ai.onPuppetDamage = null;
  }
}

function r2(v) {
  return Math.round(v * 100) / 100;
}
function r3(v) {
  return Math.round(v * 1000) / 1000;
}
function lerpAngle(a, b, u) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  return a + d * u;
}
