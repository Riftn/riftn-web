import * as T from 'three';
import { HAND, held } from './arms';
import { haze, thin } from './light';

/** Phones, held low to read a message or held up to film whoever is speaking. */
type Span = [from: number, count: number, rate: number, speed: number];

/** For a vertex shader that knows the `time`: which two recorded poses a move is between right now, and how far. */
export const pose = `vec3 pose(vec4 move) { float f = mod((time - move.w) * move.z, move.y), f0 = floor(f); return vec3(move.x + f0, move.x + mod(f0 + 1., move.y), f - f0); }`;

/** Which rows of moves have a lit screen in front of a face, and how high and how far out it is held. */
export const glows = (spans: Record<'phone' | 'film', Span>[]) => spans.flatMap(({ phone, film }) => [new T.Vector4(phone[0], phone[0] + phone[1], 1.24, 0.27), new T.Vector4(film[0], film[0] + film[1], 1.86, 0.4)]);

/** All the phones in one draw: a dark slab with a lit screen, held in the palm of whoever `hold` names. */
export function phones(scene: T.Scene, shared: Record<string, T.IUniform>, most: number) {
  const slab = new T.InstancedBufferGeometry(), box = new T.BoxGeometry(0.076, 0.156, 0.009), hold = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
  slab.setIndex(box.index); for (const name of ['position', 'normal', 'uv']) slab.setAttribute(name, box.attributes[name]);
  slab.setAttribute('hold', hold); slab.instanceCount = 0;
  const material = new T.ShaderMaterial({
    uniforms: { ...shared, spots: { value: held.map(({ wrist, along, palm }) => wrist.clone().addScaledVector(along, 0.1).addScaledVector(palm, 0.034)) }, ways: { value: held.map(({ along, palm, side }) => new T.Matrix3().setFromMatrix4(new T.Matrix4().makeBasis(side, along, palm))) } },
    vertexShader: `uniform vec3 spots[2]; uniform mat3 ways[2]; attribute vec3 hold;
      uniform sampler2D moves, rows; uniform float tall, time;
      vec4 cell(int i) { return texelFetch(rows, ivec2(i, int(hold.x)), 0); } ${pose}
      vec3 grip(vec3 pose, vec3 from) {
        ivec2 a = ivec2(${HAND * 2}, int(pose.x)), b = ivec2(${HAND * 2}, int(pose.y)), next = ivec2(1, 0); vec4 q = texelFetch(moves, a, 0), r = texelFetch(moves, b, 0);
        q = normalize(mix(q, dot(q, r) < 0. ? -r : r, pose.z)); return from + 2. * cross(q.xyz, cross(q.xyz, from) + q.w * from) + mix(texelFetch(moves, a + next, 0).xyz, texelFetch(moves, b + next, 0).xyz, pose.z) * tall;
      }
      varying vec2 vUv; varying vec3 vAt, vHolo, vOwner; varying float vFace, vKind, vSeed;
      void main() {
        int own = int(hold.y + .5), kind = own / 2, sex = own - kind * 2; mat3 way = ways[sex]; vec4 stand = cell(0);
        vec3 at = grip(pose(cell(1)), spots[sex] + way * position * hold.z);
        float c = cos(stand.z), s = sin(stand.z); at = mat3(c, 0., -s, 0., 1., 0., s, 0., c) * at * stand.w + vec3(stand.x, 0., stand.y);
        vUv = uv; vAt = at; vFace = normal.z; vKind = float(kind); vHolo = cell(5).rgb; vSeed = fract(hold.x * .618); vOwner = vec3(stand.x, clamp(cameraPosition.y, 0., 1.7), stand.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vAt, vHolo, vOwner; varying float vFace, vKind, vSeed; ${haze} ${thin}
      float box(vec2 p, vec2 size, float round_) { vec2 d = abs(p) - size + round_; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - round_; }
      void main() {
        // Whoever stands right in front of the camera is let through, and so is what they hold.
        if (thin(vOwner, .8, 1.5) || thin(vAt, .75, 1.2)) discard;
        vec2 p = (vUv - .5) * vec2(.076, .156); vec3 c = vec3(.012, .013, .018);
        if (abs(vFace) > .5 && box(p, vec2(.038, .078), .011) > 0.) discard;
        float soft = max(fwidth(p.y), .0004);
        if (vFace > .5) {
          vec3 lit;
          if (vKind > .5) {
            // Filming: the speaker in their own light, a red dot and the shutter.
            vec3 tint = vHolo / max(max(vHolo.r, max(vHolo.g, vHolo.b)), .05); vec2 q = p - vec2(0., .012);
            float bust = min(length(q * vec2(1.15, 1.)) - .014, box(q + vec2(0., .04), vec2(.026, .022), .018));
            lit = mix(vec3(.05, .05, .11), vec3(.2, .11, .16), vUv.y) + tint * (.16 * exp(-max(bust, 0.) * 70.) + .95 * smoothstep(soft, -soft, bust));
            lit = mix(lit, vec3(1.6), smoothstep(soft, -soft, abs(length(p + vec2(0., .06)) - .0065) - .0012)); lit = mix(lit, vec3(1.9, .1, .1), smoothstep(soft, -soft, length(p - vec2(0., .066)) - .0028));
          } else {
            // Reading: a chat.
            lit = vec3(.1, .13, .2); float line = floor(p.y / .017), mine = step(.5, fract(sin(line * 12.9 + vSeed * 40.) * 437.)), wide = .012 + .012 * fract(sin(line * 7.3 + vSeed * 90.) * 91.);
            float say = box(vec2(p.x - (mine * 2. - 1.) * (.032 - wide), (fract(p.y / .017) - .5) * .017), vec2(wide, .006), .004);
            lit = mix(lit, mix(vec3(.55, .6, .72), vec3(.25, .5, 1.25), mine), smoothstep(soft, -soft, say) * step(abs(p.y), .062));
          }
          c = mix(c, lit * 1.5, smoothstep(soft, -soft, box(p, vec2(.0352, .0752), .009)));
        } else if (vFace < -.5) {
          // The back, with its lenses.
          c = vec3(.03, .034, .05) + vHolo * .05; vec2 q = p - vec2(-.02, .055); float lens = min(length(q), min(length(q + vec2(0., .02)), length(q - vec2(.018, -.01)))) - .0075;
          c = mix(c, vec3(.005), smoothstep(soft, -soft, lens)) + vec3(.12) * smoothstep(soft, -soft, abs(lens) - .0006);
        }
        gl_FragColor = vec4(hazy(c, vAt), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(slab, material); mesh.frustumCulled = false; mesh.visible = false; scene.add(mesh);
  let count = 0;
  return {
    mesh,
    clear() { count = 0; },
    /** `size` lets a phone come out of a pocket instead of popping up. */
    show(row: number, sex: 0 | 1, filming: boolean, size: number) { if (count < most) hold.setXYZ(count++, row, sex + (filming ? 2 : 0), size); },
    done() { mesh.visible = count > 0; slab.instanceCount = count; if (count) { hold.clearUpdateRanges(); hold.addUpdateRange(0, count * 3); hold.needsUpdate = true; } },
  };
}
