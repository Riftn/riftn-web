import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { haze, thin } from './light';
import { mouths } from './arms';
import { JOINTS, told } from './moves';
import { pose } from './phones';

/** The bones in a body: the neck, the head, and from there on eleven a side: seven from the collarbone to the fingers, then four from the thigh to the toes. */
const NECK = 4, HEAD = 5, SIDE = 11, HAND = 3, THIGH = 7;
/** The colours warm things come in. */
export const YARN = `vec3 yarn(float n) { return n < .2 ? vec3(.035, .037, .045) : n < .36 ? vec3(.11, .115, .13) : n < .5 ? vec3(.026, .036, .075) : n < .64 ? vec3(.55, .5, .42) : n < .76 ? vec3(.26, .035, .05) : n < .88 ? vec3(.05, .13, .12) : vec3(.42, .24, .06); }`;
/**
 * Nobody stands in the snow with bare arms. Whatever skin shows below the chin is
 * covered: a warm shirt under what they wear, tights, and gloves for most. Which
 * skin that is, the picture of their clothes knows, and which part of the body, the bones.
 */
export const knitted = {
  /** Goes with every corner: how much of it lies below the neck, how much is leg and how much is hand, where on the ribs it is, and what picks the three colours. */
  corner: `
    varying vec4 vKnit; flat varying vec3 vYarn;
    void knitted(vec3 dye, vec3 legs) {
      vec3 on = vec3(0.); for (int i = 0; i < 4; i++) { int bone = int(joint[i] + .5) - ${NECK + 2}, limb = bone % ${SIDE}; on += weight[i] * vec3(bone == -1 || bone == -2 ? 0. : 1., bone >= 0 && limb >= ${THIGH} ? 1. : 0., bone >= 0 && limb >= ${HAND} && limb < ${THIGH} ? 1. : 0.); }
      vKnit = vec4(on, (on.y > .5 ? spot.x : spot.y + spot.z) * tall); vYarn = fract(sin(dot(dye, vec3(12.99, 78.23, 39.42)) + legs.r * 7.1 + vec3(0., 2.3, 5.9)) * 4375.85);
    }`,
  dot: `
    varying vec4 vKnit; flat varying vec3 vYarn;
    ${YARN}
    /** The colour of the wool there, and how much of the skin it hides. */
    vec4 knitted(vec3 skin, float bare, float near) {
      float gloves = step(fract(vYarn.z * 9.7), .8); bool hand = vKnit.z > .5; vec3 wool = yarn(hand && gloves > .5 ? vYarn.z : vKnit.y > .5 ? vYarn.y * .5 : vYarn.x);
      return vec4(wool * (.72 + .7 * dot(skin, vec3(.3, .6, .1))) * (1. + .16 * sin(vKnit.w * 900.) * near), smoothstep(.25, .6, bare) * smoothstep(.35, .65, vKnit.x) * (1. - smoothstep(.45, .55, vKnit.z) * (1. - gloves)));
    }`,
  /** The same for people further off, who are a few dozen dots high: each corner goes with one bone and has one colour. Worked out in full it took three times as long as all the rest of them. */
  far: {
    corner: `
    varying vec4 vWool;
    ${YARN}
    void knitted(vec3 dye, vec3 legs) {
      int bone = int(joint.x + .5) - ${NECK + 2}, limb = bone % ${SIDE}; bool leg = bone >= 0 && limb >= ${THIGH}, hand = bone >= 0 && limb >= ${HAND} && !leg;
      float seed = fract(sin(dot(dye, vec3(12.99, 78.23, 39.42)) + legs.r * 7.1 + (hand ? 5.9 : leg ? 2.3 : 0.)) * 4375.85);
      vWool = vec4(yarn(leg ? seed * .5 : seed), bone == -1 || bone == -2 || hand && fract(seed * 9.7) > .8 ? 0. : 1.);
    }`,
    dot: `
    varying vec4 vWool;
    vec4 knitted(vec3 skin, float bare, float below) { return vec4(vWool.rgb * (.72 + .7 * dot(skin, vec3(.3, .6, .1))), mix(smoothstep(.25, .6, bare) * smoothstep(.35, .65, vWool.a), 1. - below, smoothstep(1.2, 1.7, vWool.a))); }`,
  },
};

/** The middle of the neck of a woman and a man before they move, and their mouth. */
const necks = [new T.Vector3(0, 1.437, -0.028), new T.Vector3(0, 1.497, -0.012)];

/** Wound twice round the neck, with both ends down the front. */
function scarf() {
  const loop = (r: number, tube: number, y: number, lean: number) => new T.TorusGeometry(r, tube, 6, 18).rotateX(Math.PI / 2).scale(1, 1.25, 1.12).rotateX(lean).translate(0, y, 0.004);
  const end = (x: number, long: number, turn: number) => {
    const strip = new T.BoxGeometry(0.078, long, 0.02, 1, 4, 1).translate(0, -long / 2, 0), at = strip.attributes.position;
    // It lies on the chest and hangs straight from there.
    for (let i = 0; i < at.count; i++) { const down = -at.getY(i) / long; at.setZ(i, at.getZ(i) + 0.112 + 0.05 * Math.sin(Math.min(1, down * 1.5) * 1.57)); at.setX(i, at.getX(i) * (1 + 0.25 * down)); }
    return strip.rotateZ(turn).translate(x, -0.03, 0);
  };
  const parts = [loop(0.079, 0.032, 0.012, 0.3), loop(0.089, 0.034, -0.03, 0.42), end(-0.034, 0.34, -0.06), end(0.03, 0.26, 0.1)];
  const whole = mergeGeometries(parts); whole.computeVertexNormals(); return whole;
}

/** For a shader of something somebody `hold`s or has on: their numbers, and how a joint of theirs is turned and moved right now. */
export const JOINT = `
  ${told(JOINTS)} uniform sampler2D rows; uniform float tall, time; attribute vec2 hold;
  vec4 cell(int i) { return texelFetch(rows, ivec2(i, int(hold.x)), 0); } ${pose}
  vec4 swing(vec3 pose, int which) { vec4 q = told(which * 2, pose.x), r = told(which * 2, pose.y); return normalize(mix(q, dot(q, r) < 0. ? -r : r, pose.z)); }
  vec3 shift(vec3 pose, int which) { return mix(told(which * 2 + 1, pose.x).xyz, told(which * 2 + 1, pose.y).xyz, pose.z) * tall; }
  vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;

/** What people have on and give off in the cold: a scarf for most of them, and breath. One draw each, on the same moves the bodies play. */
export function wraps(scene: T.Scene, shared: Record<string, T.IUniform>, most: number) {
  const wool = scarf(), warm = new T.InstancedBufferGeometry(), held = [0, 1].map(() => new T.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute);
  warm.setIndex(wool.index); for (const name of ['position', 'normal', 'uv']) warm.setAttribute(name, wool.attributes[name]); warm.setAttribute('hold', held[0]); warm.instanceCount = 0;
  const worn = new T.Mesh(warm, new T.ShaderMaterial({
    uniforms: { ...shared, necks: { value: necks } },
    vertexShader: `${JOINT} uniform vec3 necks[2]; varying vec3 vAt, vN, vOwner; varying vec2 vUv; flat varying int vRow;
      void main() {
        int sex = int(cell(9).a + .5); vec3 p = pose(cell(1)), q_ = pose(cell(2)); float was = cell(10).x; vec4 stand = cell(0), q = swing(p, ${NECK}); // Over a coat it lies further out, and always clear of a collar behind.
        float coat = cell(10).z > .5 ? 1. : 0.; vec3 from = necks[sex] + position * (sex == 1 ? vec3(1.1, 1., 1.08) : vec3(1.)); from.xz += position.y > -.07 && position.z < .11 ? position.xz * .14 * coat : vec2(0.); from += vec3(0., .012 * smoothstep(0., -.08, position.z), .026 * coat * smoothstep(.1, .115, position.z) - .014 * smoothstep(0., -.08, position.z)); vec3 at = spin(q, from) + shift(p, ${NECK}), n = spin(q, normal);
        if (was > .002) at = mix(at, spin(swing(q_, ${NECK}), from) + shift(q_, ${NECK}), was);
        // Too far away to see, it shrinks into the collar.
        vec3 mid = spin(q, necks[sex]) + shift(p, ${NECK}); at = mix(mid, at, hold.y); float c = cos(stand.z), s = sin(stand.z); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
        at = turn * at * stand.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y); vAt = at; vN = turn * n; vUv = uv; vRow = int(hold.x); vOwner = vec3(stand.x, clamp(cameraPosition.y, 0., 1.7), stand.y); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `uniform sampler2D rows; uniform vec3 flash; varying vec3 vAt, vN, vOwner; varying vec2 vUv; flat varying int vRow; ${haze} ${thin}
      vec3 yarn(float which) { return which < .2 ? vec3(.5, .035, .04) : which < .38 ? vec3(.62, .34, .05) : which < .54 ? vec3(.62, .56, .46) : which < .7 ? vec3(.05, .16, .2) : which < .85 ? vec3(.07, .09, .26) : vec3(.1, .2, .1); }
      void main() {
        if (thin(vOwner, .8, 1.5) || thin(vAt, .75, 1.2)) discard;
        float seed = fract(float(vRow) * .754877), knit = .8 + .2 * sin(vUv.x * 150.) * smoothstep(9., 3., distance(cameraPosition, vAt)); vec3 n = normalize(vN), c = yarn(seed); if (!gl_FrontFacing) n = -n;
        if (fract(seed * 7.) > .45) c = mix(c, yarn(fract(seed * 3.7 + .3)), step(.62, fract(vUv.x * 9.)) * .8);
        vec4 a = texelFetch(rows, ivec2(4, vRow), 0), b = texelFetch(rows, ivec2(5, vRow), 0), d = texelFetch(rows, ivec2(6, vRow), 0);
        vec3 light = vec3(.05, .058, .1) * (.6 + .4 * n.y) + a.rgb * (.25 + .95 * max(dot(n, vec3(a.w, d.w, b.w)), 0.)) + b.rgb * (.12 + .9 * max(dot(n, d.xyz), 0.)) + flash * .4;
        gl_FragColor = vec4(hazy(c * light * knit * 1.5, vAt), 1.);
      }`,
  }));
  // A breath is three soft clouds that leave the mouth together and drift apart.
  const quad: number[] = [], sides: number[] = []; for (let k = 0; k < 3; k++) { const base = k * 4; quad.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); sides.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  const cloud = new T.InstancedBufferGeometry(); cloud.setAttribute('position', new T.Float32BufferAttribute(quad, 3)); cloud.setIndex(sides); cloud.setAttribute('hold', held[1]); cloud.instanceCount = 0;
  const breath = new T.Mesh(cloud, new T.ShaderMaterial({
    uniforms: { ...shared, mouths: { value: mouths } }, transparent: true, depthWrite: false,
    vertexShader: `${JOINT} uniform vec3 mouths[2]; varying vec2 on; varying vec4 c;
      void main() {
        float k = position.z, seed = fract(hold.x * .618), t = fract(time * (.23 + .06 * seed) + seed * 7.) * 2.6 - k * .06; on = position.xy; if (t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        int sex = int(cell(9).a + .5); vec3 p = pose(cell(1)); vec4 stand = cell(0), head = cell(9), q = swing(p, ${HEAD}); vec3 at = spin(q, mouths[sex]) + shift(p, ${HEAD}), out_ = spin(q, vec3(0., -.1, 1.)); float a = stand.z + head.x * head.z, go = 1. - (1. - t) * (1. - t);
        float c_ = cos(stand.z), s_ = sin(stand.z), ca = cos(a), sa = sin(a); at = mat3(c_, 0., -s_, 0., 1., 0., s_, 0., c_) * at * stand.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y);
        at += vec3(sa, 0., ca) * (.04 + (.34 + .07 * k) * go) + vec3(.05 * sin(k * 2.4 + seed * 9.), .1 * t * t + .025 * k * t, .05 * cos(k * 2.4 + seed * 9.)) * t + vec3(0., out_.y * .2 * go, 0.);
        vec4 e = viewMatrix * vec4(at, 1.); float away = -e.z; e.xy += on * (.035 + .15 * go * (.8 + .2 * k)); gl_Position = projectionMatrix * e;
        c = vec4((vec3(.2, .2, .28) + cell(4).rgb * .5 + cell(5).rgb * .4), .8 * smoothstep(0., .12, t) * (1. - t) * (1. - t) * hold.y * smoothstep(.5, 1.4, away)); }`,
    fragmentShader: 'varying vec2 on; varying vec4 c; void main() { float d = 1. - length(on); gl_FragColor = vec4(c.rgb, c.a * d * d * (3. - 2. * d) * step(0., d)); }',
  }));
  const all = [worn, breath]; all.forEach(mesh => { mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); }); breath.renderOrder = 8;
  const count = [0, 0];
  return {
    /** What is worn. The breath only shows out in the cold. */
    worn,
    clear() { count[0] = count[1] = 0; },
    /** far: how many metres away, for the eye. open: whether there is room for a scarf at all. */
    show(row: number, far: number, open: boolean) { if (open && row * 0.618 % 1 < 0.64 && far < 24 && count[0] < most) held[0].setXY(count[0]++, row, Math.min(1, (24 - far) / 4)); if (far < 15 && count[1] < most) held[1].setXY(count[1]++, row, Math.min(1, (15 - far) / 5)); },
    done() { all.forEach((mesh, i) => { const shape = mesh.geometry as T.InstancedBufferGeometry; mesh.visible = count[i] > 0; shape.instanceCount = count[i]; if (count[i]) { held[i].clearUpdateRanges(); held[i].addUpdateRange(0, count[i] * 2); held[i].needsUpdate = true; } }); },
  };
}
