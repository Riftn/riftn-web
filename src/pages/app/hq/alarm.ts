import * as T from 'three';
import { airy, ease, surface } from './kit';
import { ceiling } from './station';
import { glass } from './wall';

export type Status = { title: string; good: boolean; note: string }[];
const red = new T.Color(1, 0.05, 0.04), warm = new T.Color(1, 0.3, 0.26);

/** Red alert: the strips and the room light turn red and breathe, beacons sweep the hall, and a sign says what is down. */
export function redAlert(scene: T.Scene, compact: boolean) {
  const strips: { material: T.MeshBasicMaterial; calm: T.Color }[] = [], lights: { light: T.Light; calm: T.Color; power: number }[] = [];
  const base = new T.MeshStandardMaterial({ color: 0x1a1d26, roughness: 0.35, metalness: 0.7 }), bulb = new T.MeshBasicMaterial({ color: 0x3a0605 });
  const ray = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { power: { value: 0 } },
    // A beam that swings past your eyes fades out, so it never dazzles.
    vertexShader: `varying vec2 at; varying float aside; void main() {
      at = uv;
      vec3 lamp = (modelViewMatrix * vec4(0., 0., 0., 1.)).xyz, way = mat3(modelViewMatrix) * vec3(0., 0., 1.);
      aside = 1. - smoothstep(.55, .92, abs(dot(normalize(lamp), normalize(way))));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
    fragmentShader: 'uniform float power; varying vec2 at; varying float aside; void main() { gl_FragColor = vec4(vec3(1., .07, .04), pow(at.y, 2.2) * .3 * power * aside); }',
  });
  const root = new T.Group(), dome = new T.SphereGeometry(0.11, 16, 10, 0, 7, 0, 1.6).rotateX(Math.PI), foot = new T.CylinderGeometry(0.15, 0.15, 0.07, 20);
  // Opens away from its tip, which sits in the lamp.
  const cone = new T.ConeGeometry(1.4, 7.6, 20, 1, true).translate(0, -3.8, 0).rotateX(-Math.PI / 2);
  const heads = [-7.2, -2.4, 2.4, 7.2].flatMap(z => (compact ? [z % 4.8 ? 1 : -1] : [-1, 1]).map(s => {
    const lamp = new T.Group(), head = new T.Group();
    lamp.position.set(s * 4.4, ceiling(4.4) - 0.22, z);
    lamp.add(new T.Mesh(foot, base), new T.Mesh(dome, bulb), head);
    for (const turn of [0, Math.PI]) { const beam = airy(new T.Mesh(cone, ray)); beam.rotation.set(0.5, turn, 0, 'YXZ'); head.add(beam); }
    root.add(lamp);
    return { head, turn: s * z };
  }));
  const board = surface(1280, 420), sign = new T.Mesh(new T.PlaneGeometry(4.9, 4.9 * 420 / 1280), new T.MeshBasicMaterial({ map: board.map, transparent: true, depthWrite: false, toneMapped: false }));
  sign.position.set(0, glass.y + 0.35, glass.z + 0.5); sign.scale.setScalar(1.5); sign.renderOrder = 4; airy(sign); sign.visible = false; root.visible = false;
  scene.add(root, sign);
  let on = false, shown = 0, power = 0, collected = false;

  /** Everything white that glows, found once, when it is first needed. */
  function collect() {
    collected = true;
    scene.traverse(object => {
      if (object instanceof T.HemisphereLight || object instanceof T.DirectionalLight || object instanceof T.SpotLight) lights.push({ light: object, calm: object.color.clone(), power: object.intensity });
      if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshBasicMaterial)) return;
      const material = object.material, { r, g, b } = material.color;
      if (material.map || material.transparent || !material.visible || Math.min(r, g, b) < 0.9 || strips.some(strip => strip.material === material)) return;
      strips.push({ material, calm: material.color.clone() });
    });
  }

  return {
    set(next: boolean) { on = next; if (on && !collected) collect(); },
    write(status: Status) {
      const g = board.ctx;
      g.clearRect(0, 0, 1280, 420);
      g.beginPath(); g.roundRect(6, 6, 1268, 408, 34); g.fillStyle = '#210506'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#ff3b30'; g.stroke();
      status.forEach(({ title, good, note }, row) => {
        const y = 210 + (row - (status.length - 1) / 2) * 176;
        g.fillStyle = good ? '#5dffa8' : '#ff453a'; g.beginPath(); g.arc(92, y, 26, 0, 7); g.fill();
        g.textBaseline = 'middle'; g.textAlign = 'right'; g.font = '700 64px Manrope,system-ui';
        const room = 1040 - g.measureText(note).width;
        g.fillText(note, 1214, y + 4);
        g.textAlign = 'left'; g.font = '800 88px Manrope,system-ui'; g.fillStyle = '#fff'; g.fillText(title, 156, y + 4, room);
      });
      board.map.needsUpdate = true;
    },
    /** `reading` hides the sign while someone stands at the wall. */
    step(dt: number, time: number, reading: number, still: boolean) {
      shown += (Number(on) - shown) * ease(on ? 3 : 1.6, dt);
      if (shown < 0.004 && !on) { if (!root.visible) return; shown = 0; }
      root.visible = shown > 0;
      // One slow breath every two seconds. It never flashes.
      power = shown * (still ? 0.8 : 0.72 + 0.28 * Math.sin(time * Math.PI));
      for (const { material, calm } of strips) material.color.copy(calm).lerp(red, shown).multiplyScalar(1 + (power - shown * 0.8) * 1.4);
      for (const { light, calm, power: full } of lights) { light.color.copy(calm).lerp(light instanceof T.SpotLight ? warm : red, shown * 0.85); light.intensity = full * (1 + (power - shown) * 0.9); }
      bulb.color.setRGB(0.23 + 1.9 * power, 0.02 + 0.14 * power, 0.02 + 0.1 * power);
      ray.uniforms.power.value = shown;
      for (const { head, turn } of heads) head.rotation.y = turn + (still ? 0 : time * 2.1);
      sign.visible = shown > 0.02 && reading < 0.6; sign.material.opacity = shown * (1 - reading);
    },
  };
}
