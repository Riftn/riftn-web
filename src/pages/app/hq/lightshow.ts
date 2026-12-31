import * as T from 'three';
import { newYear } from './new-year';
import { festive } from './season';

/** The song: how long one beat lasts, where the first one falls, and when the last chord lands. */
const xmas = festive() && !newYear();
export const BEAT = 60 / (xmas ? 108 : 123.75), FIRST = xmas ? 0 : -0.035, LENGTH = xmas ? 32 * BEAT : 13.4;
/** What plays at a party. At Christmas two songs take turns by the clock, so every screen has the same one, and at New Year the usual one is back. Both are cut to the beat above. */
export const partySong = (now = Date.now()) => '/sounds/hq/' + (xmas ? 'christmas/party-' + ['jingle-bells', 'up-on-the-housetop'][Math.floor(now / 60000) % 2] : 'high-voltage') + '.mp3';
/** Every party has its own colours. Six each, for the lights, the paper and the sky. */
export const palettes = [
  ['#ff4f8b', '#35d6ff', '#ffcf3f', '#8f6bff', '#5dffa0', '#ff7a3c'],
  ['#ffc64a', '#ff8a3c', '#fff0c9', '#ff5a5a', '#ffb02e', '#ffd98a'],
  ['#38c8ff', '#7fe8ff', '#5a7dff', '#c9f1ff', '#2ee6d6', '#8fa0ff'],
  ['#ff3f7f', '#ff8a5c', '#b35cff', '#ff5ad0', '#ffc45c', '#7a6bff'],
  ['#4dffa6', '#2ee0ff', '#a26bff', '#c8ff5a', '#36ffd9', '#6f8bff'],
  ['#ff2f4f', '#2f7bff', '#ffffff', '#ff5a7a', '#4db4ff', '#ffd1da'],
  ['#a391fc', '#f39bff', '#4de0ff', '#ff6fb1', '#c4b5ff', '#7fe3e0'],
];

/** Champagne, for the New Year. */
export const champagne = ['#ffd36b', '#fff1c9', '#ffb02e', '#ff6fb1', '#ffe9a8', '#4de0ff'];

/** One clock for every light that joins a party. `swing` is how far a light drops between two beats. */
export const show = { party: { value: 0 }, beat: { value: 0 }, swing: { value: 1 }, one: { value: new T.Color() }, two: { value: new T.Color() }, act: { value: 0 } };
const uniforms = 'uniform float party, beat, swing; uniform vec3 one, two; uniform float act;';

/** Adds the show to a plain material: the code sees `diffuseColor` and may change it. */
function join(material: T.MeshBasicMaterial, name: string, vertex: [string, string], fragment: [string, string]) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, show);
    shader.vertexShader = vertex[0] + '\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${vertex[1]}`);
    shader.fragmentShader = uniforms + fragment[0] + '\n' + shader.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${fragment[1]}`);
  };
  material.customProgramCacheKey = () => name;
}

/** The city outside: whole towers switch their windows on and off, each on its own beats. */
export function cityJoins(material: T.MeshBasicMaterial) {
  join(material, 'hq-city', ['', ''], ['float tower(float n) { return fract(sin(n * 91.7) * 43758.5453); }', `
    float at = vMapUv.x * 23. + .35 * sin(vMapUv.x * 41.), column = floor(at), tick = floor(beat), fall = 1. - fract(beat) * .4, on;
    // Towers at random, a wave round the city, a meter that jumps with the song, or left and right in turn.
    if (act < .5) on = step(.48, tower(column + floor(vMapUv.y * 3.) * 31. + tick * 7.3));
    else if (act < 1.5) on = step(mod(column - tick * 3., 9.), 3.5);
    else if (act < 2.5) on = step(vMapUv.y, .24 + .5 * tower(column + tick * 5.1) * fall);
    else on = mod(floor(at / 3.) + tick, 2.);
    float bright = dot(diffuseColor.rgb, vec3(.3, .55, .15)), window = smoothstep(.1, .34, bright);
    vec3 paint = mix(one, two, step(.5, tower(column + 3.7)));
    vec3 lively = diffuseColor.rgb * mix(1., mix(1. - .88 * swing, 2.2, on), window) + paint * window * 3.6 * on * fall;
    diffuseColor.rgb = mix(diffuseColor.rgb, lively, party);`]);
}

/** A light in the room: every other frame is on, and they swap on the beat, down the length of the hall. */
function roomJoins(material: T.MeshBasicMaterial) {
  join(material, 'hq-room', ['varying vec3 inRoom;', `
    vec4 stands = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      stands = instanceMatrix * stands;
    #endif
    inRoom = (modelMatrix * stands).xyz;`], ['varying vec3 inRoom;', `
    // Every other frame, a chase towards the screen, left and right in turn, or out from the middle.
    float row = floor(inRoom.z / 2.4 + .5), tick = floor(beat), turn;
    if (act < .5) turn = mod(row + tick, 2.);
    else if (act < 1.5) turn = step(mod(row + tick, 4.), 1.5);
    else if (act < 2.5) turn = mod(step(0., inRoom.x) + tick, 2.);
    else turn = step(mod(abs(row) - tick, 3.), .5);
    float level = mix(1. - .93 * swing, 2. - fract(beat) * .6 * swing, turn);
    vec3 paint = mix(one, two, step(0., inRoom.x));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(1.), paint * 1.5, .7) * level, party);`]);
}

export type Fixtures = { strips: { material: T.MeshBasicMaterial; calm: T.Color }[]; lights: { light: T.Light; calm: T.Color; power: number }[] };
/** Everything white that glows, and every light that fills the room. Called once, when the room is built. */
export function fixtures(scene: T.Scene): Fixtures {
  const found: Fixtures = { strips: [], lights: [] };
  scene.traverse(object => {
    if (object instanceof T.HemisphereLight || object instanceof T.DirectionalLight || object instanceof T.SpotLight) found.lights.push({ light: object, calm: object.color.clone(), power: object.intensity });
    if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshBasicMaterial)) return;
    const material = object.material, { r, g, b } = material.color;
    if (material.map || material.transparent || !material.visible || Math.min(r, g, b) < 0.9 || found.strips.some(strip => strip.material === material)) return;
    found.strips.push({ material, calm: material.color.clone() });
    roomJoins(material);
  });
  return found;
}

/** Runs every light through the song. Two flashes a second at most, and with less motion one soft one. */
export function lightShow({ lights }: Fixtures, still: boolean) {
  const mix = new T.Color(); let dark = false, colours = palettes[0], acts = [0, 1, 2, 3];
  return {
    begin(palette: string[], order: number[]) { colours = palette; acts = order; },
    step(time: number, party: number) {
      const beat = Math.max(0, (time - FIRST) / BEAT) / (still ? 2 : 1), bar = Math.floor(beat / 4);
      show.party.value = party; show.beat.value = beat; show.swing.value = still ? 0.45 : 1; show.act.value = acts[Math.floor(bar / 2) % acts.length];
      show.one.value.set(colours[bar % 6]); show.two.value.set(colours[(bar + 1) % 6]);
      if (party < 0.004 && !dark) return;
      dark = party >= 0.004;
      // The room drops towards the dark between beats, so the colours and the fireworks stand out.
      const level = dark ? 1 - party * (still ? 0.15 : 0.08 + 0.42 * (beat % 1)) : 1;
      lights.forEach(({ light, calm, power }, i) => {
        light.intensity = power * level;
        light.color.copy(calm).lerp(mix.set(colours[(bar + i) % 6]), dark ? party * 0.3 : 0);
      });
    },
  };
}
