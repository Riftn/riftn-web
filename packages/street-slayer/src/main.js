/**
 * Street Slayer: boot, screens, the loop, and the links to the arcade around it
 * (run reports, the exit, and online co-op through the host page).
 */
import { ART, drawFrame, drawFrameBox, frameSize, loadArt } from './assets.js';
import { frameAt } from './anim.js';
import { Sound } from './audio.js';
import { Fx, SLOT_COLOURS } from './fx.js';
import { Input, touchLayout } from './input.js';
import { Net } from './net.js';
import { ORIGINALS } from './originals.js';
import { Renderer, roundRect } from './render.js';
import { Mirror, adopt, encode, viewOf } from './snap.js';
import { FIGHTERS, PLAYER, STREET } from './tuning.js';
import { World } from './world.js';

const SOURCE = 'street-slayer';
const STEP = 1 / 60;
const SNAP_EVERY = 1 / 30;

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sound = new Sound();
const input = new Input(canvas);
const net = new Net();
let fx = new Fx(sound);

const state = {
  scene: 'boot', // boot | title | select | play | results
  pick: 0,
  picked: false,
  world: null,
  mirror: null,
  lastSnap: null,
  paused: false,
  pauseIdx: 0,
  resultIdx: 0,
  titleT: 0,
  sceneT: 0,
  acc: 0,
  snapT: 0,
  seq: 0,
  netEvents: [],
  remote: {}, // owner -> { m, e }
  best: {}, // slot -> best combo
  runId: 0,
  myOwner: 'me',
  myName: 'P1',
  inT: 0,
  lastSent: -1,
  pendingE: 0,
};

// ------------------------------------------------------------------ run bridge

const run = { on: false, best: 0, reported: 0, life: 0 };
function post(type) {
  if (window.parent === window && !window.ReactNativeWebView) return;
  window.parent.postMessage({ source: SOURCE, type, progress: run.best, life: run.life }, '*');
}
function runStart() {
  run.on = true;
  run.best = 0;
  run.reported = 0;
  run.life = PLAYER.life;
  post('run-start');
}
function runTick(progress, life) {
  if (!run.on) return;
  run.life = Math.max(0, Math.round(life));
  if (progress > run.best) run.best = Math.min(1000, progress);
  if (run.best - run.reported >= 100) {
    run.reported = run.best;
    post('run-progress');
  }
}
function runEnd() {
  if (!run.on) return;
  run.on = false;
  post('run-end');
}
window.DEHUB_END_RUN = runEnd;
if (new URLSearchParams(location.search).get('test') === '1') window.__slayer = state;
addEventListener('pagehide', runEnd);

function exitGame() {
  runEnd();
  window.parent.postMessage({ source: SOURCE, type: 'exit' }, '*');
}

(function exitChip() {
  if (window.parent === window) return;
  const chip = document.createElement('button');
  chip.id = 'dehub-exit';
  chip.type = 'button';
  chip.textContent = 'Exit';
  chip.setAttribute('aria-label', 'Leave Street Slayer and return to the arcade');
  chip.addEventListener('click', exitGame);
  document.body.appendChild(chip);
})();

// ------------------------------------------------------------------ boot

async function boot() {
  const bar = document.getElementById('boot-bar');
  await loadArt((k) => {
    if (bar) bar.style.width = `${Math.round(k * 100)}%`;
  });
  renderer.resize();
  renderer.bake();
  const bootEl = document.getElementById('boot');
  if (bootEl) {
    bootEl.classList.add('is-done');
    setTimeout(() => bootEl.remove(), 400);
  }
  state.scene = 'title';
  state.sceneT = 0;
  input.onFirst = () => sound.unlock();
  if (net.online) net.send('ready', {});
  requestAnimationFrame(frame);
}

addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.scene === 'play' && !net.online) state.paused = true;
  if (sound.ctx) {
    if (document.hidden) sound.ctx.suspend().catch(() => {});
    else sound.ctx.resume().catch(() => {});
  }
});

// ------------------------------------------------------------------ network

net.on('welcome', (d) => {
  state.myOwner = net.me;
  const mine = (d.players || []).find((p) => p.id === net.me);
  if (mine?.name) state.myName = mine.name;
  if (state.scene === 'play' && net.role === 'guest' && state.picked) net.send('hi', { c: state.pick });
});
net.on('hi', (d) => {
  if (net.role !== 'host' || !state.world) return;
  if (state.world.players.some((p) => p.owner === d.from)) return;
  const peer = net.peers.get(d.from);
  state.world.addPlayer({ owner: d.from, c: d.d?.c ?? 0, name: peer?.name || 'Partner' });
});
net.on('in', (d) => {
  if (net.role !== 'host') return;
  const prev = state.remote[d.from];
  state.remote[d.from] = { m: d.d?.m | 0, e: (prev?.e | 0) | (d.d?.e | 0) };
});
net.on('s', (d) => {
  if (net.role !== 'guest') return;
  state.lastSnap = d.d;
  if (!state.mirror) state.mirror = new Mirror();
  const v = state.mirror.push(d.d, performance.now() / 1000);
  const mySlot = v.players.find((p) => p.owner === net.me)?.slot ?? 1;
  for (const ev of d.d.ev || []) {
    fx.event(ev, v.camX, mySlot);
    if (ev.t === 'hit') state.best[ev.slot] = Math.max(state.best[ev.slot] || 0, ev.combo || 0);
  }
  const me = v.players.find((p) => p.owner === net.me);
  if (me) runTick(Math.round((v.camX / (STREET.width - STREET.view)) * 1000), me.life);
  if ((v.phase === 'clear' || v.phase === 'over') && state.scene === 'play') toResults(v.phase);
  if (v.phase === 'play' && state.scene === 'results') {
    // The host started the street again.
    fx = new Fx(sound);
    state.best = {};
    setScene('play');
    runStart();
  }
});
net.on('left', (d) => {
  if (net.role === 'host' && state.world) {
    // Either the partner left, or the host did and this seat took over.
    if (state.world.players.some((p) => p.owner === d.id)) state.world.removePlayer(d.id);
    else if (!state.world.players.some((p) => p.owner === net.me) && state.picked) state.world.addPlayer({ owner: net.me, c: state.pick, name: state.myName });
  } else if (net.role === 'host' && !state.world && state.scene !== 'title' && state.scene !== 'select') {
    // Promoted: carry on from the last picture the old host sent.
    if (state.lastSnap) {
      state.world = adopt(state.lastSnap, net.seed + 7, net.me, state.myName);
      state.mirror = null;
      fx.note('Your partner left. Keep fighting!', 3);
    }
  }
  if (net.role === 'host' && state.world && !state.mirror) fx.note('Your partner left', 2.4);
});
net.on('join', (d) => {
  fx.note(`${d.name || 'A partner'} is joining`, 2.4);
});
net.on('closed', (d) => {
  fx.note(d.reason || 'Disconnected', 4);
});

// ------------------------------------------------------------------ scenes

function setScene(s) {
  state.scene = s;
  state.sceneT = 0;
  input.pressed = 0;
}

function startFight() {
  fx = new Fx(sound);
  state.best = {};
  state.paused = false;
  const role = net.role;
  if (role === 'guest') {
    state.world = null;
    state.mirror = state.mirror || new Mirror();
    net.send('hi', { c: state.pick });
  } else {
    const players = 1 + [...net.peers.values()].filter((p) => p.c != null).length;
    state.world = new World({ seed: net.seed + state.runId * 101, players });
    state.world.addPlayer({ owner: role === 'solo' ? 'me' : net.me, c: state.pick, name: state.myName });
    for (const [id, p] of net.peers) if (p.c != null) state.world.addPlayer({ owner: id, c: p.c, name: p.name });
    state.myOwner = role === 'solo' ? 'me' : net.me;
  }
  state.runId++;
  sound.startMusic();
  setScene('play');
  runStart();
}

function toResults(phase) {
  state.resultPhase = phase;
  state.resultIdx = 0;
  setScene('results');
  runEnd();
}

// ------------------------------------------------------------------ loop

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  state.sceneT += dt;
  input.layout = input.touchMode ? touchLayout(renderer.cssW, renderer.cssH) : null;

  const menu = input.takeMenu();
  const taps = input.takeTaps();
  if (state.scene === 'title') title(menu, taps, dt);
  else if (state.scene === 'select') select(menu, taps, dt);
  else if (state.scene === 'play') play(menu, taps, dt);
  else if (state.scene === 'results') results(menu, taps, dt);
  requestAnimationFrame(frame);
}

function emptyView(camX) {
  return { camX, players: [], enemies: [], shots: [], pickups: [], time: 0, phase: 'play' };
}

function hudInfo(view) {
  const me = view.players.find((p) => p.owner === (net.role === 'solo' ? 'me' : net.me));
  let waiting = '';
  if (net.online && net.role === 'host' && view.players.length < 2) {
    waiting = net.code ? `Waiting for a partner · room ${net.code}` : 'Waiting for a partner';
  }
  return { mySlot: me?.slot ?? 0, players: view.players.length, waiting, touch: input.touchMode };
}

function play(menu, taps, dt) {
  const role = net.role;
  if (menu.includes('pause')) {
    state.paused = !state.paused;
    state.pauseIdx = 0;
    sound.duck(state.paused);
  }

  let view;
  if (role === 'guest') {
    const inp = input.take();
    state.pendingE |= inp.e;
    state.inT += dt;
    if (!state.paused && (inp.m !== state.lastSent || state.pendingE || state.inT > 0.1)) {
      net.send('in', { m: state.paused ? 0 : inp.m, e: state.paused ? 0 : state.pendingE });
      state.lastSent = inp.m;
      state.pendingE = 0;
      state.inT = 0;
    }
    view = state.mirror?.view(performance.now() / 1000, net.me) || null;
  } else if (state.world) {
    const w = state.world;
    const local = input.take();
    if (state.paused && !net.online) {
      // Frozen. Presses made on the pause menu do not leak into the fight.
    } else {
      state.acc += dt;
      let steps = 0;
      let first = true;
      while (state.acc >= STEP && steps < 5) {
        const inputs = { ...state.remote };
        inputs[state.myOwner] = state.paused ? { m: 0, e: 0 } : { m: local.m, e: first ? local.e : 0 };
        w.step(STEP, inputs);
        for (const k of Object.keys(state.remote)) state.remote[k] = { m: state.remote[k].m, e: 0 };
        first = false;
        const mySlot = w.players.find((p) => p.owner === state.myOwner)?.slot ?? 0;
        for (const ev of w.events) {
          fx.event(ev, w.camX, mySlot);
          if (ev.t === 'hit') state.best[ev.slot] = Math.max(state.best[ev.slot] || 0, ev.combo || 0);
        }
        if (net.online) state.netEvents.push(...w.events.filter((e) => e.t !== 'sfx' || e.s !== 'whoosh' || Math.random() < 0.5));
        w.events.length = 0;
        state.acc -= STEP;
        steps++;
      }
      if (steps === 5) state.acc = 0;
    }
    if (net.online && net.peers.size) {
      state.snapT += dt;
      if (state.snapT >= SNAP_EVERY) {
        state.snapT = 0;
        net.send('s', encode(w, ++state.seq, state.netEvents.splice(0, 60)));
      }
    } else state.netEvents.length = 0;
    view = viewOf(w);
    const me = w.players.find((p) => p.owner === state.myOwner);
    if (me) runTick(w.progress(), me.life);
    if (w.phase !== 'play' && state.sceneT > 0.3 && !state.endT) state.endT = 0.001;
    if (state.endT) {
      state.endT += dt;
      if (state.endT > (w.phase === 'clear' ? 3.2 : 2.4)) {
        state.endT = 0;
        if (net.online && net.peers.size) net.send('s', encode(w, ++state.seq, state.netEvents.splice(0)));
        toResults(w.phase);
      }
    }
  }

  fx.update(dt);
  if (view) {
    fx.spawnConfetti(view.camX, STREET.view);
    renderer.draw(view, fx, hudInfo(view), dt);
  } else {
    renderer.draw(emptyView(0), fx, { mySlot: 1, players: 0 }, dt);
    overlayText(net.closed || 'Joining your partner…', 'They are picking a fighter');
  }
  drawTouch(view);
  if (state.paused) pauseMenu(menu, taps);
}

// ------------------------------------------------------------------ screens

function screenCtx() {
  const ctx = renderer.ctx;
  ctx.setTransform(renderer.scale, 0, 0, renderer.scale, renderer.offX, renderer.offY);
  return ctx;
}

function toLogical(t) {
  const k = renderer.cssToPx;
  return { x: (t.x * k - renderer.offX) / renderer.scale, y: (t.y * k - renderer.offY) / renderer.scale };
}

function overlayText(big, small) {
  const ctx = screenCtx();
  const W = renderer.viewW;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, 480);
  renderer.textOutlined(ctx, big, W / 2, 220, 28, '#ffffff', 'center');
  if (small) renderer.textOutlined(ctx, small, W / 2, 258, 14, '#a1a1aa', 'center', 700);
}

function button(ctx, x, y, w, h, label, on) {
  ctx.save();
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 10);
  ctx.fillStyle = on ? '#ffffff' : 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = on ? '#000000' : '#ffffff';
  ctx.font = '700 15px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 1);
  ctx.restore();
  return { x: x - w / 2, y: y - h / 2, w, h };
}

const hit = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

function title(menu, taps, dt) {
  state.titleT += dt;
  const cam = 200 + ((state.titleT * 22) % 3000);
  fx.update(dt);
  renderer.draw(emptyView(cam), fx, { mySlot: 0, players: 0 }, dt);
  const ctx = screenCtx();
  const W = renderer.viewW;
  const g = ctx.createLinearGradient(0, 0, 0, 480);
  g.addColorStop(0, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 480);
  const img = ART.wordmark;
  if (img) {
    const w = Math.min(460, W * 0.62);
    const h = (img.height / img.width) * w;
    const bob = Math.sin(state.titleT * 2) * 4;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.25 + Math.sin(state.titleT * 3) * 0.1;
    ctx.drawImage(img, W / 2 - w / 2 - 4, 150 - h / 2 + bob, w + 8, h + 8);
    ctx.restore();
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, W / 2 - w / 2, 150 - h / 2 + bob, w, h);
    ctx.restore();
  }
  // Whose game it is, over its name and clear of the Exit chip.
  ctx.save();
  ctx.translate(W / 2 - 50, 44);
  ctx.scale(100 / 660, 100 / 660);
  ctx.fillStyle = '#fff';
  ctx.fill(ORIGINALS, 'evenodd');
  ctx.restore();
  // The four of them, lined up under the logo.
  const names = ['stopped_00', 'stopped_01', 'stopped_02', 'stopped_03'];
  names.forEach((n, i) => {
    const x = W / 2 + (i - 1.5) * 110;
    drawFrame(ctx, 'fighter', n, frameAt('fighter', n, state.titleT + i * 0.3), x, 360, i >= 2, { scale: 1.15 });
  });
  const blink = Math.floor(state.titleT * 2) % 2 === 0;
  const mode = net.online ? (net.code ? `ONLINE CO-OP · ROOM ${net.code}` : 'ONLINE CO-OP') : 'SOLO';
  renderer.textOutlined(ctx, mode, W / 2, 252, 14, '#5fd3ff', 'center');
  if (blink) renderer.textOutlined(ctx, input.touchMode ? 'TAP TO START' : 'PRESS ANY BUTTON', W / 2, 420, 22, '#ffffff', 'center');
  if (!input.touchMode) {
    renderer.textOutlined(ctx, 'MOVE: ARROWS/WASD · PUNCH: J/X · KICK: K/C · POWER: L/V · JUMP: SPACE/Z · SPECIAL: I/B', W / 2, 456, 10, '#a1a1aa', 'center', 700);
  }
  if ((menu.length && !menu.includes('pause')) || taps.length || input.pressed) {
    if (state.titleT > 0.4) {
      sound.unlock();
      sound.play('ok');
      state.picked = false;
      setScene('select');
    }
  }
  drawTouch(null);
}

let cardBoxes = [];
function select(menu, taps, dt) {
  state.titleT += dt;
  fx.update(dt);
  renderer.draw(emptyView(1200 + Math.sin(state.titleT * 0.2) * 300), fx, { mySlot: 0, players: 0 }, dt);
  const ctx = screenCtx();
  const W = renderer.viewW;
  ctx.fillStyle = 'rgba(4,2,16,0.72)';
  ctx.fillRect(0, 0, W, 480);
  renderer.textOutlined(ctx, 'CHOOSE YOUR FIGHTER', W / 2, 42, 28, '#ffffff', 'center');
  if (state.picked) {
    for (const t of taps) void t;
    renderer.textOutlined(ctx, 'Waiting for your partner…', W / 2, 452, 14, '#a1a1aa', 'center', 700);
  }

  for (const m of menu) {
    if (state.picked) break;
    if (m === 'left') {
      state.pick = (state.pick + 3) % 4;
      sound.play('select', { vol: 0.6 });
    } else if (m === 'right') {
      state.pick = (state.pick + 1) % 4;
      sound.play('select', { vol: 0.6 });
    } else if (m === 'ok') confirm();
    else if (m === 'back' || m === 'pause') setScene('title');
  }
  input.pressed = 0;

  const size = frameSize('portrait', 'image_of_characters', 0);
  const cardH = Math.min(340, 480 - 140);
  const cardW = (size.w / size.h) * cardH;
  const gap = Math.min(18, (W - cardW * 4) / 5);
  const total = cardW * 4 + gap * 3;
  cardBoxes = [];
  for (let i = 0; i < 4; i++) {
    const on = i === state.pick;
    const x = W / 2 - total / 2 + i * (cardW + gap);
    const lift = on ? -10 - Math.sin(state.titleT * 4) * 2 : 0;
    const y = 76 + lift;
    ctx.save();
    if (on) {
      ctx.shadowColor = FIGHTERS[i].color;
      ctx.shadowBlur = 24;
    }
    ctx.fillStyle = '#000';
    ctx.fillRect(x - 2, y - 2, cardW + 4, cardH + 4);
    ctx.restore();
    drawFrameBox(ctx, 'portrait', 'image_of_characters', i, x, y, cardW, cardH, on ? 1 : 0.5);
    if (on) drawFrameBox(ctx, 'portrait', 'character_selector', Math.floor(state.titleT * 12) % 6, x, y, cardW, cardH, 1);
    // The fighter, standing in the grid under the portrait.
    {
      const stand = `stopped_0${i}`;
      const t = state.titleT + i * 0.3;
      const fr = frameAt('fighter', stand, t);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 4, y + cardH * 0.6, cardW - 8, cardH * 0.38);
      ctx.clip();
      drawFrame(ctx, 'fighter', stand, fr, x + cardW / 2, y + cardH * 0.955, false, { scale: (cardH * 0.33) / 104, alpha: on ? 1 : 0.45 });
      ctx.restore();
    }
    // The partner's choice, when there is one.
    for (const [, p] of net.peers) {
      if (p.c === i) renderer.textOutlined(ctx, (p.name || 'P2').toUpperCase().slice(0, 10), x + cardW / 2, y + cardH + 14, 11, SLOT_COLOURS[1], 'center');
    }
    cardBoxes.push({ x, y, w: cardW, h: cardH, i });
  }
  if (!state.picked) {
    renderer.textOutlined(ctx, input.touchMode ? 'TAP A FIGHTER, TAP AGAIN TO FIGHT' : '← → TO CHOOSE · PUNCH OR ENTER TO FIGHT', W / 2, 452, 13, '#ffd54a', 'center');
  }
  for (const t of taps) {
    if (state.picked) break;
    const p = toLogical(t);
    const box = cardBoxes.find((b) => hit(b, p));
    if (!box) continue;
    if (box.i === state.pick) confirm();
    else {
      state.pick = box.i;
      sound.play('select', { vol: 0.6 });
    }
  }
  drawTouch(null);
}

function confirm() {
  sound.play('ok');
  sound.play('special', { vol: 0.4 });
  state.picked = true;
  startFight();
}

let pauseBoxes = [];
function pauseMenu(menu, taps) {
  const ctx = screenCtx();
  const W = renderer.viewW;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, W, 480);
  renderer.textOutlined(ctx, 'PAUSED', W / 2, 140, 40, '#ffffff', 'center');
  if (net.online) renderer.textOutlined(ctx, 'The fight goes on for your partner', W / 2, 176, 13, '#a1a1aa', 'center', 700);
  const items = ['Resume', 'Exit to arcade'];
  for (const m of menu) {
    if (m === 'up' || m === 'down') state.pauseIdx = (state.pauseIdx + 1) % items.length;
    if (m === 'ok') pauseDo(state.pauseIdx);
  }
  pauseBoxes = items.map((label, i) => button(ctx, W / 2, 230 + i * 56, 240, 42, label, i === state.pauseIdx));
  if (!input.touchMode) renderer.textOutlined(ctx, 'Double tap a direction to run · walk into a dazed enemy to grab', W / 2, 360, 11, '#a1a1aa', 'center', 700);
  for (const t of taps) {
    const p = toLogical(t);
    const i = pauseBoxes.findIndex((b) => hit(b, p));
    if (i >= 0) pauseDo(i);
  }
}

function pauseDo(i) {
  if (i === 0) {
    state.paused = false;
    sound.duck(false);
  } else exitGame();
}

let resultBoxes = [];
function results(menu, taps, dt) {
  fx.update(dt);
  const view = state.world ? viewOf(state.world) : state.mirror?.view(performance.now() / 1000, net.me);
  if (view) renderer.draw(view, fx, hudInfo(view), dt);
  const ctx = screenCtx();
  const W = renderer.viewW;
  const k = Math.min(1, state.sceneT * 3);
  ctx.fillStyle = `rgba(2,0,12,${0.72 * k})`;
  ctx.fillRect(0, 0, W, 480);
  const won = state.resultPhase === 'clear';
  renderer.textOutlined(ctx, won ? 'STREET CLEARED' : 'K.O.', W / 2, 92, won ? 44 : 64, won ? '#ffd54a' : '#ff4d4d', 'center');
  const ps = (view?.players || []).slice().sort((a, b) => a.slot - b.slot);
  const rowW = Math.min(520, W - 60);
  ps.forEach((p, i) => {
    const y = 160 + i * 64;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, W / 2 - rowW / 2, y - 26, rowW, 52, 12);
    ctx.fill();
    ctx.restore();
    drawFrameBox(ctx, 'face', 'face_of_the_character', p.c, W / 2 - rowW / 2 + 10, y - 20, 40, 40);
    const name = ps.length > 1 ? p.name : FIGHTERS[p.c].name;
    renderer.textOutlined(ctx, (name || '').toUpperCase().slice(0, 14), W / 2 - rowW / 2 + 62, y - 7, 16, SLOT_COLOURS[p.slot]);
    renderer.textOutlined(ctx, `${p.kos || 0} KOs · best combo ${state.best[p.slot] || 0}`, W / 2 - rowW / 2 + 62, y + 12, 11, '#d4d4d8', 'left', 700);
    renderer.textOutlined(ctx, String(p.score || 0), W / 2 + rowW / 2 - 14, y, 22, '#ffffff', 'right');
  });
  const canRestart = net.role !== 'guest';
  const items = canRestart ? ['Play again', 'Exit'] : ['Exit'];
  const by = 160 + Math.max(1, ps.length) * 64 + 40;
  if (state.sceneT > 0.6) {
    for (const m of menu) {
      if (m === 'left' || m === 'right' || m === 'up' || m === 'down') state.resultIdx = (state.resultIdx + 1) % items.length;
      if (m === 'ok') resultDo(items[state.resultIdx]);
    }
    resultBoxes = items.map((label, i) => button(ctx, W / 2 + (i - (items.length - 1) / 2) * 190, by, 170, 42, label, i === state.resultIdx));
    if (!canRestart) renderer.textOutlined(ctx, 'Your partner can start the street again', W / 2, by + 44, 12, '#a1a1aa', 'center', 700);
    for (const t of taps) {
      const p = toLogical(t);
      const i = resultBoxes.findIndex((b) => hit(b, p));
      if (i >= 0) resultDo(items[i]);
    }
  }
}

function resultDo(label) {
  if (label === 'Exit') exitGame();
  else {
    sound.play('ok');
    startFight();
  }
}

// ------------------------------------------------------------------ touch

function drawTouch(view) {
  if (!input.touchMode || !input.layout) return;
  const L = input.layout;
  const ctx = renderer.ctx;
  const k = renderer.cssToPx;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const inPlay = state.scene === 'play' && !state.paused;
  if (!inPlay) return;
  const me = view?.players.find((p) => p.owner === (net.role === 'solo' ? 'me' : net.me));
  const ready = me && me.meter >= PLAYER.specialCost;
  for (const b of L.buttons) {
    const down = [...input.touches.values()].some((r) => r.btn === b);
    let a = down ? 0.95 : 0.5;
    if (b.id === 'special' && !ready) a = 0.22;
    const s = down ? 0.9 : 1;
    const size = b.r * 2 * s;
    if (b.id === 'special' && ready) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.4 + Math.sin(performance.now() / 120) * 0.2;
      ctx.fillStyle = '#ff6a3d';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawFrameBox(ctx, 'buttons', 'touch_buttons', b.frame, b.x - size / 2, b.y - size / 2, size, size, a);
  }
  const st = input.stick;
  const base = st ? { x: st.ox, y: st.oy } : { x: L.stickR * 1.5 + 12, y: renderer.cssH - L.stickR * 1.5 - 12 };
  ctx.save();
  ctx.globalAlpha = st ? 0.55 : 0.28;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(base.x, base.y, L.stickR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  let kx = base.x;
  let ky = base.y;
  if (st) {
    const dx = st.x - st.ox;
    const dy = st.y - st.oy;
    const d = Math.hypot(dx, dy) || 1;
    const m = Math.min(d, L.stickR);
    kx += (dx / d) * m;
    ky += (dy / d) * m;
  }
  ctx.globalAlpha = st ? 0.85 : 0.4;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(kx, ky, L.stickR * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

boot();
