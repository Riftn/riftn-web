/* Chartopia in a headset.

   index.html owns the session itself (what the renderer turns off while you
   are in it, and what it puts back after). This file owns everything you DO
   once you are inside: how you move, how you turn, what you point at, the
   menu you open, your hands, and how the people in your lobby see you.

   Loaded only once the browser has said it can run immersive VR, so a phone
   or a laptop with no headset never downloads a byte of it.

   Works with three kinds of input, all through the same select events:
     · controllers (Quest, Pico, Index): sticks, trigger, X/Y/B for the menu
     · tracked hands (Quest hand tracking): point and pinch
     · look-and-pinch (Vision Pro): the pinch is a short-lived pointer
   Hands and look-and-pinch have no sticks, so everything that a stick does
   can also be done by pointing: pinch the floor to jump there, pinch a screen
   to walk up to it, pinch the floating Menu tab for the rest. */
import * as THREE from 'three';
import { EMOTES, emoteGlyph, emoteBubble } from './avatar.js';

const PREFS_KEY = 'chartopia.vr';
const DEFAULTS = { move: 'smooth', turn: 'snap30', tunnel: true, seated: false };
const SPEED = 2.4;              // m/s, a walking pace
const SMOOTH_TURN = 1.9;        // rad/s at full stick
const DEAD = 0.15;
const SEAT_LIFT = 0.45;         // a seated head sits ~45 cm lower than a standing one
const SLOTS = 4;                // 2 hands + 2 look-and-pinch pointers on Vision Pro
const REACH = 14;               // how far a pointer can pick the floor, metres
const SPAWN = { x: 0, z: 2.2, h: 0 };

// Panel art, in canvas pixels.
const W = 1024, H = 1090, PAD = 44, BTN_H = 84, GAP = 14;
const INK = '#eef3f7', MUTED = '#9eabb8', ACCENT = '#2fe88c', CYAN = '#38e0ff';
const FONT = '"Chakra Petch", system-ui, sans-serif';

function loadPrefs() {
  try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); }
  catch (e) { return Object.assign({}, DEFAULTS); }
}
/* Short counters everywhere people read them: 1.2K, never 1,200. */
function fmt(n) {
  n = Number(n) || 0;
  const a = Math.abs(n), cut = (v, s) => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '') + s;
  if (a >= 1e9) return cut(n / 1e9, 'B');
  if (a >= 1e6) return cut(n / 1e6, 'M');
  if (a >= 1e3) return cut(n / 1e3, 'K');
  return String(Math.round(n));
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function canvasPlane(cw, ch, widthM) {
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(widthM, widthM * ch / cw),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  mesh.renderOrder = 9000;
  mesh.frustumCulled = false;
  return { cv, c: cv.getContext('2d'), tex, mesh };
}

export function mountVR(T) {
  const { renderer, scene, camera } = T;
  const vr = T.vr, rig = vr.rig;
  const prefs = loadPrefs();
  const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {} };
  const online = () => T.online || null;

  const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const ray = new THREE.Raycaster();
  const Y = new THREE.Vector3(0, 1, 0);

  /* ------------------------------------------------------------ head pose */
  const head = { x: 0, y: 1.6, z: 0, h: 0, lx: 0, lz: 0, speed: 0 };
  /* Heading: 0 looks down -Z (at the wall), the same angle rig.rotation.y uses. */
  function readHead() {
    camera.updateMatrixWorld();
    tmpV.setFromMatrixPosition(camera.matrixWorld);
    const f = tmpV2.set(0, 0, -1).transformDirection(camera.matrixWorld);
    const was = { x: head.x, z: head.z };
    head.x = tmpV.x; head.y = tmpV.y; head.z = tmpV.z;
    if (f.x * f.x + f.z * f.z > 1e-6) head.h = Math.atan2(-f.x, -f.z);
    head.lx = camera.position.x; head.lz = camera.position.z;   // inside the rig
    return was;
  }
  /* Put the HEAD (not the rig's origin, which can be a metre away once
     someone has walked around their room) at x,z, looking along heading h. */
  function placeHead(x, z, h) {
    if (h !== undefined) rig.rotation.y += h - head.h;
    const off = tmpV.set(head.lx, 0, head.lz).applyAxisAngle(Y, rig.rotation.y);
    const p = { x, z };
    T.vrClamp(p);
    rig.position.x = p.x - off.x;
    rig.position.z = p.z - off.z;
    rig.updateMatrixWorld(true);
    if (h !== undefined) head.h = h;
    head.x = p.x; head.z = p.z;
  }
  /* Turn about the head, so a snap turn never swings you across the room. */
  function turnBy(d) {
    const px = head.x, pz = head.z;
    const dx = rig.position.x - px, dz = rig.position.z - pz;
    const c = Math.cos(d), s = Math.sin(d);
    rig.position.x = px + dx * c + dz * s;
    rig.position.z = pz - dx * s + dz * c;
    rig.rotation.y += d;
    head.h += d;
  }

  /* -------------------------------------------------- comfort: tunnel + blink
     Drawn straight in clip space, so it is glued to each eye with no lag and
     costs one quad. It narrows the view while the stick is moving you — the
     single most effective thing against motion sickness — and fades to black
     for a teleport so the jump never reads as the room lurching. */
  const tunnelMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uS: { value: 0 }, uB: { value: 0 } },
    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform float uS;uniform float uB;varying vec2 vP;void main(){' +
      'float r=length(vP*vec2(1.0,1.15));float inner=mix(1.25,0.5,uS);' +
      'float a=smoothstep(inner,inner+0.4,r)*uS;gl_FragColor=vec4(0.0,0.0,0.0,max(a,uB));}',
  });
  const tunnel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), tunnelMat);
  tunnel.frustumCulled = false;
  tunnel.renderOrder = 10000;
  tunnel.visible = false;
  const comfort = { s: 0, blink: 0, blinkDir: 0, after: null };
  function blinkThen(fn) {
    if (comfort.blinkDir) { fn(); return; }
    comfort.blinkDir = 1; comfort.after = fn;
  }

  /* ------------------------------------------------------- pointers + hands */
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const dotGeo = new THREE.CircleGeometry(0.012, 20);
  const ringGeo = new THREE.RingGeometry(0.26, 0.34, 40).rotateX(-Math.PI / 2);
  const discGeo = new THREE.CircleGeometry(0.26, 40).rotateX(-Math.PI / 2);
  const padGeo = new THREE.CapsuleGeometry(0.019, 0.075, 4, 10).rotateX(Math.PI / 2).translate(0, -0.01, 0.045);
  const padTip = new THREE.SphereGeometry(0.008, 10, 8).translate(0, -0.01, 0.005);
  const padMat = new THREE.MeshBasicMaterial({ color: 0x1b2530 });
  const padTipMat = new THREE.MeshBasicMaterial({ color: CYAN });

  const ptrs = [];
  for (let i = 0; i < SLOTS; i++) {
    const c = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    const hand = renderer.xr.getHand(i);
    const lineMat = new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5, depthTest: false });
    const line = new THREE.Line(lineGeo, lineMat);
    line.renderOrder = 9500;
    line.frustumCulled = false;
    c.add(line);
    const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
    dot.renderOrder = 9600;
    dot.visible = false;
    scene.add(dot);
    const pad = new THREE.Group();
    pad.add(new THREE.Mesh(padGeo, padMat), new THREE.Mesh(padTip, padTipMat));
    pad.visible = false;
    grip.add(pad);
    rig.add(c, grip, hand);
    const p = { i, c, grip, hand, line, dot, pad, src: null, down: null, aim: null, hit: null, btnHeld: {}, stickAim: false };
    c.addEventListener('connected', e => { p.src = e.data; });
    c.addEventListener('disconnected', () => { p.src = null; p.down = null; p.aim = null; });
    c.addEventListener('selectstart', () => onSelectStart(p));
    c.addEventListener('selectend', () => onSelectEnd(p));
    ptrs.push(p);
  }
  /* One draw call for every joint of every tracked hand. */
  const JOINTS = 25;
  const jointMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xd7e6ef, transparent: true, opacity: 0.92 }),
    SLOTS * JOINTS);
  jointMesh.frustumCulled = false;
  jointMesh.count = 0;
  rig.add(jointMesh);

  /* The teleport target: a ring and a soft disc on the floor. */
  const target = new THREE.Group();
  target.add(new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9, depthWrite: false })));
  target.add(new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.18, depthWrite: false })));
  target.position.y = 0.02;
  target.visible = false;
  scene.add(target);

  function pulse(p, k = 0.35, ms = 28) {
    try { p.src?.gamepad?.hapticActuators?.[0]?.pulse?.(k, ms); } catch (e) {}
  }

  /* ---------------------------------------------------------------- menu */
  const menu = canvasPlane(W, H, 0.74);
  menu.mesh.visible = false;
  menu.mesh.name = 'vrMenu';
  rig.add(menu.mesh);
  const tab = canvasPlane(256, 96, 0.2);
  tab.mesh.name = 'vrMenuTab';
  rig.add(tab.mesh);
  const tabState = { h: 0, placed: false, hover: false };

  let buttons = [];
  let hoverId = null, pressId = null, menuSig = '';

  function onlineState() {
    const o = online();
    if (!o) return { ready: false };
    const S = o.state;
    return { ready: true, connected: !!S.connected, lobby: S.lobby, people: S.people.size };
  }

  function paintTab() {
    const { c, cv } = tab;
    c.clearRect(0, 0, cv.width, cv.height);
    rr(c, 4, 4, 248, 88, 20);
    c.fillStyle = tabState.hover ? 'rgba(28,44,58,0.96)' : 'rgba(8,14,22,0.9)';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = tabState.hover ? CYAN : 'rgba(56,224,255,0.35)';
    c.stroke();
    // three bars, then the word
    c.fillStyle = INK;
    for (let i = 0; i < 3; i++) { rr(c, 40, 30 + i * 14, 36, 6, 3); c.fill(); }
    c.font = `600 38px ${FONT}`;
    c.textBaseline = 'middle';
    c.fillText('Menu', 96, 50);
    tab.tex.needsUpdate = true;
  }

  function paintMenu() {
    const { c } = menu;
    const st = onlineState();
    buttons = [];
    c.clearRect(0, 0, W, H);
    rr(c, 2, 2, W - 4, H - 4, 32);
    c.fillStyle = 'rgba(6,11,18,0.95)';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(56,224,255,0.22)';
    c.stroke();
    c.textBaseline = 'middle';

    let y = PAD;
    // header
    c.fillStyle = INK;
    c.font = `600 46px ${FONT}`;
    c.fillText('Chartopia VR', PAD, y + 32);
    addBtn('close', W - PAD - 190, y, 190, 64, 'Close');
    y += 64 + 26;

    const label = t => { c.fillStyle = MUTED; c.font = `500 26px ${FONT}`; c.fillText(t.toUpperCase(), PAD, y + 14); y += 28 + 12; };
    const row = (items, sel) => {
      const n = items.length, w = (W - PAD * 2 - GAP * (n - 1)) / n;
      items.forEach(([id, text], k) => addBtn(id, PAD + k * (w + GAP), y, w, BTN_H, text, sel === id));
      y += BTN_H + 24;
    };

    label('Online floor');
    if (!st.ready) {
      c.fillStyle = MUTED; c.font = `500 32px ${FONT}`;
      c.fillText('Getting the online floor ready…', PAD, y + BTN_H / 2);
      y += BTN_H + 24;
    } else if (st.lobby) {
      const w = 260;
      c.fillStyle = INK; c.font = `600 34px ${FONT}`;
      const name = String(st.lobby.name || 'Lobby');
      let shown = name;
      while (c.measureText(shown).width > W - PAD * 2 - w - 24 && shown.length > 4) shown = shown.slice(0, -2);
      if (shown !== name) shown = shown.slice(0, -1) + '…';
      c.fillText(shown, PAD, y + 26);
      c.fillStyle = MUTED; c.font = `500 28px ${FONT}`;
      c.fillText(`${fmt(st.people)} here · code ${st.lobby.code || ''}`, PAD, y + 62);
      addBtn('leave', W - PAD - w, y, w, BTN_H, 'Leave', false, true);
      y += BTN_H + 24;
    } else {
      row([['quick', 'Join people now']]);
    }

    label('Emotes');
    {
      const n = EMOTES.length, w = (W - PAD * 2 - GAP * (n - 1)) / n;
      EMOTES.forEach((e, k) => addBtn('emote:' + e, PAD + k * (w + GAP), y, w, BTN_H, emoteGlyph(e), false, false, true));
      y += BTN_H + 24;
    }
    label('Moving');
    row([['move:smooth', 'Stick + teleport'], ['move:teleport', 'Teleport only']], 'move:' + prefs.move);
    label('Turning');
    row([['turn:snap30', 'Snap 30°'], ['turn:snap45', 'Snap 45°'], ['turn:smooth', 'Smooth']], 'turn:' + prefs.turn);
    label('Comfort');
    {
      const w = (W - PAD * 2 - GAP) / 2;
      addBtn('tunnel', PAD, y, w, BTN_H, 'Tunnel view: ' + (prefs.tunnel ? 'On' : 'Off'), prefs.tunnel);
      addBtn('seated', PAD + w + GAP, y, w, BTN_H, 'Seated: ' + (prefs.seated ? 'On' : 'Off'), prefs.seated);
      y += BTN_H + 24;
    }
    row([['recentre', 'Recentre'], ['exit', 'Exit VR']]);

    // how to move, for whichever input is in your hands
    c.fillStyle = MUTED; c.font = `500 27px ${FONT}`;
    const hands = ptrs.some(p => p.src && (p.src.hand || p.src.targetRayMode === 'transient-pointer'));
    const lines = hands
      ? ['Pinch the floor to jump there. Pinch a screen', 'to walk up to it. Pinch Menu below you any time.']
      : ['Left stick walks, right stick turns. Point at the', 'floor and pull the trigger to jump. X or Y opens this.'];
    c.fillText(lines[0], PAD, y + 14);
    c.fillText(lines[1], PAD, y + 50);

    menu.tex.needsUpdate = true;
  }
  function addBtn(id, x, y, w, h, text, selected, danger, emoji) {
    const c = menu.c;
    const hot = hoverId === id, down = pressId === id;
    rr(c, x, y, w, h, 18);
    if (selected) c.fillStyle = down ? '#c9d6cf' : '#e0e9e4';
    else if (danger) c.fillStyle = down ? 'rgba(243,120,120,0.30)' : hot ? 'rgba(243,120,120,0.22)' : 'rgba(243,120,120,0.14)';
    else c.fillStyle = down ? 'rgba(255,255,255,0.20)' : hot ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.06)';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = hot ? 'rgba(56,224,255,0.85)' : selected ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0.12)';
    c.stroke();
    c.fillStyle = selected ? '#15221b' : danger ? '#ffd0d0' : INK;
    c.font = emoji ? `52px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif` : `600 33px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(text, x + w / 2, y + h / 2 + (emoji ? 3 : 1));
    c.textAlign = 'left';
    buttons.push({ id, x, y, w, h });
  }
  function buttonAt(uv) {
    if (!uv) return null;
    const px = uv.x * W, py = (1 - uv.y) * H;
    for (const b of buttons) if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) return b.id;
    return null;
  }

  function openMenu() {
    readHead();
    const d = 1.0;
    const fx = -Math.sin(head.h), fz = -Math.cos(head.h);
    const world = new THREE.Vector3(head.x + fx * d, head.y - 0.12, head.z + fz * d);
    rig.updateMatrixWorld(true);
    menu.mesh.position.copy(rig.worldToLocal(world));
    menu.mesh.rotation.set(0, head.h - rig.rotation.y, 0);
    menu.mesh.rotateX(-0.08);
    menuSig = '';
    paintMenu();
    menu.mesh.visible = true;
    tab.mesh.visible = false;
  }
  function closeMenu() {
    menu.mesh.visible = false;
    tab.mesh.visible = true;
    tabState.placed = false;
    hoverId = pressId = null;
  }
  function toggleMenu() { menu.mesh.visible ? closeMenu() : openMenu(); }

  function emoteLocal(e) {
    readHead();
    const b = emoteBubble(e);
    const fx = -Math.sin(head.h), fz = -Math.cos(head.h);
    // above the menu when it is open, so the panel never hides it
    const up = menu.mesh.visible ? 0.42 : 0.05;
    b.sprite.position.set(head.x + fx * 0.9, head.y + up, head.z + fz * 0.9);
    b.sprite.scale.multiplyScalar(0.55);
    scene.add(b.sprite);
    bubbles.push(b);
  }
  let bubbles = [];

  /* Toasts: the page's own toast line never reaches the headset, so the same
     words float just under your view for a few seconds. */
  const note = canvasPlane(1024, 112, 0.6);
  note.mesh.visible = false;
  rig.add(note.mesh);
  let noteT = 0;
  function toast(msg) {
    const { c, cv } = note;
    c.clearRect(0, 0, cv.width, cv.height);
    c.font = `600 40px ${FONT}`;
    let text = String(msg || '');
    while (c.measureText(text).width > cv.width - 96 && text.length > 6) text = text.slice(0, -2);
    if (text !== String(msg || '')) text = text.slice(0, -1) + '…';
    const w = Math.min(cv.width - 8, c.measureText(text).width + 96);
    const x = (cv.width - w) / 2;
    rr(c, x, 4, w, 104, 24);
    c.fillStyle = 'rgba(8,14,22,0.94)'; c.fill();
    c.lineWidth = 3; c.strokeStyle = 'rgba(47,232,140,0.5)'; c.stroke();
    c.fillStyle = INK; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.fillText(text, cv.width / 2, 58);
    c.textAlign = 'left';
    note.tex.needsUpdate = true;
    readHead();
    rig.updateMatrixWorld(true);
    const fx = -Math.sin(head.h), fz = -Math.cos(head.h);
    note.mesh.position.copy(rig.worldToLocal(tmpV.set(head.x + fx * 1.1, head.y - 0.32, head.z + fz * 1.1)));
    note.mesh.rotation.set(0, head.h - rig.rotation.y, 0);
    note.mesh.rotateX(-0.25);
    note.mesh.visible = true;
    noteT = 3.4;
  }

  function press(id, p) {
    pulse(p, 0.5, 35);
    if (id === 'close') return closeMenu();
    if (id === 'exit') { const s = renderer.xr.getSession(); if (s) s.end(); return; }
    if (id === 'recentre') { closeMenu(); return blinkThen(() => placeHead(SPAWN.x, SPAWN.z, SPAWN.h)); }
    if (id === 'quick') { online()?.quick?.(); return; }
    if (id === 'leave') { online()?.leave?.(); return; }
    if (id === 'tunnel') { prefs.tunnel = !prefs.tunnel; savePrefs(); return; }
    if (id === 'seated') { prefs.seated = !prefs.seated; savePrefs(); applySeat(); return; }
    if (id.startsWith('emote:')) {
      const e = id.slice(6);
      const o = online();
      if (o?.emote && o.state.lobby) o.emote(e); else emoteLocal(e);
      return;
    }
    if (id.startsWith('move:')) { prefs.move = id.slice(5); savePrefs(); return; }
    if (id.startsWith('turn:')) { prefs.turn = id.slice(5); savePrefs(); return; }
  }
  function applySeat() { rig.position.y = prefs.seated ? SEAT_LIFT : 0; }

  /* ----------------------------------------------------- what a ray touches */
  const floorHit = new THREE.Vector3();
  function rayFrom(p) {
    tmpM.identity().extractRotation(p.c.matrixWorld);
    ray.ray.origin.setFromMatrixPosition(p.c.matrixWorld);
    ray.ray.direction.set(0, 0, -1).applyMatrix4(tmpM).normalize();
    ray.far = 50;
    return ray;
  }
  function hitUI(p) {
    const r = rayFrom(p);
    if (menu.mesh.visible) {
      const h = r.intersectObject(menu.mesh, false)[0];
      if (h) return { kind: 'menu', id: buttonAt(h.uv), point: h.point, dist: h.distance };
    }
    if (tab.mesh.visible) {
      const h = r.intersectObject(tab.mesh, false)[0];
      if (h) return { kind: 'tab', point: h.point, dist: h.distance };
    }
    return null;
  }
  function hitFloor(p) {
    const r = rayFrom(p), o = r.ray.origin, d = r.ray.direction;
    if (d.y > -0.04) return null;
    const t = -o.y / d.y;
    floorHit.copy(o).addScaledVector(d, t);
    const reach = Math.hypot(floorHit.x - o.x, floorHit.z - o.z);
    if (reach > REACH) return null;
    const c = { x: floorHit.x, z: floorHit.z };
    T.vrClamp(c);
    return { kind: 'floor', point: new THREE.Vector3(c.x, 0, c.z), dist: t };
  }
  function hitScreen(p) {
    const meshes = [];
    for (const s of T.screens) if (s.mesh && s.group.visible !== false) meshes.push(s.mesh);
    const h = rayFrom(p).intersectObjects(meshes, false)[0];
    return h ? { kind: 'screen', s: h.object.userData.screen, point: h.point, dist: h.distance } : null;
  }

  function onSelectStart(p) {
    if (!vr.on) return;
    rig.updateMatrixWorld(true);
    const ui = hitUI(p);
    if (ui) {
      p.down = ui;
      if (ui.kind === 'menu' && ui.id) { pressId = ui.id; paintMenu(); }
      pulse(p, 0.25, 20);
      return;
    }
    const sc = hitScreen(p);
    const fl = hitFloor(p);
    if (sc && (!fl || sc.dist < fl.dist)) { p.down = sc; return; }
    p.down = { kind: 'aim' };
  }
  function onSelectEnd(p) {
    const d = p.down;
    p.down = null;
    if (!vr.on || !d) return;
    rig.updateMatrixWorld(true);
    if (d.kind === 'menu') {
      const now = hitUI(p);
      const id = pressId;
      pressId = null;
      if (id && now && now.kind === 'menu' && now.id === id) press(id, p);
      if (menu.mesh.visible) paintMenu();
      return;
    }
    if (d.kind === 'tab') {
      const now = hitUI(p);
      if (now && now.kind === 'tab') { pulse(p, 0.5, 35); openMenu(); }
      return;
    }
    if (d.kind === 'screen') { walkUpTo(d.s); pulse(p, 0.4, 30); return; }
    if (d.kind === 'aim') {
      const f = hitFloor(p);
      target.visible = false;
      if (f) { pulse(p, 0.4, 30); jumpTo(f.point); }
    }
  }
  function jumpTo(pt) {
    blinkThen(() => { readHead(); placeHead(pt.x, pt.z); });
  }
  /* Pinch a screen and you walk up to it, square on, at reading distance. */
  function walkUpTo(s) {
    readHead();
    s.mesh.getWorldPosition(tmpV);
    let vx = tmpV.x - head.x, vz = tmpV.z - head.z;
    const len = Math.hypot(vx, vz) || 1;
    vx /= len; vz /= len;
    const stand = Math.max(1.6, Math.min(3.2, (s.w || 2.6) * 1.15));
    const x = tmpV.x - vx * stand, z = tmpV.z - vz * stand;
    blinkThen(() => { readHead(); placeHead(x, z, Math.atan2(-vx, -vz)); });
  }

  /* ------------------------------------------------------------ the frame */
  const axes = src => {
    const ax = src?.gamepad?.axes;
    if (!ax) return [0, 0];
    /* xr-standard puts the thumbstick on axes 2/3; some runtimes only fill 0/1 */
    const x = (ax.length > 2 && Math.abs(ax[2]) > DEAD) ? ax[2] : (Math.abs(ax[0] || 0) > DEAD ? ax[0] : 0);
    const y = (ax.length > 3 && Math.abs(ax[3]) > DEAD) ? ax[3] : (Math.abs(ax[1] || 0) > DEAD ? ax[1] : 0);
    return [x, y];
  };
  const pressed = (src, i) => !!src?.gamepad?.buttons?.[i]?.pressed;
  let turnArmed = true, sigT = 0;

  function tick(dt) {
    const session = renderer.xr.getSession();
    if (!session) return;
    readHead();
    rig.updateMatrixWorld(true);

    /* ---- sticks and buttons */
    let mx = 0, mz = 0, turn = 0, rightY = 0, menuBtn = false;
    for (const p of ptrs) {
      const src = p.src;
      if (!src || !src.gamepad || src.hand) continue;
      const [x, y] = axes(src);
      if (src.handedness === 'right') { turn += x; rightY = y; }
      else { mx += x; mz += y; }
      // X / Y on the left, B on the right: the menu. Edge-triggered.
      for (const b of src.handedness === 'right' ? [5] : [4, 5]) {
        const now = pressed(src, b);
        if (now && !p.btnHeld[b]) menuBtn = true;
        p.btnHeld[b] = now;
      }
    }
    if (menuBtn) toggleMenu();

    // turning
    if (prefs.turn === 'smooth') {
      if (Math.abs(turn) > DEAD) turnBy(-turn * SMOOTH_TURN * dt);
    } else {
      if (Math.abs(turn) < 0.3) turnArmed = true;
      if (Math.abs(turn) > 0.7 && turnArmed) {
        turnArmed = false;
        const step = prefs.turn === 'snap45' ? Math.PI / 4 : Math.PI / 6;
        turnBy(-Math.sign(turn) * step);
      }
    }

    // smooth walking, relative to where you LOOK
    let moving = 0;
    if (prefs.move === 'smooth' && (mx || mz)) {
      const fx = -Math.sin(head.h), fz = -Math.cos(head.h);
      const rx = -fz, rz = fx;
      const nx = head.x + (fx * -mz + rx * mx) * SPEED * dt;
      const nz = head.z + (fz * -mz + rz * mx) * SPEED * dt;
      placeHead(nx, nz);
      moving = Math.min(1, Math.hypot(mx, mz));
    }

    /* Right stick forward aims a teleport from the right controller; let go to
       jump. Works in both moving modes, and is how "teleport only" moves. */
    const rp = ptrs.find(p => p.src && p.src.handedness === 'right' && !p.src.hand && p.src.gamepad);
    if (rp) {
      if (rightY < -0.6 && !rp.down) rp.stickAim = true;
      else if (rp.stickAim && rightY > -0.25) {
        rp.stickAim = false;
        const f = hitFloor(rp);
        target.visible = false;
        if (f) { pulse(rp, 0.4, 30); jumpTo(f.point); }
      }
    }

    /* ---- pointers: ray length, dot, teleport target, menu hover */
    let hov = null, tabHover = false, aiming = null;
    jointMesh.count = 0;
    for (const p of ptrs) {
      const src = p.src;
      const transient = src && src.targetRayMode === 'transient-pointer';
      const show = !!src && (!transient || !!p.down);
      p.line.visible = show;
      p.dot.visible = false;
      p.pad.visible = !!src && !src.hand && src.targetRayMode === 'tracked-pointer';
      if (src?.hand) drawHand(p);
      if (!show) continue;
      const ui = hitUI(p);
      let len = 1.4;
      if (ui) {
        len = ui.dist;
        p.dot.visible = true;
        p.dot.position.copy(ui.point);
        p.dot.quaternion.copy(camera.getWorldQuaternion(tmpQ));
        if (ui.kind === 'menu' && ui.id) hov = ui.id;
        if (ui.kind === 'tab') tabHover = true;
      } else if ((p.down && p.down.kind === 'aim') || p.stickAim) {
        const f = hitFloor(p);
        if (f) { aiming = f.point; len = f.dist; }
      }
      p.line.scale.z = Math.max(0.05, len);
      p.line.material.color.set(ui ? CYAN : ACCENT);
      p.line.material.opacity = ui ? 0.9 : 0.45;
    }
    target.visible = !!aiming;
    if (aiming) {
      target.position.x = aiming.x; target.position.z = aiming.z;
      target.position.y = 0.02;
      target.rotation.y += dt * 1.2;
    }
    if (hov !== hoverId && menu.mesh.visible) { hoverId = hov; paintMenu(); }
    if (tabHover !== tabState.hover) { tabState.hover = tabHover; paintTab(); }

    // keep the menu honest as people join and leave
    if (menu.mesh.visible && (sigT += dt) > 0.5) {
      sigT = 0;
      const st = onlineState();
      const sig = st.ready ? `${st.connected}|${st.lobby?.code}|${st.lobby?.name}|${st.people}` : 'off';
      if (sig !== menuSig) { menuSig = sig; paintMenu(); }
    }

    /* ---- the Menu tab: lazily follows below your gaze, never in your face */
    if (tab.mesh.visible) {
      let d = head.h - tabState.h;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (!tabState.placed) { tabState.h = head.h; tabState.placed = true; }
      else if (Math.abs(d) > 0.45) tabState.h += d * Math.min(1, dt * 3);
      const fx = -Math.sin(tabState.h), fz = -Math.cos(tabState.h);
      const world = tmpV.set(head.x + fx * 0.62, head.y - 0.52, head.z + fz * 0.62);
      tab.mesh.position.copy(rig.worldToLocal(world));
      tab.mesh.rotation.set(0, tabState.h - rig.rotation.y, 0);
      tab.mesh.rotateX(-0.75);
    }

    /* ---- comfort */
    if (comfort.blinkDir > 0) {
      comfort.blink = Math.min(1, comfort.blink + dt / 0.09);
      if (comfort.blink >= 1) { const fn = comfort.after; comfort.after = null; comfort.blinkDir = -1; if (fn) fn(); }
    } else if (comfort.blinkDir < 0) {
      comfort.blink = Math.max(0, comfort.blink - dt / 0.16);
      if (comfort.blink <= 0) comfort.blinkDir = 0;
    }
    const smoothTurning = prefs.turn === 'smooth' && Math.abs(turn) > DEAD;
    const want = prefs.tunnel ? Math.max(moving, smoothTurning ? Math.min(1, Math.abs(turn)) : 0) * 0.9 : 0;
    comfort.s += (want - comfort.s) * Math.min(1, dt * 8);
    tunnelMat.uniforms.uS.value = comfort.s;
    tunnelMat.uniforms.uB.value = comfort.blink;
    tunnel.visible = comfort.s > 0.01 || comfort.blink > 0.001;

    /* ---- your body, for everyone else in the lobby */
    const dx = head.x - lastX, dz = head.z - lastZ;
    lastX = head.x; lastZ = head.z;
    const inst = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
    head.speed += (Math.min(inst, 4) - head.speed) * Math.min(1, dt * 5);
    const w = T.walk;
    if (w && w.obj) {
      w.obj.visible = false;                   // never see the inside of your own head
      w.obj.position.set(head.x, 0, head.z);
      w.yaw = head.h + Math.PI;                // avatars face +Z at yaw 0
      w.obj.rotation.y = w.yaw;
    }

    bubbles = bubbles.filter(b => b.tick(dt));
    if (noteT > 0 && (noteT -= dt) <= 0) note.mesh.visible = false;
  }
  let lastX = 0, lastZ = 0;

  function drawHand(p) {
    const joints = p.hand.joints;
    if (!joints) return;
    for (const name in joints) {
      const j = joints[name];
      if (!j.visible || jointMesh.count >= SLOTS * JOINTS) continue;
      const r = (j.jointRadius || 0.008) * 0.6;
      tmpM.compose(j.position, j.quaternion, tmpV.set(r, r, r));
      jointMesh.setMatrixAt(jointMesh.count++, tmpM);
    }
    jointMesh.instanceMatrix.needsUpdate = true;
  }

  /* The pose the online floor sends for you: where your head is, which way
     you look, whether you are on the move, and that you are on the floor. */
  function pose() {
    return [Math.round(head.x * 100) / 100, Math.round(head.z * 100) / 100,
      Math.round((head.h + Math.PI) * 100) / 100, head.speed > 0.35 ? 1 : 0, 1];
  }

  function start(from) {
    scene.add(tunnel);
    comfort.s = 0; comfort.blink = 0; comfort.blinkDir = 0; comfort.after = null;
    applySeat();
    tab.mesh.visible = true;
    tabState.placed = false;
    menu.mesh.visible = false;
    paintTab();
    /* The first pose lands a frame after the session starts, so the head is
       placed once it has one: where your body stood if you were walking,
       otherwise in front of the desk looking at the wall. */
    pendingPlace = from || { x: SPAWN.x, z: SPAWN.z, h: SPAWN.h };
    placeWait = 2;
    camera.position.set(0, 1.6, 0);
    camera.quaternion.identity();
  }
  let pendingPlace = null, placeWait = 0;
  function startTick(dt) {
    // the camera carries a real head pose only after the first headset frame has rendered
    if (pendingPlace && placeWait > 0) placeWait--;
    else if (pendingPlace) {
      readHead();
      const pp = pendingPlace;
      pendingPlace = null;
      placeHead(pp.x, pp.z, pp.h);
      lastX = head.x; lastZ = head.z;
    }
    tick(dt);
  }
  function end() {
    scene.remove(tunnel);
    target.visible = false;
    for (const p of ptrs) { p.dot.visible = false; p.down = null; p.stickAim = false; }
    for (const b of bubbles) b.sprite.parent?.remove(b.sprite);
    bubbles = [];
    closeMenu();
    tab.mesh.visible = false;
    note.mesh.visible = false;
    return { x: head.x, z: head.z, yaw: head.h + Math.PI };
  }

  return { start, end, tick: startTick, pose, prefs, toast, openMenu, closeMenu, press, emoteLocal, get menuOpen() { return menu.mesh.visible; }, get buttons() { return buttons; }, menu: menu.mesh, tab: tab.mesh, ptrs, head };
}
