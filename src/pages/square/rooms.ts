import * as T from 'three';
import { DEHUB_MARK_PATH } from '@/components/app/halloween/dehub-mark-path';
import { lay, open, taken, unpacker, unzip } from './files';
import { PLACE, QUARTER } from './indoors';
import { thin, type Lights } from './light';
import { MARK } from './mark';
import { shine } from './stone';

/** What is only drawn inside the Town Hall, and whatever is there as well as outside. */
export const WITHIN = 3;

type Shape = Record<'points' | 'index' | 'few', [number, number, number]>;
type Plan = { rooms: Shape; polish: Shape };
/** What the boards say: what was asked for last, and what most people want. */
export type Asked = { id: string; title: string; votes: number };
export type Board = { newest: Asked[]; wanted: Asked[]; words: { newest: string; wanted: string; title: string; ask: string; tap: string }; rtl: boolean };

export const loadRooms = () => Promise.all([unpacker(), unzip('/square/rooms.bin.gz')]);

const INK = '#f4f1ff', SOFT = '#b9b6d8', FACE = 'Manrope, system-ui, sans-serif';

/** Cuts a line that is too long for its place. */
function fit(k: CanvasRenderingContext2D, text: string, wide: number) {
  if (k.measureText(text).width <= wide) return text;
  let end = text.length; while (end > 1 && k.measureText(`${text.slice(0, end).trimEnd()}…`).width > wide) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** One list of requests, in a box. bars: with how they compare, instead of a number in front. */
function list(k: CanvasRenderingContext2D, [x, y, w, h]: number[], head: string, rows: Asked[], bars: boolean, rtl: boolean) {
  const side = (from: number) => rtl ? x + w - from : x + from, most = Math.max(1, ...rows.map(({ votes }) => votes));
  k.fillStyle = '#ffffff12'; k.beginPath(); k.roundRect(x, y, w, h, 26); k.fill(); k.textBaseline = 'middle'; k.textAlign = rtl ? 'right' : 'left';
  k.font = `700 38px ${FACE}`; k.fillStyle = INK; k.fillText(fit(k, head, w - 64), side(32), y + 50);
  const first = y + 92, each = (h - 104) / 5;
  rows.slice(0, 5).forEach(({ title, votes }, i) => {
    const mid = first + each * (i + 0.5), count = String(votes);
    k.textAlign = 'center'; k.font = `700 28px ${FACE}`; const pill = Math.max(66, k.measureText(count).width + 30);
    if (bars) {
      k.textAlign = rtl ? 'right' : 'left'; k.font = `600 30px ${FACE}`; k.fillStyle = INK; k.fillText(fit(k, title, w - 84 - pill), side(32), mid - 11);
      k.textAlign = rtl ? 'left' : 'right'; k.font = `700 28px ${FACE}`; k.fillStyle = '#ffc9a3'; k.fillText(count, side(w - 32), mid - 11);
      const long = w - 64; k.fillStyle = '#ffffff1f'; k.beginPath(); k.roundRect(x + 32, mid + 15, long, 9, 5); k.fill();
      const part = Math.max(9, long * votes / most), paint = k.createLinearGradient(x, 0, x + w, 0); paint.addColorStop(0, '#f39bff'); paint.addColorStop(1, '#ffb489'); k.fillStyle = paint; k.beginPath(); k.roundRect(rtl ? x + 32 + long - part : x + 32, mid + 15, part, 9, 5); k.fill();
    } else {
      k.fillStyle = i ? '#ffffff1f' : '#ffb489'; k.beginPath(); k.roundRect(rtl ? x + w - 32 - pill : x + 32, mid - 23, pill, 46, 14); k.fill(); k.fillStyle = i ? INK : '#2a1230'; k.fillText(count, side(32 + pill / 2), mid + 1);
      k.textAlign = rtl ? 'right' : 'left'; k.font = `600 32px ${FACE}`; k.fillStyle = INK; k.fillText(fit(k, title, w - 84 - pill), side(52 + pill), mid + 1);
    }
  });
}

/** Paints the great screen (wide) or the board in the Build Room. */
function paint(art: HTMLCanvasElement, wide: boolean, { newest, wanted, words, rtl }: Board) {
  const k = art.getContext('2d')!, W = wide ? 2048 : 1024, H = wide ? 604 : 588; k.setTransform(art.width / W, 0, 0, art.height / H, 0, 0); k.direction = rtl ? 'rtl' : 'ltr';
  const back = k.createLinearGradient(0, 0, W * 0.3, H); back.addColorStop(0, '#171239'); back.addColorStop(1, '#0c0a22'); k.fillStyle = back; k.fillRect(0, 0, W, H);
  if (!wide) { list(k, [24, 24, W - 48, H - 96], words.wanted, wanted, true, rtl); k.textAlign = 'center'; k.font = `600 28px ${FACE}`; k.fillStyle = SOFT; k.fillText(fit(k, words.tap, W - 80), W / 2, H - 36); return; }
  list(k, [32, 32, 640, H - 64], words.newest, newest, false, rtl); list(k, [W - 672, 32, 640, H - 64], words.wanted, wanted, true, rtl);
  const mid = k.createLinearGradient(0, 32, 0, H - 32); mid.addColorStop(0, '#5a3fb8'); mid.addColorStop(1, '#2a1c6b'); k.fillStyle = mid; k.beginPath(); k.roundRect(704, 32, 640, H - 64, 26); k.fill();
  k.save(); k.translate(1024, 148); k.scale(0.125, 0.125); k.translate(-MARK.x - MARK.w / 2, -MARK.y - MARK.h / 2); k.fillStyle = '#fff'; k.fill(new Path2D(DEHUB_MARK_PATH)); k.restore();
  k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = '#fff'; k.font = `800 78px ${FACE}`; k.fillText(fit(k, words.title, 590), 1024, 296); k.font = `600 36px ${FACE}`; k.fillStyle = '#e4dcff'; k.fillText(fit(k, words.ask, 590), 1024, 372); k.font = `600 29px ${FACE}`; k.fillStyle = '#c3b6f5'; k.fillText(fit(k, words.tap, 590), 1024, 430);
}

/**
 * The entrance hall, the Round Chamber, the Build Room and the Lounge. Their
 * light was worked out ahead of time and comes with every point, like that of
 * the square. The polished floor lets through what is drawn upside down below
 * it, so that the columns and the lights stand in it.
 */
export async function rooms(renderer: T.WebGLRenderer, [reader, data]: Awaited<ReturnType<typeof loadRooms>>, shared: { stones: { value: T.Texture }; leans: { value: T.Texture }; time: { value: number } }, light: Lights, stage: number, fine: boolean) {
  const { head, part } = open<Plan>(data), group = new T.Group(); group.position.set(PLACE.x, 0, PLACE.z); group.rotation.y = QUARTER;
  const shape = ({ points: [at, length, count], index, few }: Shape) => {
    const raw = new ArrayBuffer(count * 20); reader.decodeVertexBuffer(new Uint8Array(raw), count, 20, part([at, length]));
    const shorts = new T.InterleavedBuffer(new Int16Array(raw), 10), plain = new T.InterleavedBuffer(new Uint8Array(raw), 20), signed = new T.InterleavedBuffer(new Int8Array(raw), 20);
    return [index, few].map(([from, long, size]) => {
      const geometry = new T.BufferGeometry(), faces = new Uint32Array(size); reader.decodeIndexBuffer(new Uint8Array(faces.buffer), size, 4, part([from, long])); geometry.setIndex(new T.BufferAttribute(count < 65536 ? new Uint16Array(faces) : faces, 1));
      geometry.setAttribute('position', new T.InterleavedBufferAttribute(shorts, 3, 0, true)); geometry.setAttribute('mat', new T.InterleavedBufferAttribute(plain, 1, 6)); geometry.setAttribute('normal', new T.InterleavedBufferAttribute(signed, 3, 8, true));
      geometry.setAttribute('face', new T.InterleavedBufferAttribute(shorts, 2, 6, true)); geometry.setAttribute('lit', new T.InterleavedBufferAttribute(plain, 4, 16, true)); return geometry;
    });
  };
  const arts = [true, false].map(wide => { const art = document.createElement('canvas'), k = fine ? 1 : 0.5; art.width = (wide ? 2048 : 1024) * k; art.height = (wide ? 604 : 588) * k; return art; });
  const maps = await Promise.all(arts.map(async art => { const map = await lay(renderer, art as unknown as ImageBitmap, true, { flipY: true, anisotropy: 4 }); return map; }));
  const uniforms = { ...shared, flash: light.flash, place: { value: light.places[stage] }, tint: { value: light.tints[stage] }, reach: { value: light.reaches[stage] }, screen: { value: maps[0] }, board: { value: maps[1] } };
  const material = (kind: 'rooms' | 'twin' | 'floor') => new T.ShaderMaterial({
    uniforms, transparent: kind === 'floor',
    vertexShader: `
      uniform vec4 place; uniform vec3 tint; uniform float reach; attribute float mat; attribute vec2 face; attribute vec4 lit; varying vec3 vAt, vIn, vN, vLight; varying vec2 vUv; flat varying int vMat;
      void main() {
        vIn = position * 65.534; vec4 at = modelMatrix * vec4(vIn, 1.); vAt = at.xyz; vN = normalize(mat3(modelMatrix) * normal); vLight = lit.rgb * lit.a * lit.a * 8.;
        vec3 to = place.xyz - vAt; float away = length(to); vLight += tint * place.w * 1.5 / (1. + pow(away / reach, 2.) * 3.) * max(0., 1. - away / (reach * 3.)) * (.25 + .75 * max(dot(vN, to / away), 0.));
        vUv = face * 127.996; vMat = int(mat + .5); gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `
      precision highp sampler2DArray; uniform sampler2DArray stones, leans; uniform sampler2D screen, board; uniform float time; uniform vec3 flash;
      varying vec3 vAt, vIn, vN, vLight; varying vec2 vUv; flat varying int vMat; ${shine} ${thin}
      /** What something polished shows of the rooms: the lamps high up, the dark below. */
      vec3 around(vec3 r) { float spot = pow(max(.5 + .5 * sin(atan(r.x, r.z) * 9.), 0.), 6.) * smoothstep(.25, .6, r.y) * smoothstep(.98, .7, r.y); return mix(vec3(.16, .085, .04), vec3(.95, .66, .38), smoothstep(-.5, .9, r.y)) + vec3(2.2, 1.45, .75) * spot; }
      float soft(float edge, float v, float wide) { return smoothstep(edge - wide, edge + wide, v); }
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), light = vLight, c = vec3(.5); vec2 uv = vUv, gx = dFdx(uv), gy = dFdy(uv); float gloss = .05, metal = 0., alpha = 1., dots = length(gx) + length(gy);
        // What is right in front of the camera thins out, but not floors, walls and windows: there is nothing behind those.
        ${kind === 'rooms' ? 'if (vMat != 0 && vMat < 15 && vN.y < .7 && !(vIn.z > -17. && (vMat == 1 && abs(vIn.x) > 7.6 || abs(abs(vIn.x) - 7.66) < .3)) && vIn.z < -.9 && thin(vAt, .9, 2.)) discard;' : ''}
        if (vMat == 9) { gl_FragColor = vec4(4.6, 3.1, 1.6, 1.); return; }
        if (vMat == 10) { gl_FragColor = vec4(3.2, 1.9, .85, 1.); return; }
        if (vMat == 15) { vec3 s = uv.x < 1.002 ? texture2D(screen, uv).rgb : texture2D(board, vec2(uv.x - 1., uv.y)).rgb; gl_FragColor = vec4(s * 1.15 + .004, 1.); return; }
        if (vMat == 17) {
          // The evening outside, through old glass.
          vec3 d = -v; float up = clamp(d.y * 1.6 + .25, 0., 1.); c = mix(vec3(.62, .25, .3), vec3(.06, .075, .24), smoothstep(0., .75, up)); c += vec3(.5, .2, .1) * exp(-abs(d.y) * 9.);
          float round_ = atan(d.x, d.z), roofs = .03 + .05 * grain(vec2(floor(round_ * 24.), 2.)); c = mix(c, vec3(.03, .025, .05), step(d.y, roofs));
          // The square below, with its lamps in a row and their light on the stones.
          vec2 post = vec2(fract(round_ * 7.) - .5, (d.y + .01) * 2.2); float low = smoothstep(.005, -.03, d.y); c = mix(c, vec3(.2, .125, .1) * (.55 + .45 * cloudy(vec2(round_ * 30., d.y * 60.))) + vec3(.5, .26, .1) * exp(-post.x * post.x * 40.) * exp(d.y * 7.), low); c += vec3(2.6, 1.5, .65) * exp(-dot(post, post) * 900.) + vec3(.5, .27, .11) * exp(-dot(post, post) * 60.);
          gl_FragColor = vec4(c * .7 + around(reflect(d, n)) * .05 + flash * .3, 1.); return;
        }
        if (vMat == 19) {
          vec2 q = vec2(uv.x - .5, uv.y); float lick = cloudy(vec2(q.x * 7., q.y * 4. - time * 2.1)) * .6 + cloudy(vec2(q.x * 15. + 4., q.y * 8. - time * 3.4)) * .4, heat = lick * 1.5 - q.y * 1.5 - q.x * q.x * 5. + .25;
          gl_FragColor = vec4(mix(vec3(.02, .012, .01), mix(vec3(1.6, .28, .03), vec3(4., 2.2, .6), smoothstep(.45, 1., heat)), smoothstep(.12, .5, heat)), 1.); return;
        }
        float stain = cloudy(vIn.xy * .55 + vIn.z * .3) * .6 + cloudy(vIn.xz * 2.3 + vIn.yy) * .4; int layer = vMat == 0 || vMat == 2 || vMat == 3 || vMat == 4 ? 2 : 3; vec2 at = vMat == 4 ? vIn.xz : uv; float size = vMat == 0 ? 4.6 : layer == 2 ? 3.1 : 2.6;
        vec3 seen = textureGrad(stones, vec3(at / size, layer), dFdx(at) / size, dFdy(at) / size).rgb; vec2 lean = textureGrad(leans, vec3(at / size, layer), dFdx(at) / size, dFdy(at) / size).xy * 2. - 1.;
        if (vMat == 0) c = seen * vec3(1.16, 1.06, .93) * (.82 + .3 * stain);
        else if (vMat == 1) { c = vec3(.8, .73, .62) * (.72 + .28 * seen.g / .235); gloss = .09; }
        else if (vMat == 2) { c = mix(vec3(dot(seen, vec3(.33))), seen, .6) * vec3(1.55, 1.42, 1.2); gloss = .28; lean *= .3; }
        else if (vMat == 3) { c = seen * vec3(.1, .13, .13); gloss = .8; lean *= 0.; }
        else if (vMat == 4) {
          // Cream and dark tiles with a thin joint, and the veins of the marble in both. In the chamber they run in rings.
          float r = length(vIn.xz - vec2(0., -38.96)); vec2 tile; if (vIn.z < -25.) { float row = max(floor(r / .9), 1.), many = floor(row * 6.2832 / 2.) * 2.; tile = vec2(r / .9, atan(vIn.x, vIn.z + 38.96) / 6.28319 * many + many); } else tile = vIn.xz / .87 + vec2(.5, .25);
          vec2 f = abs(fract(tile) - .5), w = fwidth(tile); float pale = mod(floor(tile.x) + floor(tile.y), 2.), seam = smoothstep(.5 - .006 - min(max(w.x, w.y), .4), .5, max(f.x, f.y)) * smoothstep(.35, .05, max(w.x, w.y));
          vec3 vein = seen / .42; c = mix(vec3(.05, .038, .036), vec3(.66, .57, .45), pale) * mix(vec3(1.), vein, pale * .7 + .3) * (1. - .35 * seam); gloss = .25; lean *= 0.;
          float fresnel = pow(1. - max(dot(n, v), 0.), 4.); ${kind === 'floor' ? 'alpha = 1. - (.1 + .5 * fresnel) * (1.15 - .3 * pale) * (.85 + .3 * stain);' : ''}
        }
        else if (vMat == 5) { float pile = grain(floor(vIn.xz * 260.)) * smoothstep(.012, .002, dots); c = vec3(.34, .018, .028) * (.8 + .25 * cloudy(vIn.xz * 3.) + .3 * pile); gloss = 0.; lean *= 0.; }
        else if (vMat == 6) { c = vec3(.86, .55, .2); gloss = .8; metal = 1.; lean *= .2; }
        else if (vMat == 7) { c = vec3(.022, .15, .14) * (.75 + .5 * cloudy(uv * 5.)) ; gloss = .04; lean *= 0.; }
        else if (vMat == 8) { vec2 q = abs(n.y) > .7 ? uv.yx : uv; c = vec3(.2, .095, .045) * (.5 + .9 * cloudy(vec2(q.x * 22., q.y * .9 + .3 * cloudy(q * 2.)))); gloss = .22; lean *= 0.; }
        else if (vMat == 11) { c = vec3(.33, .14, .065) * (.75 + .3 * cloudy(uv * 9.) + .15 * cloudy(uv * 40.)); gloss = .2; lean *= 0.; }
        else if (vMat == 12) {
          // Planks laid like the bones of a fish.
          vec2 q = vec2(vIn.x + vIn.z, vIn.x - vIn.z) * .7071 / .16; float s = floor(mod(floor(q.x) - floor(q.y), 8.) / 4.); vec2 p = s < .5 ? q : q.yx; float plank = grain(vec2(floor(p.y), floor((p.x + floor(p.y)) / 4.))), grainy = cloudy(vec2(p.x * .5 + plank * 40., p.y * 9.)); float gap = smoothstep(.5, .46, abs(fract(p.y) - .5));
          c = vec3(.38, .2, .095) * (.62 + .45 * plank + .35 * grainy) * mix(1., .55 + .45 * gap, smoothstep(.02, .006, dots)); gloss = .3; lean *= 0.;
        }
        else if (vMat == 13) { c = vec3(.07, .055, .045); gloss = .4; metal = .6; lean *= 0.; }
        else if (vMat == 14) { c = vec3(.05, .17, .045) * (.7 + .6 * cloudy(vIn.xz * 9.)); gloss = .12; lean *= 0.; }
        else if (vMat == 16) c = vec3(.66, .5, .35) * (.85 + .2 * stain);
        else if (vMat == 18) c = vec3(.02);
        else if (vMat == 20) { vec2 q = vec2(uv.x * 17., uv.y * 2.7); float spine = grain(floor(q)), tall = .66 + .28 * grain(floor(q) + 9.), book = step(.13, fract(q.y)) * step(fract(q.y), tall) * smoothstep(.02, .14, min(fract(q.x), 1. - fract(q.x))); c = mix(vec3(.06, .03, .015), mix(vec3(.3, .07, .05), mix(vec3(.05, .13, .12), vec3(.5, .34, .16), step(.6, spine)), step(.33, spine)) * (.7 + .5 * fract(spine * 7.)), book); c = mix(vec3(.13, .07, .04), c, smoothstep(.09, .004, dots)); }
        light *= 1. + dot(lean, vec2(.25, -.8)) * .7;
        float edge = pow(max(1. - max(dot(n, v), 0.), 0.), 4.); vec3 mirror = around(reflect(-v, n)) * (.25 + dot(light, vec3(.3)));
        vec3 sum = c * light * (1. - .55 * metal) + mirror * gloss * mix(vec3(.05 + .5 * edge), c * 1.25, metal) ;
        gl_FragColor = vec4(sum * 1.25, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const [whole, few] = shape(head.rooms), [flat] = shape(head.polish), walls = new T.Mesh(whole, material('rooms')), twin = new T.Mesh(few, material('twin')), polished = material('floor'), plain = material('rooms'), ground = new T.Mesh(flat, polished);
  twin.scale.y = -1; ground.renderOrder = -1;
  for (const each of [walls, twin, ground]) { each.frustumCulled = false; each.layers.set(WITHIN); group.add(each); }
  let said: Board | null = null;
  const write = () => { if (!said) return; arts.forEach((art, i) => { paint(art, !i, said!); maps[i].needsUpdate = true; }); };
  await taken(renderer);
  return {
    group,
    /** What the boards say from now on. */
    board(next: Board) { said = next; write(); void document.fonts?.load(`700 38px Manrope`).then(write).catch(() => undefined); },
    /** The floor shows the rooms for as long as the device can keep up. */
    shine(yes: boolean) { twin.visible = yes; ground.material = yes ? polished : plain; },
    dispose() { maps.forEach(map => map.dispose()); polished.dispose(); plain.dispose(); },
  };
}
export type Rooms = Awaited<ReturnType<typeof rooms>>;
