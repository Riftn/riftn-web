import * as T from 'three';
import { ground } from './ground';
import { haze, type Lights } from './light';
import { shine, type Stones } from './stone';
import { MIRROR } from './crowd';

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
export function paving(shared: Stones, light: Lights, { shape, fallen, field, mirror, fine }: {
  shape: { points: number[]; index: number[] }; fallen: T.Texture; field: number[]; mirror: number; fine: boolean;
}) {
  const [west, east, far, near] = field, many = light.places.length;
  const target = mirror ? new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: fine ? 4 : 2 }) : null;
  const uniforms = {
    ...shared, fallen: { value: fallen }, field: { value: new T.Vector4(west, far, east - west, near - far) }, ways: { value: ways(light, field) },
    seen: { value: target?.texture ?? null }, onto: { value: new T.Matrix4() }, mirrored: { value: mirror ? 1 : 0 },
    places: { value: light.places }, tints: { value: light.tints }, reaches: { value: light.reaches },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: 'uniform mat4 onto; varying vec3 vAt; varying vec4 vSeen; void main() { vAt = position; vSeen = onto * vec4(position, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones, leans; uniform sampler2D fallen, ways, seen; uniform vec4 field; uniform float mirrored, time;
      uniform vec4 places[${many}]; uniform vec3 tints[${many}]; uniform float reaches[${many}]; varying vec3 vAt; varying vec4 vSeen; ${haze} ${shine}
      void main() {
        vec2 p = vAt.xz, q = (p - vec2(0., ${ground.z.toFixed(1)})) / vec2(${ground.rx.toFixed(1)}, ${ground.rz.toFixed(1)}); float out_ = length(q), away = distance(cameraPosition, vAt);
        vec3 v = normalize(cameraPosition - vAt), lamp = texture2D(ways, (p - field.xy) / field.zw).rgb, light = texture2D(fallen, (p - field.xy) / field.zw).rgb; light *= light * 2.; light *= 1.12 + .75 * smoothstep(.18, 1.1, light.r);
        vec2 from = (lamp.xy - .502) * 2.; bool front = abs(p.x) < 13.4 && p.y < -38., lawn = out_ > 1.036 && !front;
        vec3 c, n = vec3(0., 1., 0.), sum; float wet = 0., gloss = .5;
        if (lawn) {
          vec3 a = texture(stones, vec3(p / 3.1, 5.)).rgb, b = texture(stones, vec3(p.yx / 7.7 + .3, 5.)).rgb, lean = texture(leans, vec3(p / 3.1, 5.)).rgb;
          float g = dot(a, vec3(.3, .6, .1)) * .6 + dot(b, vec3(.3, .6, .1)) * .4; c = vec3(.17, .3, .07) * pow(g * 3.4, 1.5) * (.6 + .7 * cloudy(p * .35)); n = normalize(vec3(lean.x - .5, 1.1, lean.y - .5));
          light *= .75 + .6 * dot(n.xz, from) + .25 * cloudy(p * 9.);
          sum = c * light; for (int i = 0; i < ${many}; i++) if (places[i].w > .01) { float d = distance(places[i].xyz, vAt); sum += c * tints[i] * places[i].w * .8 / (1. + pow(d / reaches[i], 2.) * 3.) * max(0., 1. - d / (reaches[i] * 4.5)); }
        } else {
          // Granite runs in rings, in spokes between them, round every corner, and down the middle to the stairs. Cobbles fill the rest.
          float px = fwidth(out_) + .0001, ring = min(min(abs(out_ - .34), abs(out_ - .7)), abs(out_ - 1.012)) * 31., path = abs(p.x) - 2.7; float edge = fwidth(p.x) + fwidth(p.y) + .004;
          bool way = path < 0. && p.y < 11.; float slab = max(smoothstep(.36 + edge, .36, ring), max(way ? 1. : 0., front ? 1. : 0.)), line = way || front ? smoothstep(.17 + edge, .17, abs(path + .17)) : 0.;
          float turn = atan(q.x, q.y) * 3.8197 + .5, spoke = abs(fract(turn) - .5) * length(p - vec2(0., ${ground.z.toFixed(1)})) / 3.8197, tone_ = 1.;
          if (!way && !front && out_ < 1.012) {
            if (out_ > .34) slab = max(slab, smoothstep(.2 + edge, .2, spoke));
            // Every other field is laid in a darker stone.
            tone_ = mod(floor(turn - .5) + (out_ > .7 ? 1. : 0.), 2.) < .5 || out_ < .34 ? 1.12 : .74;
          }
          for (int i = 0; i < ${many}; i++) { float size = reaches[i] / 7.5, d = length(p - places[i].xz) / size; if (d < 4.6) { slab = max(slab, smoothstep(4.35 + edge, 4.35, d)); line = max(line, smoothstep(.13 + edge, .13, abs(d - 4.2))); if (d < 4.2) line = min(line, smoothstep(.13 + edge, .13, abs(d - 4.2))); } }
          vec2 flat_ = p / 2.9, set = p / 3.3; vec3 lean0 = texture(leans, vec3(set, 0.)).rgb, lean1 = texture(leans, vec3(flat_, 1.)).rgb, lean = mix(lean0, lean1, slab);
          vec3 cobble = texture(stones, vec3(set, 0.)).rgb, granite = texture(stones, vec3(flat_, 1.)).rgb; float high = lean.z;
          float broad = cloudy(p * .11 + 4.) * .55 + cloudy(p * .31) * .3 + cloudy(p * 1.1) * .15;
          c = mix(cobble * vec3(2.3, 2.1, 2.) * (.75 + .5 * cloudy(p * 1.7 + 9.)) * tone_, granite * vec3(2.6, 2.5, 2.4) * mix(1., .55, line), slab) * (.72 + .5 * broad);
          // Rain gathers in the joints first, then in the low places.
          float pool = smoothstep(.55, .7, broad + (1. - high) * .16 - slab * .035); wet = max(pool, .3 * smoothstep(.62, .3, high));
          c *= mix(.9, .5, wet); vec2 tip = (lean.xy - .502) * mix(1.5, .05, pool) / (1. + away * .03); n = normalize(vec3(tip.x, 1., -tip.y)); if (!way) n = normalize(vec3(tip.x, 1., tip.y));
          // Leaves have blown in from the trees, most of them against the kerb.
          float blown = away < 22. ? (pow(smoothstep(.45, 1.02, out_), 2.) * .42 + .035) * smoothstep(.2, .75, cloudy(p * .45 + 2.)) : 0.;
          if (blown > 0.) for (int k = 0; k < 2; k++) {
            vec2 s = p * (k == 0 ? 4.1 : 5.7) + float(k) * 7.3, cell = floor(s); float roll = grain(cell + .5); if (roll > blown) continue;
            float a = grain(cell + 3.1) * 6.283, size = .75 + .5 * grain(cell + 9.7); vec2 d = (fract(s) - .5 - (vec2(grain(cell + 5.3), grain(cell + 7.9)) - .5) * .4) * mat2(cos(a), sin(a), -sin(a), cos(a)) / size;
            float rib = abs(d.y), shape_ = .13 * (1. - pow(abs(d.x) / .3, 2.)) * (1. + .12 * sin(d.x * 70.)) - rib, there = smoothstep(-.006 - fwidth(s.x), .006 + fwidth(s.x) * .5, shape_) * smoothstep(22., 12., away);
            vec3 tone = mix(vec3(.36, .16, .035), vec3(.4, .29, .05), grain(cell + 11.3)) * (.6 + .6 * grain(cell + 13.7)) * (1. - .4 * smoothstep(.014, .0, rib)); c = mix(c, tone, there); wet = mix(wet, .12, there); pool *= 1. - there; high = mix(high, .9, there); n = normalize(mix(n, normalize(vec3(sin(a) * .25, 1., cos(a) * .25)), there));
          }
          float open = mix(1., smoothstep(.12, .62, high), .75 * (1. - pool)); light *= open * (1. + 1.7 * dot(n.xz, from));
          float sheen = mix(30., 260., pool), much = mix(.05, .5, wet); vec3 glint = vec3(0.);
          vec3 way_ = normalize(vec3(from.x, .42, from.y)), h = normalize(way_ + v); glint += light * pow(max(dot(n, h), 0.), sheen) * much * 5.;
          sum = c * light;
          for (int i = 0; i < ${many}; i++) if (places[i].w > .01) {
            vec3 to = places[i].xyz - vAt; float d = length(to); to /= d; float fall = places[i].w * 1.9 / (1. + pow(d / reaches[i], 2.) * 3.) * max(0., 1. - d / (reaches[i] * 4.5));
            sum += c * tints[i] * fall * max(dot(n, to), 0.) * open * 1.5; glint += tints[i] * fall * pow(max(dot(n, normalize(to + v)), 0.), sheen * .6) * much * 1.4;
          }
          float graze = .025 + .975 * pow(1. - max(dot(vec3(0., 1., 0.), v), 0.), 5.); graze = mix(graze * .42, graze, wet) * mix(.6, 1., open);
          if (mirrored > .5) {
            vec2 at = vSeen.xy / vSeen.w + vec2(n.x, n.z * 2.2) * mix(.075, .03, pool) / (1. + away * .06); float soft = mix(4.4, .5, pool) - log2(1. + away * .05);
            vec3 back = textureLod(seen, at, max(soft, 0.)).rgb * .6 + textureLod(seen, at + vec2(0., .012), max(soft + 1.2, 0.)).rgb * .4; sum = mix(sum, min(back, vec3(6.)), clamp(graze * 1.25 + wet * .04 + pool * .085, 0., .85));
          } else sum = mix(sum, vec3(.09, .075, .13) + light * .12, clamp(graze, 0., .6));
          sum += glint;
        }
        gl_FragColor = vec4(hazy(sum, away), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.Float32BufferAttribute(shape.points, 3)); geometry.setIndex(shape.index);
  const mesh = new T.Mesh(geometry, material); mesh.frustumCulled = false;
  const twin = new T.PerspectiveCamera(), under = new T.Matrix4().makeScale(1, -1, 1), size = new T.Vector2();
  twin.matrixAutoUpdate = false; twin.layers.set(MIRROR);
  return {
    mesh,
    /** Draws the square upside down, the way a puddle sees it. */
    reflect(renderer: T.WebGLRenderer, scene: T.Scene, eye: T.PerspectiveCamera) {
      if (!target || !uniforms.mirrored.value) return;
      renderer.getDrawingBufferSize(size); const w = Math.max(64, Math.round(size.x * mirror)), h = Math.max(64, Math.round(size.y * mirror));
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      // A flipped world turns every face inside out, so the picture is flipped back left to right instead.
      eye.updateMatrixWorld(); const { elements } = eye.matrixWorld, at = new T.Vector3(elements[12], -elements[13], elements[14]), ahead = new T.Vector3(-elements[8], elements[9], -elements[10]), up = new T.Vector3(elements[4], -elements[5], elements[6]);
      twin.position.copy(at); twin.up.copy(up); twin.lookAt(ahead.add(at)); twin.updateMatrix(); twin.updateMatrixWorld(true); twin.projectionMatrix.copy(eye.projectionMatrix); twin.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
      uniforms.onto.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(twin.projectionMatrix).multiply(twin.matrixWorldInverse);
      const before = renderer.getRenderTarget(); mesh.visible = false; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, twin); renderer.setRenderTarget(before); mesh.visible = true;
    },
    dull() { uniforms.mirrored.value = 0; },
    dispose() { target?.dispose(); uniforms.ways.value.dispose(); void under; },
  };
}
