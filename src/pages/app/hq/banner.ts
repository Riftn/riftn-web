import * as T from 'three';
import { airy, ease, surface } from './kit';

/** A glass banner that drops into view, ripples in the air while the team dances, then lifts away. */
export function airBanner(scene: T.Scene) {
  const { ctx: g, map } = surface(1280, 288);
  const uniforms = { map: { value: map }, time: { value: 0 }, show: { value: 0 } };
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 0.225, 48, 6), new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide,
    vertexShader: `uniform float time; varying vec2 at; varying float fold;
      void main() { at = uv; vec3 p = position; float w = uv.x * 9. - time * 2.6; p.z += sin(w) * .022; p.y += sin(w * .5 + 1.) * .012; fold = cos(w); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D map; uniform float time, show; varying vec2 at; varying float fold;
      void main() {
        vec4 c = texture2D(map, at);
        vec3 film = .5 + .5 * cos(6.283 * (vec3(0., .33, .62) + at.x * .6 + at.y * .3 - time * .12));
        float gleam = smoothstep(.09, 0., abs(at.x + at.y * .2 - fract(time * .22) * 1.6 + .2));
        c.rgb += film * .1 + fold * .05 + vec3(.5, .85, 1.) * gleam * .28;
        gl_FragColor = vec4(c.rgb, c.a * show);
      }`,
  }));
  mesh.renderOrder = 9; mesh.visible = false; mesh.frustumCulled = false; scene.add(airy(mesh));
  const waiting: { text: string; hold: number }[] = [], ahead = new T.Vector3(), turn = new T.Euler(0, 0, 0, 'YXZ');
  let left = 0, shown = 0, yaw = 0, pitch = 0;

  function write(text: string, gold = false) {
    g.clearRect(0, 0, 1280, 288);
    // One second of a countdown is a figure on a small round glass.
    const small = text.length < 3;
    g.beginPath(); if (small) g.roundRect(490, 14, 300, 260, 110); else g.roundRect(14, 14, 1252, 260, 72);
    const back = g.createLinearGradient(0, 0, 1280, 288);
    (gold ? ['#3a2606e6', '#1a1420e6', '#4a2c08e6'] : ['#2a1c66d9', '#0b2350d9', '#06505fd9']).forEach((tone, i) => back.addColorStop(i / 2, tone));
    g.fillStyle = back; g.fill();
    g.lineWidth = 7; g.strokeStyle = gold ? '#ffd98a' : '#a8f6ff'; g.stroke();
    let size = small ? 212 : gold ? 140 : 108;
    do g.font = `800 ${size -= 4}px Manrope,system-ui`; while (size > 40 && g.measureText(text).width > 1020);
    const half = g.measureText(text).width / 2;
    if (!gold) { g.fillStyle = '#5dffa8'; g.beginPath(); g.arc(640 - half - 26, 146, 20, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, gold ? 640 : 666, 150);
    map.needsUpdate = true;
  }

  return {
    /** One after the other. Several share the party, so each stays up a little shorter. */
    say(lines: string[]) { for (const text of lines) if (!waiting.some(next => next.text === text)) waiting.push({ text, hold: lines.length > 1 ? 7.5 : 11 }); },
    /** In gold, straight away, in place of whatever was there. The countdown changes it every second. */
    now(text: string, hold: number, camera: T.PerspectiveCamera) {
      waiting.length = 0; write(text, true);
      if (left <= 0) { yaw = camera.rotation.y; pitch = camera.rotation.x; }
      left = hold;
    },
    /** Something is in the air, or about to be. */
    up: () => left > 0 || waiting.length > 0,
    step(dt: number, time: number, camera: T.PerspectiveCamera, near: number) {
      if (left <= 0 && shown < 0.02 && waiting.length) { const next = waiting.shift()!; write(next.text); left = next.hold; yaw = camera.rotation.y; pitch = camera.rotation.x; }
      left -= dt;
      shown += ((left > 0 ? 1 : 0) - shown) * ease(left > 0 ? 4 : 5, dt);
      mesh.visible = shown > 0.01;
      if (!mesh.visible) return;
      // It hangs in front of you and drifts after you when you look away.
      yaw += Math.atan2(Math.sin(camera.rotation.y - yaw), Math.cos(camera.rotation.y - yaw)) * ease(2.6, dt);
      pitch += (camera.rotation.x - pitch) * ease(2.6, dt);
      const away = near > 0.5 ? 2 : 4, half = Math.tan(camera.fov * Math.PI / 360) * away, width = Math.min(half * camera.aspect * 1.72, half * 1.5);
      turn.set(pitch, yaw, 0);
      ahead.set(0, half * (0.4 + (1 - shown) * 0.9), -away).applyEuler(turn);
      mesh.position.copy(camera.position).add(ahead); mesh.rotation.copy(turn); mesh.scale.setScalar(width);
      uniforms.time.value = time; uniforms.show.value = Math.min(1, shown * 1.05);
    },
  };
}
