import * as T from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { beside, desks, nearby, route, walkable } from './floor';
import { at, block, confetti, ease, matte, put } from './kit';
import { person } from './people';
import { furnish, hoop } from './studio';

export type Screen = { title: string; count?: string; busy: boolean; rows: { text: string; note?: string; color?: string }[] };
/** What the visitor can do with a ball right now. */
export type Ball = 'none' | 'near' | 'held';
type Report = { proximity: (index: number) => void; inspect: (index: number) => void; ball: (state: Ball) => void };

export function enter(host: HTMLElement, report: Report) {
  const compact = matchMedia('(pointer:coarse)').matches || innerWidth < 780;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  host.appendChild(canvas);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(46, 1, 0.1, 900);
  const composer = new EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: compact ? 2 : 4 }));
  const contact = compact ? null : new GTAOPass(scene, camera, 4, 4);
  composer.addPass(new RenderPass(scene, camera));
  if (contact) {
    contact.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 12 });
    // Glass, glow and paper sit out of the contact shading, or they would leave dark outlines.
    const render = contact.render.bind(contact);
    contact.render = (...args) => {
      const hidden: T.Object3D[] = [];
      scene.traverseVisible(o => { if (o.userData.airy) hidden.push(o); });
      hidden.forEach(o => { o.visible = false; });
      render(...args);
      hidden.forEach(o => { o.visible = true; });
    };
    composer.addPass(contact);
  }
  composer.addPass(new UnrealBloomPass(new T.Vector2(4, 4), 0.32, 0.8, 1.1));
  composer.addPass(new OutputPass());

  const { team, balls, dust, gloss, drift, release } = furnish(scene, renderer, compact);
  const paper = confetti(scene);
  const you = person({ coat: '#efe6d8', trim: '#2f3a52', shoe: '#e2552c', glow: '#ff8a4a' });
  put(you.chest, block(0.27, 0.36, 0.14, 0.06), matte('#e2552c', 0.7), 0, 0.27, -0.17);
  put(you.chest, block(0.2, 0.15, 0.06, 0.03), matte('#c4452a', 0.7), 0, 0.19, -0.25);
  you.finish(); you.root.position.set(1.2, 0, 5.6); you.root.rotation.y = Math.PI; scene.add(you.root);
  const me = you.root.position;
  const marker = put(scene, new T.RingGeometry(0.19, 0.225, 40), new T.MeshBasicMaterial({ color: '#fff2dc', transparent: true, opacity: 0.9 }), 0, 0.045, 0, -Math.PI / 2);
  marker.visible = false;
  const targets = desks.map(({ x, z, turn }, i) => {
    const shape = new T.Mesh(new T.BoxGeometry(2.6, 2, 1.5), new T.MeshBasicMaterial({ visible: false }));
    shape.position.set(x, 1, z - 0.2); shape.rotation.y = turn; shape.userData.index = i;
    scene.add(shape);
    return shape;
  });

  const keys = new Set<string>(), analog = new T.Vector2(), speed = new T.Vector2();
  const controls = new AbortController(), options = { signal: controls.signal };
  const busy = desks.map(() => false), hello = desks.map(() => 0), facing = desks.map(() => 0);
  const view = { yaw: 0.1, pitch: 0.16, away: 4.4, snap: true };
  let path: ReturnType<typeof route> = [];
  let paused = false, focus = -1, last = -2, previous = 0;
  let height = 0, rise = 0, stride = 0, pace = 0, carrying = 0;
  let held: (typeof balls)[number] | null = null, ballState: Ball = 'none';
  const stop = () => { path = []; marker.visible = false; keys.clear(); analog.set(0, 0); speed.set(0, 0); };

  const jump = () => { if (!paused && height <= 0) rise = 4.3; };
  const cheer = () => {
    if (!still) paper.throwAt(at(me.x, 1.9, me.z), 130, 3.6);
    hello.fill(2.4);
  };
  const ball = () => {
    if (paused) return;
    if (!held) {
      const close = balls.filter(b => b.mesh.position.distanceTo(me) < 1.7).sort((a, b) => a.mesh.position.distanceTo(me) - b.mesh.position.distanceTo(me));
      held = close[0] ?? null;
      return;
    }
    const ahead = at(Math.sin(you.root.rotation.y), 0, Math.cos(you.root.rotation.y)), reach = hoop.clone().sub(held.mesh.position), away = Math.hypot(reach.x, reach.z);
    if (away < 9 && ahead.dot(reach.clone().setY(0).normalize()) > 0.55) {
      // Facing the hoop: an arc that drops through it.
      const time = 0.55 + away * 0.1;
      held.speed.set(reach.x / time, (reach.y + 0.2) / time + 4.9 * time, reach.z / time);
    } else held.speed.copy(ahead.multiplyScalar(6.5)).setY(4.6);
    held = null;
  };

  window.addEventListener('keydown', e => {
    if (paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.closest?.('input,textarea')) return;
    // Space still presses a focused button.
    if (e.code === 'Space' && (e.target as HTMLElement)?.closest?.('button')) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyE' && last >= 0) report.inspect(last);
      if (e.code === 'KeyF') ball();
      if (e.code === 'KeyC') cheer();
      if (e.code === 'Space') jump();
    }
    keys.add(e.code);
  }, options);
  window.addEventListener('keyup', e => keys.delete(e.code), options);
  window.addEventListener('blur', stop, options);
  const fingers = new Map<number, { x: number; y: number }>();
  let travelled = 0, spread = 0;
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    if (!fingers.size) travelled = 0;
    spread = 0; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }, options);
  canvas.addEventListener('pointermove', e => {
    const finger = fingers.get(e.pointerId);
    if (paused || !finger) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    finger.x = e.clientX; finger.y = e.clientY; travelled += Math.hypot(dx, dy);
    if (fingers.size > 1) {
      const [a, b] = [...fingers.values()], gap = Math.hypot(a.x - b.x, a.y - b.y);
      if (spread) zoom((spread - gap) * 0.012);
      spread = gap;
    } else { view.yaw -= dx * 0.005; view.pitch = T.MathUtils.clamp(view.pitch + dy * 0.004, -0.12, 0.9); }
  }, options);
  const zoom = (amount: number) => { view.away = T.MathUtils.clamp(view.away + amount, 2.2, 7.5); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!paused) zoom(T.MathUtils.clamp(e.deltaY, -120, 120) * 0.003); }, { ...options, passive: false });
  canvas.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); }, options);
  canvas.addEventListener('pointerup', e => {
    fingers.delete(e.pointerId);
    if (paused || travelled > 6 || fingers.size) return;
    const box = canvas.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(2 * (e.clientX - box.left) / box.width - 1, 1 - 2 * (e.clientY - box.top) / box.height), camera);
    const hit = ray.intersectObjects(targets, false)[0];
    if (hit) { report.inspect(hit.object.userData.index); return; }
    const ground = ray.ray.intersectPlane(new T.Plane(at(0, 1, 0), 0), at());
    const steps = ground ? route(me, ground) : [];
    if (!ground || !steps.length) return;
    stop(); path = steps;
    marker.position.set(ground.x, 0.045, ground.z); marker.visible = true;
  }, options);

  let sharpness = 1;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio, compact ? 1.6 : 1.75, Math.sqrt((compact ? 1100000 : 2600000) / (w * h))) * sharpness;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h); composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = w / h; camera.fov = w < h ? 59 : 46; camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  let frames = 0, measuredAt = 0;
  /** Gives up the costliest extras first when a device can't keep up. */
  function pacing(time: number) {
    if (!measuredAt) { measuredAt = time; frames = 0; }
    frames++;
    if (time - measuredAt < 2500) return;
    const fps = 1000 * frames / (time - measuredAt);
    measuredAt = time; frames = 0;
    if (fps > (compact ? 24 : 38)) return;
    if (contact?.enabled) contact.enabled = false;
    else if (sharpness > 0.7) { sharpness *= 0.82; resize(); }
    else if (gloss.layer.visible) gloss.layer.visible = false;
    else if (sharpness > 0.5) { sharpness *= 0.82; resize(); }
  }

  function walk(dt: number) {
    const on = (...codes: string[]) => Number(codes.some(code => keys.has(code)));
    const side = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + analog.x, back = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + analog.y;
    const cos = Math.cos(view.yaw), sin = Math.sin(view.yaw);
    const want = new T.Vector2(side * cos + back * sin, back * cos - side * sin).clampLength(0, 1);
    if (want.lengthSq() > 0.01) { path = []; marker.visible = false; }
    else if (path[0]) {
      want.set(path[0].x - me.x, path[0].z - me.z);
      if (want.length() < 0.2) { path.shift(); marker.visible = path.length > 0; }
      want.normalize();
    }
    speed.lerp(want.multiplyScalar(on('ShiftLeft', 'ShiftRight') ? 6 : 3.9), ease(9, dt));
    const x = me.x + speed.x * dt, z = me.z + speed.y * dt;
    if (walkable(x, me.z)) me.x = x;
    if (walkable(me.x, z)) me.z = z;
    rise -= 12 * dt; height = Math.max(0, height + rise * dt);
    if (!height) rise = 0;
    me.y = height;
    const now = speed.length();
    stride += now * dt * 2.9; pace += (Math.min(1.2, now / 3.9) - pace) * ease(10, dt);
    if (now > 0.3) { const turn = Math.atan2(speed.x, speed.y) - you.root.rotation.y; you.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(11, dt); }
    const next = nearby(me.x, me.z);
    if (next !== last) { last = next; report.proximity(next); }
  }

  function bounce(dt: number) {
    for (const item of balls) {
      const p = item.mesh.position, v = item.speed;
      if (item === held) { p.lerp(at(me.x + Math.sin(you.root.rotation.y) * 0.42, me.y + 1.2, me.z + Math.cos(you.root.rotation.y) * 0.42), ease(18, dt)); continue; }
      const before = p.y;
      v.y -= 9.8 * dt; p.addScaledVector(v, dt);
      if (p.y < 0.15) { p.y = 0.15; v.y = Math.abs(v.y) > 0.6 ? -v.y * 0.72 : 0; v.x *= 1 - ease(0.9, dt); v.z *= 1 - ease(0.9, dt); }
      if (Math.abs(p.x) > 13) { p.x = Math.sign(p.x) * 13; v.x *= -0.6; }
      if (Math.abs(p.z) > 9.6) { p.z = Math.sign(p.z) * 9.6; v.z *= -0.6; }
      const gap = p.clone().sub(me).setY(0);
      if (gap.length() < 0.36 && p.y < 1.4) v.addScaledVector(gap.normalize(), 1.2 + speed.length() * 0.5);
      if (before > hoop.y && p.y <= hoop.y && Math.hypot(p.x - hoop.x, p.z - hoop.z) < 0.3 && !still) paper.throwAt(p.clone(), 90, 3);
      item.mesh.rotation.x += v.z * dt * 6; item.mesh.rotation.z -= v.x * dt * 6;
    }
    const state: Ball = held ? 'held' : balls.some(b => b.mesh.position.distanceTo(me) < 1.7) ? 'near' : 'none';
    if (state !== ballState) { ballState = state; report.ball(state); }
  }

  const eye = at(), look = at();
  function aim(dt: number) {
    if (focus >= 0) {
      // Beside the open panel on a wide screen, above it on a phone.
      const from = beside(focus, compact ? 0.05 : -0.1, compact ? 2.5 : 1.95), to = beside(focus, compact ? 0.05 : 0.62, -0.2);
      eye.set(from.x, 1.62, from.z); look.set(to.x, compact ? 0.42 : 1.36, to.z);
    } else {
      look.set(me.x, 1.3 + height * 0.5, me.z);
      eye.set(Math.sin(view.yaw) * Math.cos(view.pitch), Math.sin(view.pitch), Math.cos(view.yaw) * Math.cos(view.pitch)).multiplyScalar(view.away).add(look);
      eye.set(T.MathUtils.clamp(eye.x, -13, 13), T.MathUtils.clamp(eye.y, 0.3, 6.2), T.MathUtils.clamp(eye.z, -9.4, 9.5));
    }
    camera.position.lerp(eye, view.snap || still ? 1 : ease(focus >= 0 ? 6 : 12, dt));
    view.snap = false; camera.lookAt(look);
  }

  let odd = false;
  function frame(time: number) {
    if (document.hidden) { previous = time; measuredAt = 0; return; }
    if (time - previous < (compact ? 29 : 11)) return;
    pacing(time);
    const dt = Math.min(0.05, (time - previous) / 1000), clock = still ? 0 : time / 1000;
    previous = time;
    if (!paused) walk(dt);
    bounce(dt);
    carrying += ((held ? 1 : 0) - carrying) * ease(12, dt);
    you.pose({ time: clock, stride: still ? 0 : stride, pace: still ? 0 : pace, carry: carrying, air: height > 0.03 ? 1 : 0 });
    you.root.visible = focus < 0;
    team.forEach(({ host: { root, head, pose } }, i) => {
      hello[i] = Math.max(0, hello[i] - dt);
      const greeted = i === (focus >= 0 ? focus : last) || hello[i] > 0;
      facing[i] += (Number(greeted) - facing[i]) * ease(6, dt);
      // Hands type only at a desk with work in progress.
      pose({ time: clock + (still ? 0 : i), typing: (busy[i] ? 1 : 0.4) * (1 - facing[i]), wave: still ? 0 : Math.min(1, hello[i]) });
      const visitor = root.worldToLocal((focus >= 0 ? camera.position : me).clone());
      head.rotation.y = T.MathUtils.lerp(0.35, T.MathUtils.clamp(Math.atan2(visitor.x, visitor.z), -1.1, 1.1), facing[i]);
      head.rotation.x = T.MathUtils.lerp(0.22, 0, facing[i]);
    });
    aim(dt); drift(clock); paper.step(dt);
    dust.position.y = Math.sin(clock * 0.2) * 0.3;
    // Phones refresh shadows every other picture.
    odd = !odd; renderer.shadowMap.autoUpdate = !compact || odd;
    gloss.next(); composer.render(dt);
  }
  renderer.setAnimationLoop(frame);

  return {
    analog, jump, ball, cheer,
    pause(value: boolean, index = -1) {
      paused = value; stop();
      if (focus >= 0 && index < 0) view.snap = true;
      focus = value ? index : -1;
      if (index >= 0) hello[index] = 1.6;
    },
    visit(index: number) {
      stop();
      const spot = beside(index, -1.45, 1.75);
      me.set(spot.x, 0, spot.z); height = rise = 0;
      you.root.rotation.y = desks[index].turn + Math.PI;
      Object.assign(view, { yaw: desks[index].turn - 0.12, pitch: 0.12, snap: true });
      last = index; report.proximity(index);
    },
    update(screens: Screen[]) {
      team.forEach(({ display: { ctx: g, map } }, i) => {
        const { title, count, rows } = screens[i];
        busy[i] = screens[i].busy;
        const fit = (text: string, room: number) => { while (text && g.measureText(text).width > room) text = text.slice(0, -2).trimEnd() + '…'; return text; };
        const back = g.createLinearGradient(0, 0, 1024, 530);
        back.addColorStop(0, '#2a2230'); back.addColorStop(1, '#120f18');
        g.fillStyle = back; g.fillRect(0, 0, 1024, 530);
        g.textAlign = 'left'; g.font = '700 58px Manrope,system-ui'; g.fillStyle = '#fff'; g.fillText(fit(title, count === undefined ? 930 : 740), 46, 88);
        if (count !== undefined) {
          g.textAlign = 'right'; g.fillText(count, 978, 88);
          g.fillStyle = '#5dffa8'; g.beginPath(); g.arc(952 - g.measureText(count).width, 68, 11, 0, 7); g.fill();
          g.textAlign = 'left';
        }
        rows.slice(0, 4).forEach(({ text, note, color }, row) => {
          const y = 122 + row * 98;
          g.fillStyle = '#ffffff14'; g.beginPath(); g.roundRect(34, y, 956, 88, 20); g.fill();
          g.fillStyle = color ?? '#ffc48a'; g.beginPath(); g.arc(68, y + 44, 9, 0, 7); g.fill();
          g.font = '600 33px Manrope,system-ui'; g.fillStyle = '#fff'; g.fillText(fit(text, 860), 98, note ? y + 40 : y + 56);
          if (note) { g.font = '500 25px Manrope,system-ui'; g.fillStyle = color ?? '#ffc48a'; g.fillText(fit(note, 860), 98, y + 73); }
        });
        map.needsUpdate = true;
      });
    },
    dispose() {
      renderer.setAnimationLoop(null); controls.abort(); observer.disconnect(); release();
      gloss.layer.getRenderTarget().dispose();
      const resources = new Set<{ dispose(): void }>();
      scene.traverse(o => {
        if (o instanceof T.InstancedMesh || o instanceof T.DirectionalLight) resources.add(o);
        if (!(o instanceof T.Mesh || o instanceof T.Points)) return;
        resources.add(o.geometry);
        for (const material of [o.material].flat()) { resources.add(material); if (material.map) resources.add(material.map); }
      });
      resources.forEach(resource => resource.dispose());
      composer.passes.forEach(pass => pass.dispose()); composer.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}
