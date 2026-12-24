import * as T from 'three';
import { block, ease, matte, put, surface } from './kit';

/** The big screen over the door you came in by. */
export const TV = { x: 0, y: 5.66, z: 8.98, width: 8.3, height: 8.3 * 9 / 16 };
export type TvState = 'off' | 'waiting' | 'on' | 'gone';

export function television(scene: T.Scene) {
  const { x, y, z, width, height } = TV, body = new T.Group(); scene.add(body);
  const shell = matte(0x11151d, 0.32, 0.6), steel = matte(0xc4cad3, 0.2, 1);
  put(body, block(width + 0.16, height + 0.16, 0.14, 0.05), shell, x, y, z + 0.09);
  put(body, block(width + 0.2, 0.02, 0.16, 0.008), steel, x, y - height / 2 - 0.08, z + 0.09);
  // It hangs from the frame of the building on two arms.
  for (const side of [-1, 1]) put(body, block(0.12, height * 0.7, 0.5, 0.03), shell, side * width * 0.28, y, z + 0.38);
  const card = surface(1024, 576); card.map.colorSpace = T.NoColorSpace;
  const empty = new T.Texture(), material = new T.ShaderMaterial({
    uniforms: { card: { value: card.map }, film: { value: empty as T.Texture }, power: { value: 0 }, shown: { value: 0 }, time: { value: 0 } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D card, film; uniform float power, shown, time; varying vec2 at;
      vec3 straight(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }
      void main() {
        // It opens like an old tube: a bright line that spreads into a picture.
        vec2 p = at - .5; float tall = smoothstep(.35, 1., power), wide = smoothstep(0., .4, power);
        float inside = step(abs(p.y), max(.004, tall * .5)) * step(abs(p.x), wide * .5);
        vec3 rest = straight(texture2D(card, at).rgb);
        vec3 moving = straight(texture2D(film, vec2(at.x, .5 + p.y / max(.01, tall))).rgb) * .86;
        vec3 lit = mix(moving, vec3(.95), (1. - tall) * .85);
        gl_FragColor = vec4(mix(rest, inside * lit, shown), 1.);
      }`,
  });
  const screen = new T.Mesh(new T.PlaneGeometry(width, height), material);
  screen.position.set(x, y, z); screen.rotation.y = Math.PI; scene.add(screen);
  const power = new T.Mesh(new T.CircleGeometry(0.022, 16), new T.MeshBasicMaterial({ color: 0xff3b3b }));
  power.position.set(x - width / 2 + 0.05, y - height / 2 - 0.045, z + 0.018); power.rotation.y = Math.PI; scene.add(power);

  let state: TvState = 'off', film: T.VideoTexture | undefined;
  const draw = (words: string) => {
    const g = card.ctx, shade = g.createRadialGradient(512, 250, 20, 512, 288, 640);
    shade.addColorStop(0, state === 'off' ? '#141b28' : '#1c2740'); shade.addColorStop(1, '#05070c');
    g.fillStyle = shade; g.fillRect(0, 0, 1024, 576);
    // A pane of dark glass: light from the city falls across it.
    const sheen = g.createLinearGradient(0, 0, 720, 576); sheen.addColorStop(0, '#ffffff14'); sheen.addColorStop(0.42, '#ffffff05'); sheen.addColorStop(0.43, '#ffffff00');
    g.fillStyle = sheen; g.fillRect(0, 0, 1024, 576);
    g.textAlign = 'center'; g.fillStyle = '#f2f5ff'; g.font = '800 92px Manrope, system-ui, sans-serif'; g.fillText('BOTFLIX TV', 512, 285);
    g.fillStyle = '#b9c6e2'; g.font = '600 38px Manrope, system-ui, sans-serif'; g.fillText(words, 512, 356);
    card.map.needsUpdate = true;
  };
  void document.fonts?.load('800 92px Manrope').then(() => draw(last)).catch(() => undefined);
  let last = '';
  return {
    screen,
    /** What it says while there is no picture. */
    say(next: TvState, words: string) {
      state = next; last = words; draw(words);
      (power.material as T.MeshBasicMaterial).color.set(next === 'off' ? 0xff3b3b : 0x6dffb0);
    },
    /** The picture itself, or nothing. */
    play(video: HTMLVideoElement | null) {
      film?.dispose(); film = undefined;
      if (video) { film = new T.VideoTexture(video); film.colorSpace = T.NoColorSpace; film.generateMipmaps = false; film.minFilter = T.LinearFilter; }
      material.uniforms.film.value = film ?? empty;
    },
    step(dt: number) {
      const { power: tube, shown, time } = material.uniforms, on = state === 'on';
      time.value += dt;
      shown.value += (Number(on) - shown.value) * ease(on ? 40 : 14, dt);
      tube.value = on ? Math.min(1, tube.value + dt / 0.75) : shown.value < 0.02 ? 0 : tube.value;
    },
    dispose() { film?.dispose(); empty.dispose(); card.map.dispose(); },
  };
}

/** How loud it is from where you are: a murmur at the far wall, properly loud right under it. */
export function tvReach(at: { x: number; z: number; turn: number }) {
  const x = TV.x - at.x, z = TV.z - at.z, away = Math.hypot(x, z), near = Math.min(1, Math.max(0, (17.5 - away) / 14.5));
  return { loud: 0.03 + 0.72 * near ** 2.4, side: away < 0.01 ? 0 : (x * Math.cos(at.turn) - z * Math.sin(at.turn)) / away * 0.5 * Math.min(1, away / 4) };
}
