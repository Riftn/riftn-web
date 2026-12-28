import { Engine } from './core/engine.js';
import { createConfig, QUALITY_PRESETS } from './core/config.js';

import { RenderSystem } from './render/index.js';
import { MaterialSystem } from './materials/index.js';
import { SkySystem } from './sky/index.js';
import { WorldSystem } from './world/index.js';
import { PhysicsSystem } from './physics/index.js';
import { PlayerSystem } from './player/index.js';
import { WeaponSystem } from './weapons/index.js';
import { FxSystem } from './fx/index.js';
import { AiSystem } from './ai/index.js';
import { UiSystem } from './ui/index.js';
import { AudioSystem } from './audio/index.js';
import { NetSystem } from './net/index.js';
import { GAME_NAME } from './core/brand.js';
import { GameSystem } from './game/index.js';
import { MOOD_ORDER } from './sky/index.js';

document.title = GAME_NAME;

import { installShotApi } from './dev/shots.js';
import { warm } from './core/warm.js';

const params = new URLSearchParams(location.search);
const capture = params.get('capture') === '1';
// Deterministic shutter for the pixel gate: the engine does not schedule its own
// frames, the driver advances exactly N of them through window.__PUMP__. Opt-in,
// because tools that measure real frame pacing need the loop to
// free-run. See the long comment in src/dev/shots.js.
const lockstep = capture && params.get('lockstep') === '1';

// `mp=1` is set by a host page that has already put this player in a room; the
// room's seed arrives with it so every player bakes the same level.
const multiplayer = params.get('mp') === '1' && !capture;
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);

// Everyone in a room has the same seed, so they all get the same sky. A solo run
// picks its own when a mode starts. `?mood=` overrides both.
const moodParam = params.get('mood');
const mood = MOOD_ORDER.includes(moodParam)
  ? moodParam
  : multiplayer && Number.isFinite(seedParam)
    ? MOOD_ORDER[(seedParam >>> 0) % MOOD_ORDER.length]
    : 'gold';

// `phone` is the low tier with a shorter, cheaper shadow range. It keeps the
// name `low` so everything keyed on the tier name (texture size, shader taps,
// the pause menu) treats it as low. An unknown name must not reach the engine.
const asked = params.get('q') ?? 'ultra';
const tier = asked === 'phone' || QUALITY_PRESETS[asked] ? asked : 'medium';

const config = createConfig({
  quality: tier === 'phone' ? 'low' : tier,
  deterministic: capture,
  multiplayer,
  seed: multiplayer && Number.isFinite(seedParam) ? seedParam : undefined,
  mood,
  tier,
});

if (tier === 'phone') Object.assign(config.q, QUALITY_PRESETS.phone);

// `qx=key:value,key:value` overrides single preset fields, for tuning a tier on
// a real device without a rebuild: `?q=low&qx=renderScale:0.5,bloom:false`.
const TUNABLE = new Set(['dynamicScale', 'minDynamicScale', 'dynamicMaxMs']);
for (const pair of (params.get('qx') ?? '').split(',')) {
  const [k, v] = pair.split(':');
  if (!k || v === undefined || !(k in config.q || TUNABLE.has(k))) continue;
  config.q[k] = v === 'true' ? true : v === 'false' ? false : Number(v);
}

const canvas = document.getElementById('game');

const engine = new Engine({ canvas, config });

// Registration order is irrelevant — Registry topo-sorts on static deps.
// `skip=ai,audio` leaves systems out of a capture run that doesn't need them.
const skip = new Set(capture ? (params.get('skip') ?? '').split(',') : []);
for (const System of [
  RenderSystem,
  MaterialSystem,
  SkySystem,
  WorldSystem,
  PhysicsSystem,
  PlayerSystem,
  WeaponSystem,
  FxSystem,
  AiSystem,
  UiSystem,
  AudioSystem,
  GameSystem,
]) {
  if (!skip.has(System.id)) engine.add(System);
}
if (multiplayer) engine.add(NetSystem);

try {
  await engine.init();
} catch (err) {
  console.error('[boot] init failed', err);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="position:fixed;inset:0;padding:2rem;color:#f66;background:#000;
       font:12px/1.5 ui-monospace,monospace;overflow:auto;z-index:9999;white-space:pre-wrap">
BOOT FAILURE\n\n${err.stack ?? err.message}</pre>`
  );
  throw err;
}

const shotApi = installShotApi(engine, { capture, lockstep });

if (params.get('warm') !== '0') await warm(engine);

// The front page, or straight into a mode with `?mode=survival`.
if (!capture && !multiplayer) {
  const game = engine.registry.get('game');
  if (params.get('mode')) game.start(params.get('mode'));
  else game.toMenu();
}

engine.start();

// Capture harness handshake: only flag ready once a frame has actually landed.
//
// BOOT_FRAMES is deliberately a frame COUNT, not a rAF race. In lockstep mode the
// engine has no loop of its own, so we hand-pump exactly this many frames and only
// then raise __READY__; the shot is therefore always applied at engine frame 3, no
// matter how long boot (or pre-warm) took in wall-clock terms.
const BOOT_FRAMES = 3;
if (lockstep) {
  await shotApi.pump(BOOT_FRAMES);
  window.__READY__ = true;
} else {
  let warm = 0;
  const readyProbe = () => {
    if (++warm >= BOOT_FRAMES) {
      window.__READY__ = true;
      return;
    }
    requestAnimationFrame(readyProbe);
  };
  requestAnimationFrame(readyProbe);
}

window.__ENGINE__ = engine;

if (import.meta.hot) {
  import.meta.hot.dispose(() => engine.dispose());
}
