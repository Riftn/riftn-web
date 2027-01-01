import * as T from 'three';
import { CUP, HAND, held } from './arms';
import { haze, thin } from './light';
import { festive } from './season';
import { JOINT } from './wraps';

/** Something hot to hold on to: every cup in one draw, and what steams off them in another. */
export function cups(scene: T.Scene, shared: Record<string, T.IUniform>, most: number) {
  const { high, wide } = CUP, half = high / 2, brim = half - 0.013;
  const outline = [[0, -half], [wide * 0.8, -half], [wide * 0.83, -half + 0.004], [wide * 1.08, half - 0.004], [wide * 1.13, half - 0.001], [wide * 1.08, half + 0.001], [wide * 1.02, half - 0.003], [wide, brim], [0, brim]].map(([x, y]) => new T.Vector2(x, y));
  const turned = new T.LatheGeometry(outline, 18), hold = new T.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
  const cup = new T.InstancedBufferGeometry(); cup.setIndex(turned.index); cup.setAttribute('position', turned.attributes.position); cup.setAttribute('normal', turned.attributes.normal); cup.setAttribute('hold', hold); cup.instanceCount = 0;
  const uniforms = {
    ...shared, spots: { value: held.map(({ wrist, along, palm, side }) => wrist.clone().addScaledVector(along, CUP.along).addScaledVector(palm, CUP.palm).addScaledVector(side, 0.004)) },
    ways: { value: held.map(({ along, palm, side }) => new T.Matrix3().setFromMatrix4(new T.Matrix4().makeBasis(along, side, palm.clone().negate()))) },
  };
  const within = `${JOINT} uniform vec3 spots[2]; uniform mat3 ways[2];
    mat3 round_(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }`;
  const mugs = new T.Mesh(cup, new T.ShaderMaterial({
    uniforms,
    vertexShader: `${within} varying vec3 vAt, vN, vLay, vOwner; flat varying int vRow;
      void main() {
        int sex = int(cell(9).a + .5); vec3 p = pose(cell(1)); vec4 stand = cell(0), q = swing(p, ${HAND}); mat3 turn = round_(stand.z);
        vAt = turn * (spin(q, spots[sex] + ways[sex] * position * hold.y) + shift(p, ${HAND})) * stand.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y); vN = turn * spin(q, ways[sex] * normal);
        vLay = position; vRow = int(hold.x); vOwner = vec3(stand.x, clamp(cameraPosition.y, 0., 1.7), stand.y); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.);
      }`,
    fragmentShader: `uniform sampler2D rows; uniform vec3 flash; varying vec3 vAt, vN, vLay, vOwner; flat varying int vRow; ${haze} ${thin}
      void main() {
        if (thin(vOwner, .8, 1.5) || thin(vAt, .75, 1.2)) discard;
        float seed = fract(float(vRow) * .754877), r = length(vLay.xz), up = (vLay.y + ${half.toFixed(4)}) / ${high.toFixed(4)}, round = atan(vLay.z, vLay.x) / 6.2832 + .5, near = smoothstep(9., 4., distance(cameraPosition, vAt)); vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), c; float gloss = .25;
        if (vLay.y < ${(brim + 0.0006).toFixed(4)} && n.y > .5 && r < ${(wide * 1.01).toFixed(4)}) {
          // Chocolate, and what floats in it.
          float one = length(vLay.xz - vec2(.011, .004)), two = length(vLay.xz + vec2(.012, -.007)), three = length(vLay.xz - vec2(-.003, -.016)), sweet = min(one, min(two, three));
          c = mix(vec3(.075, .028, .013) + .05 * smoothstep(.028, .037, r), vec3(.9, .84, .8) * (1. - .3 * smoothstep(.004, .0095, sweet)), smoothstep(.0098, .0088, sweet)); gloss = .5;
        } else {
          ${festive ? `// Knitwear round a cup: a zigzag between two rows of stitches.
          vec3 base = seed < .55 ? vec3(.5, .02, .025) : seed < .8 ? vec3(.02, .15, .075) : vec3(.72, .66, .56), other = seed < .8 ? vec3(.8, .76, .7) : vec3(.5, .02, .025);
          float a = round * 12., zig = abs(fract(a) - .5) * 2., wave = smoothstep(.075, .05, abs(up - .5 - (zig - .5) * .26)), dots = smoothstep(.2, .14, length(vec2(fract(a * 2.) - .5, (abs(up - .5) - .3) * 7.)));
          c = mix(base, other, max(max(wave, dots), smoothstep(.93, .95, up)) * mix(.8, 1., near));` : `// A paper cup in a brown sleeve.
          float sleeve = step(.2, up) * step(up, .68); c = mix(vec3(.75, .73, .7), vec3(.27, .15, .08) * (.85 + .15 * sin(round * 440.) * near), sleeve);`}
        }
        vec4 a_ = texelFetch(rows, ivec2(4, vRow), 0), b = texelFetch(rows, ivec2(5, vRow), 0), d = texelFetch(rows, ivec2(6, vRow), 0); vec3 one_ = vec3(a_.w, d.w, b.w);
        vec3 light = vec3(.05, .058, .1) * (1. + .5 * n.y) + a_.rgb * (.25 + .95 * max(dot(n, one_), 0.)) + b.rgb * (.12 + .9 * max(dot(n, d.xyz), 0.)) + flash * .4;
        vec3 shine = a_.rgb * pow(max(dot(n, normalize(v + one_)), 0.), 40.) + b.rgb * pow(max(dot(n, normalize(v + d.xyz)), 0.), 40.) + vec3(.1, .09, .14) * pow(1. - max(dot(n, v), 0.), 4.);
        gl_FragColor = vec4(hazy(c * light * 1.5 + shine * gloss, vAt), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // Three soft wisps a cup, each on its own way up.
  const quad: number[] = [], sides: number[] = []; for (let k = 0; k < 3; k++) { const base = k * 4; quad.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); sides.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  const wisps = new T.InstancedBufferGeometry(); wisps.setAttribute('position', new T.Float32BufferAttribute(quad, 3)); wisps.setIndex(sides); wisps.setAttribute('hold', hold); wisps.instanceCount = 0;
  const steam = new T.Mesh(wisps, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `${within} varying vec2 on; varying vec4 c;
      void main() {
        int sex = int(cell(9).a + .5); vec3 p = pose(cell(1)); vec4 stand = cell(0); float k = position.z, seed = fract(hold.x * .618), t = fract(time * (.34 + .05 * seed) + k / 3. + seed * 5.); on = position.xy;
        vec3 at = round_(stand.z) * (spin(swing(p, ${HAND}), spots[sex] + ways[sex] * vec3(0., ${half.toFixed(4)}, 0.)) + shift(p, ${HAND})) * stand.w + vec3(stand.x, fract(cell(10).y) * 16., stand.y);
        at += vec3(.03 * sin(t * 5. + k * 2.1 + seed * 9.) * t, .01 + .27 * t, .03 * cos(t * 4. + k * 2.1 + seed * 7.) * t); vec4 e = viewMatrix * vec4(at, 1.); float away = -e.z; e.xy += on * vec2(.022 + .045 * t, .035 + .06 * t); gl_Position = projectionMatrix * e;
        c = vec4(vec3(.24, .24, .3) + cell(4).rgb * .5 + cell(5).rgb * .4, .42 * smoothstep(0., .15, t) * (1. - t) * (1. - t) * hold.y * smoothstep(.5, 1.4, away) * smoothstep(16., 11., away)); }`,
    fragmentShader: 'varying vec2 on; varying vec4 c; void main() { float d = 1. - length(on); gl_FragColor = vec4(c.rgb, c.a * d * d * (3. - 2. * d) * step(0., d)); }',
  }));
  const all = [mugs, steam]; all.forEach(mesh => { mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh); }); steam.renderOrder = 8;
  let count = 0;
  return {
    all,
    clear() { count = 0; },
    /** `size` lets a cup come out of nowhere without anybody noticing. */
    show(row: number, size: number) { if (count < most) hold.setXY(count++, row, size); },
    done() { all.forEach(mesh => { mesh.visible = count > 0; (mesh.geometry as T.InstancedBufferGeometry).instanceCount = count; }); if (count) { hold.clearUpdateRanges(); hold.addUpdateRange(0, count * 2); hold.needsUpdate = true; } },
  };
}
