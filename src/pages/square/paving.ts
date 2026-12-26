import * as T from 'three';
import { ground } from './ground';
import { haze, type Lights } from './light';
import { fading } from './fading';
import { shine, type Stones } from './stone';
import { MIRROR } from './crowd';
import { planted } from './beds';
import { wave } from './voice';
import { lying, seasonal, WHITE, winter } from './season';

/** Which way the lamps lie from every couple of paces, for the glints and the shape of each stone. */
function ways({ lamps }: Lights, [west, east, far, near]: number[]) {
  const w = 120, h = 96, data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = west + (i + 0.5) / w * (east - west), z = far + (j + 0.5) / h * (near - far); let sx = 0, sz = 0, sum = 0.02;
    for (const lamp of lamps) { const dx = lamp.x - x, dz = lamp.z - z, d = Math.sqrt(dx * dx + dz * dz + lamp.y * lamp.y), k = 1 / (d * d); sx += dx / d * k; sz += dz / d * k; sum += k; }
    data.set([sx / sum * 127 + 128, sz / sum * 127 + 128, Math.min(255, sum * 1400), 255], (j * w + i) * 4);
  }
  const map = new T.DataTexture(data, w, h); map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true;
  return map;
}

/**
 * The ground: old cobbles with bands of granite, wet from the rain, and the
 * lawn beyond the kerb. The light on it is one picture made ahead of time.
 */
export function paving(shared: Stones, light: Lights, { shape, fallen, field, carpet, mirror, rest, voice }: {
  shape: { points: number[]; index: number[] }; fallen: T.Texture; field: number[]; carpet: T.Texture; mirror: number; rest: boolean; voice: Record<string, T.IUniform>;
}) {
  const [west, east, far, near] = field, many = light.places.length;
  const target = mirror ? new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 2, resolveDepthBuffer: false }) : null;
  const uniforms = {
    ...shared, fallen: { value: fallen }, carpet: { value: carpet }, field: { value: new T.Vector4(west, far, east - west, near - far) }, ways: { value: ways(light, field) }, flash: light.flash,
    seen: { value: target?.texture ?? null }, onto: { value: new T.Matrix4() }, mirrored: { value: mirror ? 1 : 0 },
    places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches }, ...voice,
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: 'uniform mat4 onto; varying vec3 vAt; varying vec4 vSeen; void main() { vAt = position; vSeen = onto * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones, leans; uniform sampler2D fallen, ways, seen; uniform vec3 flash; uniform vec4 field; uniform float mirrored, time;
      uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}]; varying vec3 vAt; varying vec4 vSeen; ${haze} ${shine} ${wave} ${planted} ${winter ? lying(many) : ''}
      void main() {
        vec2 p = vAt.xz, px_ = dFdx(p), py_ = dFdy(p), q = (p - vec2(0., ${ground.z.toFixed(1)})) / vec2(${ground.rx.toFixed(1)}, ${ground.rz.toFixed(1)}); float out_ = length(q), away = distance(cameraPosition, vAt), edge = abs(px_.x) + abs(py_.x) + abs(px_.y) + abs(py_.y) + .004; // measured up here, because a branch that measures is run for every dot, needed or not
        vec3 v = normalize(cameraPosition - vAt), lamp = texture2D(ways, (p - field.xy) / field.zw).rgb, light = texture2D(fallen, (p - field.xy) / field.zw).rgb; light *= light * 2.; light *= 1.12 + .75 * smoothstep(.18, 1.1, light.r); light += flash * .55;
        vec2 from = (lamp.xy - .502) * 2.; bool front = abs(p.x) < 13.4 && p.y < -38., lawn = out_ > 1.03 && !front;
        vec3 c, n = vec3(0., 1., 0.), sum; float wet = 0., gloss = .5;
        if (lawn) {${winter ? `
          // Snow over the grass, blown into soft heaps, with the beds and the foot of every tree showing through as rises in it.
          vec3 soft = textureGrad(leans, vec3(p / 6.3, 5.), px_ / 6.3, py_ / 6.3).rgb; n = normalize(vec3((soft.x - .5) * .5 + .5 * (cloudy(p * .5 + 1.) - .5), 1., (soft.y - .5) * .5 + .5 * (cloudy(p.yx * .5 + 5.) - .5)));
          c = ${WHITE} * (.86 + .2 * cloudy(p * .8)); vec4 under = textureLod(carpet, (p - field.xy) / field.zw, 0.); c = mix(c, vec3(.2, .15, .1), .5 * smoothstep(.72, 1., under.a * (.8 + .3 * cloudy(p * 2.3)))); light += beneath(out_) * under.a * .3;
          vec3 plot = bed(p, q, out_); light *= 1. - .5 * plot.z; if (plot.x > -.3) { float heap = smoothstep(-.12, .3, plot.x); light *= .72 + .28 * smoothstep(.0, .1 + edge, abs(plot.x + .05)); c *= 1. + .12 * heap; }
          light = light * (.85 + .5 * dot(n.xz, from)) + vec3(.028, .032, .06);
          sum = c * light;` : `
          vec3 a = textureGrad(stones, vec3(p / 3.1, 5.), px_ / 3.1, py_ / 3.1).rgb, b = textureGrad(stones, vec3(p.yx / 7.7 + .3, 5.), px_.yx / 7.7, py_.yx / 7.7).rgb, lean = textureGrad(leans, vec3(p / 3.1, 5.), px_ / 3.1, py_ / 3.1).rgb;
          float g = dot(a, vec3(.3, .6, .1)) * .6 + dot(b, vec3(.3, .6, .1)) * .4; c = vec3(.17, .3, .07) * pow(g * 3.4, 1.5) * (.6 + .7 * cloudy(p * .35)); n = normalize(vec3(lean.x - .5, 1.1, lean.y - .5));
          // Leaves lie round every tree, thickest at its foot. From further off they run together into one colour.
          vec4 under = textureLod(carpet, (p - field.xy) / field.zw, 0.);
          if (under.a > .03) {
            float broken = min(under.a * (.75 + 1.1 * cloudy(p * .8 + 3.)), 1.), soft = clamp(edge * 4., .03, .5), blur = smoothstep(.03, .16, edge); vec3 low = flake(mat2(.8, .6, -.6, .8) * p * 8.3, soft, .4), top = flake(mat2(.4, -.917, .917, .4) * p * 9.7 + 4.4, soft, .42);
            c = mix(c, c * .55, broken * .6); light += beneath(out_) * under.a * (.55 + .9 * cloudy(p * .5));
            c = mix(c, under.rgb * (.26 + .56 * low.z), mix(low.x * step(low.y, broken), broken * .62, blur)); c = mix(c, mix(under.rgb, vec3(.5, .2, .06), step(.8, top.z) * .7) * (.42 + .62 * top.z), mix(top.x * step(top.y, broken * .85), broken * .5, blur));
          }
          vec3 plot = bed(p, q, out_); light *= 1. - .62 * plot.z;
          if (plot.x > -.2) {
            float in_ = smoothstep(-edge * .6, edge * .6, plot.x), rim = smoothstep(.09 + edge, .09, abs(plot.x + .02)); vec3 low = flake(p * 6.5, clamp(edge * 3.2, .03, .5), .4), petals = bloom(plot.y);
            vec3 soil = mix(vec3(.035, .024, .017) * (.6 + g * 2.5), vec3(.05, .1, .03), .6); soil = mix(soil, petals * (.25 + .5 * low.z), mix(low.x, .45, smoothstep(.04, .2, edge)) * smoothstep(12., 22., away));
            c = mix(c, soil, in_); c = mix(c, vec3(.3, .27, .25) * (.6 + g * 1.6), rim);
          }
          light *= .75 + .6 * dot(n.xz, from) + .25 * cloudy(p * 9.);
          sum = c * light;`}
          for (int i = 0; i < ${many}; i++) { float r = distance(places[i].xyz, vAt) / reaches[i]; if (r < 4.5 && places[i].w > .01) sum += c * tints[i] * places[i].w * .8 / (1. + r * r * 3.) * (1. - r / 4.5); }
        } else {
          // Granite runs in rings, in spokes between them, round every corner, and down the middle to the stairs. Cobbles fill the rest.
          float ring = min(min(abs(out_ - .34), abs(out_ - .7)), abs(out_ - 1.012)) * 31., path = abs(p.x) - 2.7;
          bool way = path < 0. && p.y < 11.; float slab = max(smoothstep(.36 + edge, .36, ring), max(way ? 1. : 0., front ? 1. : 0.)), line = way || front ? smoothstep(.17 + edge, .17, abs(path + .17)) : 0.;
          float turn = atan(q.x, q.y) * 3.8197 + .5, spoke = abs(fract(turn) - .5) * length(p - vec2(0., ${ground.z.toFixed(1)})) / 3.8197, tone_ = 1.;
          if (!way && !front && out_ < 1.012) {
            if (out_ > .34) slab = max(slab, smoothstep(.2 + edge, .2, spoke));
            // Every other field is laid in a darker stone.
            tone_ = mod(floor(turn - .5) + (out_ > .7 ? 1. : 0.), 2.) < .5 || out_ < .34 ? 1.12 : .74;
          }
          for (int i = 0; i < ${many}; i++) { float size = reaches[i] / 7.5, d = length(p - places[i].xz) / size; if (d < 4.6) { slab = max(slab, smoothstep(4.35 + edge, 4.35, d)); line = max(line, smoothstep(.13 + edge, .13, abs(d - 4.2))); if (d < 4.2) line = min(line, smoothstep(.13 + edge, .13, abs(d - 4.2))); } }
          vec2 flat_ = p / 2.9, set = p / 3.3; vec3 lean = vec3(.502, .502, .5), cobble = vec3(0.), granite = vec3(0.), lean1 = lean;
          // Most places are one or the other, and only that one is looked up.
          if (slab < .996) { cobble = textureGrad(stones, vec3(set, 0.), px_ / 3.3, py_ / 3.3).rgb; lean = textureGrad(leans, vec3(set, 0.), px_ / 3.3, py_ / 3.3).rgb; }
          if (slab > .004) { granite = textureGrad(stones, vec3(flat_, 1.), px_ / 2.9, py_ / 2.9).rgb; lean1 = textureGrad(leans, vec3(flat_, 1.), px_ / 2.9, py_ / 2.9).rgb; }
          lean = mix(lean, lean1, slab); float high = lean.z;
          float broad = cloudy(p * .11 + 4.) * .55 + cloudy(p * .31) * .3 + cloudy(p * 1.1) * .15;
          c = mix(cobble * vec3(2.3, 2.1, 2.) * (.75 + .5 * cloudy(p * 1.7 + 9.)) * tone_, granite * vec3(2.6, 2.5, 2.4) * mix(1., .55, line), slab) * (.72 + .5 * broad);
          // Rain gathers in the joints first, then in the low places.
          float pool = smoothstep(.5, .66, broad + (1. - high) * .16 - slab * .035); wet = max(pool, .3 * smoothstep(.62, .3, high));
          c *= mix(.9, .5, wet); vec2 tip = (lean.xy - .502) * mix(1.5, .05, pool) / (1. + away * .03); n = normalize(vec3(tip.x, 1., -tip.y)); if (!way) n = normalize(vec3(tip.x, 1., tip.y));
          ${seasonal(`// Snow fills the joints first, then covers the stones. Where feet have been the wet stone looks out.
          vec3 hill = blown(p, edge), feet = away < 22. ? trodden(p) * smoothstep(22., 9., away) : vec3(0.); float level = lying(p, out_) - high * .72 - .02 + hill.z * .3, white = smoothstep(.0, .035 + edge * 2.5, level); if (front) white *= .35 + .65 * smoothstep(5., 9., abs(p.x) + 2. * cloudy(p));
          feet *= smoothstep(.75, .25, level); // where many have been
          // Stone in the shade of its edge, and a thin blue rim where it starts.
          c *= 1. - .4 * smoothstep(-.16, 0., level) * (1. - white);
          vec3 drift = normalize(vec3(-hill.x * 2.6 + tip.x * .2 + feet.x * .8, 1., -hill.y * 2.6 + feet.y * .8)); c = mix(c, ${WHITE} * (.9 + .25 * hill.z) * mix(vec3(.62, .7, .86), vec3(1.), smoothstep(.0, .3, level)) * (1. - .22 * feet.z), white); n = normalize(mix(n, drift, white)); wet *= 1. - white; pool *= 1. - white; high = mix(high, .62, white);`)}
          // What a host says runs out over the stones, and the water on them stirs.
          vec2 gone = p - speaker.xy; float run = length(gone) / speaker.z; vec2 said_ = run < 15. ? wave(run) : vec2(0.); float rise = (run - spoken.w / 6.) * speaker.z * 15. - time * 60., thin_ = smoothstep(.16, .03, edge) * said_.x;
          n = normalize(n + vec3(gone.x, 0., gone.y) / max(run * speaker.z, .1) * (said_.y * .1 + cos(rise) * thin_ * .07));
          float open = mix(1., smoothstep(.12, .62, high), .75 * (1. - pool)); light *= open * (1. + 1.7 * dot(n.xz, from));${seasonal(`
          // The lamps are warm, but what snow gets from the sky is blue, and a little red from where the sun went.
          light += white * (vec3(.012, .03, .085) * n.y + vec3(.11, .035, .06) * max(dot(n, vec3(-.35, .3, -.88)), 0.));
          light /= 1. + white * .42 * max(light.r - .25, 0.); // right under a lamp it would burn out`)}
          float sheen = mix(30., 260., pool), much = mix(.05, .5, wet); vec3 glint = vec3(0.);
          vec3 way_ = normalize(vec3(from.x, .42, from.y)), h = normalize(way_ + v); glint += light * pow(max(dot(n, h), 0.), sheen) * much * 5.;
          sum = c * light;
          for (int i = 0; i < ${many}; i++) {
            vec3 to = places[i].xyz - vAt; float d = length(to), r = d / reaches[i]; if (r > 4.5 || places[i].w < .01) continue;
            to /= d; float fall = places[i].w * 1.9 / (1. + r * r * 3.) * (1. - r / 4.5);
            sum += c * tints[i] * fall * max(dot(n, to), 0.) * open * 1.5; glint += tints[i] * fall * pow(max(dot(n, normalize(to + v)), 0.), sheen * .6) * much * 1.4;
          }
          float graze = .025 + .975 * pow(1. - clamp(v.y, 0., 1.), 5.); graze = mix(graze * .62, graze, wet) * mix(.6, 1., open)${seasonal(' * (1. - .94 * white)')};
          vec3 dull = mix(sum, vec3(.09, .075, .13) + light * .12, clamp(graze, 0., .6));
          if (mirrored > 0.${seasonal(' && white < .97')}) {
            vec2 at = vSeen.xy / vSeen.w + vec2(n.x, n.z * 2.2) * mix(.075, .03, pool) / (1. + away * .06); float soft = mix(3.4, .4, pool) - log2(1. + away * .05);
            vec3 back = vec3(0.);
            // Wet stone pulls every light into a long streak that runs towards you.
            for (int i = 0; i < 4; i++) { float k = float(i); back += min(textureLod(seen, at + vec2(0., (k * k * .5 + k * .5) * mix(.03, .006, pool)), max(soft + k * .45, 0.)).rgb, vec3(9.)) * (.4 - .1 * k); }
            sum = mix(dull, mix(sum, back, clamp(graze * 1.25 + wet * .04 + pool * .085, 0., .85)), mirrored);
          } else sum = dull;
          sum += glint + spoken.rgb * said_.x * sqrt(said_.x) * (.075 + c * 3.3 + wet * .24) * (1. + .5 * sin(rise) * thin_);
        }
        ${seasonal(`// Here and there a crystal throws a lamp straight back at you, another one with every step.
        if (away < 26. && (lawn || wet < .02)) sum += glitter(p, v, edge) * (light + .1) * 2.;`)}
        gl_FragColor = vec4(hazy(sum, vAt), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.Float32BufferAttribute(shape.points, 3)); geometry.setIndex(shape.index);
  const mesh = new T.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = 4; // after all that stands on it
  const twin = new T.PerspectiveCamera(), size = new T.Vector2(); let turn = 0;
  twin.matrixAutoUpdate = false; twin.layers.set(MIRROR);
  const mirrored = fading(uniforms.mirrored, target ? 1 : 0);
  return {
    mesh,
    /** Draws the square upside down, the way a puddle sees it. */
    reflect(renderer: T.WebGLRenderer, scene: T.Scene, eye: T.PerspectiveCamera, time: number) {
      // On its way out the last picture stays where it lies.
      if (!mirrored.step(time) || !target) return;
      renderer.getDrawingBufferSize(size); const w = Math.max(64, Math.round(size.x * mirror)), h = Math.max(64, Math.round(size.y * mirror));
      // The picture from a moment ago still lies in the right place on the ground.
      if (target.width !== w || target.height !== h) target.setSize(w, h); else if (rest && ++turn % 2) return;
      // A flipped world turns every face inside out, so the picture is flipped back left to right instead.
      eye.updateMatrixWorld(); const { elements } = eye.matrixWorld, at = new T.Vector3(elements[12], -elements[13], elements[14]), ahead = new T.Vector3(-elements[8], elements[9], -elements[10]), up = new T.Vector3(elements[4], -elements[5], elements[6]);
      twin.position.copy(at); twin.up.copy(up); twin.lookAt(ahead.add(at)); twin.updateMatrix(); twin.updateMatrixWorld(true); twin.projectionMatrix.copy(eye.projectionMatrix); twin.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
      uniforms.onto.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(twin.projectionMatrix).multiply(twin.matrixWorldInverse);
      const before = renderer.getRenderTarget(); mesh.visible = false; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, twin); renderer.setRenderTarget(before); mesh.visible = true;
    },
    shine: mirrored.set,
    dispose() { target?.dispose(); uniforms.ways.value.dispose(); carpet.dispose(); },
  };
}
