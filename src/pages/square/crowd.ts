import * as T from 'three';
import { BENCHED, DANCES, DOWN, lessons, LYING, MIMED, SHOWN, type Learnt } from './dances';
import { resting, seated, type Rest, type Seat } from './ground';
import { avatarHeight, footing, indoors, stands } from './indoors';
import { WITHIN } from './rooms';
import { coated, dyed, HOODED, quilted } from './coats';
import { HATS, HUNG, hats, woolly } from './hats';
import { cadence, gait, landing, matched, type Gait, type Landed } from './gait';
import { festive, seasonal, winter } from './season';
import { knitted, wraps } from './wraps';
import { around, leaning, RIDING } from './ride';
import { scooters, SPIN } from './scooters';
import { follow, halt, heard, sent, trail, type Line, type Trail } from './follow';
import type { Look, Pose } from './wire';
import { breath, lay, open, picture, pile, unpacker, unzip, type Count } from './files';
import { FROM, haze, nowhere, thin, type Lights } from './light';
import { many, WHICH, type Shapes } from './many';
import { BANTER, raise, sip, STRUM, strum } from './arms';
import { cups } from './cups';
import { BODY, jaw } from './jaw';
import { change, last, mixed } from './blend';
import { glows, phones, pose } from './phones';
import { wave, type Speaking } from './voice';
import { fill, JOINTS, sheet, told } from './moves';
import { BENDS, POSES, rehearse, type Trick } from './routines';
import { costume } from './costume';
import { longer } from './stride';

/**
 * Up to a thousand people in a handful of draw calls. Their moves are recorded
 * ahead of time and stored in one small texture, so a person is only a handful
 * of numbers and the graphics card does the rest. It knows the time too, so
 * somebody who just stands there costs the page next to nothing.
 *
 * public/square/people.bin.gz holds twenty four bodies at four levels of
 * detail and the moves, public/square/people their clothes and faces, and
 * far.webp in there everyone from the front and the back for the far levels.
 * tools/square-people makes both.
 */
export type Move = 'stand' | 'listen' | 'ease' | 'fold' | 'hips' | 'talk' | 'sit' | 'lean' | 'phone' | 'film' | 'cup' | 'strum' | 'banter' | 'wave' | 'clap' | 'cheer' | 'jump' | 'laugh' | 'dance' | 'walk' | 'run' | Trick | Learnt;
/** Where a move starts, how many poses it has, how many a second, and how fast it travels. */
type Span = [from: number, count: number, rate: number, speed: number];
type Shaped = { points: [number, number, number]; levels: [number, number, number][] };
/** Up close the whole body in its clothes, further off one closed skin with its picture painted on. */
type Body = Shaped & { sex: 0 | 1; far: Shaped };
/** `wide` is the furthest a joint moves, in metres, and `tall` the same for a corner of a body. */
type Pack = { joints: number; rows: number; tall: number; wide: number; spans: Record<Move, Span>[]; moves: [number, number]; bodies: Body[] };
type Someone = {
  row: number; body: number; x: number; z: number; face: number; toX: number; toZ: number; toFace: number; move: number; speed: number;
  /** The way they have still to go, unless they are `led`: put exactly where they are with every picture, as you are. */
  way: Trail; led: boolean;
  now: Move; at: number; pace: number; was: Move; wasAt: number; wasPace: number; wasEnd: number; ease: number; hurry: boolean; shown: number; foot: number; stepped: number; act: Move | null; until: number; roll: number; size: number; hidden: boolean;
  /** Someone is speaking right in front of them. */
  watching: boolean;
  /** How far they stepped aside to give others room. Only a matter of looks: nobody else is told. */
  asideX: number; asideZ: number;
  /** The bench they are on, or on their way to. */
  seat: Seat | null;
  /** Sitting on the ground (1) or lying on it (2). */
  rest: Rest;
  /** On a scooter: whether they are, how much of it is there yet, how far it leans, how far its wheels have turned, and which colour it is. */
  ride: boolean; deck: number; lean: number; rolled: number; colour: number;
  /** Who they turned to, and until when. */
  toward: number; heed: number;
  /** Too far off for every picture to matter, or behind you: moved on every other one, by the time that is owed. */
  distant: boolean; owed: number;
  /** Which picture they were last in, where they were lit, and how deep in shadow. */
  drawn: number; litX: number; litZ: number; dark: number;
  /** The corner that lights them, and where their head is turned: round, up, and how much. */
  host: number; round: number; up: number; heads: number; toRound: number; toUp: number; toHeads: number;
  /** Which hat they have on, or -1, and whether they brought something hot to drink. */
  hat: number; cup: boolean;
  /** Nothing about them changes for now, except the move they are in. */
  still: boolean;
  /** How quickly they are turning round on the spot. */
  turn: number;
  /** How high the ground is that they stand on. */
  tall: number;
  /** What a street performer is told to do. Nobody else has one. */
  part: Part | null;
};

/** Which move, how many seconds into it, how long it takes to get there from the one before, how high they stand, and how fast they go. */
export type Part = { move: Move; at: number; ease: number; high: number; pace?: number };

/** As they are, washed out, black, charcoal, grey, sand, brown, navy, olive: a tint, and how much of their own colour goes first. */
const LEGS: [number[], number][] = [[[1, 1, 1], 0], [[1, 1, 1], 0], [[1.3, 1.3, 1.3], 0.35], [[0.32, 0.32, 0.35], 0.9], [[0.5, 0.5, 0.54], 0.9], [[1.05, 1.05, 1.08], 0.9], [[1.7, 1.36, 0.95], 0.95], [[0.85, 0.58, 0.4], 0.9], [[0.4, 0.5, 0.85], 0.8], [[0.72, 0.76, 0.5], 0.9]];
const MOST = 1024, CELLS = 13, EASE = 0.28, SETTLE = 0.8, FADE = 0.45;
/** The ways people stand about, each up to its share of the crowd. Whoever is left films or reads their phone. */
const REST: [Move, number][] = [['stand', 0.2], ['listen', 0.4], ['ease', 0.56], ['fold', 0.68], ['hips', 0.77]];
export const acts: Move[] = ['wave', 'clap', 'cheer', 'laugh', 'jump', 'dance'];
/** What keeps a head where the recorded move puts it. */
const AWAY: Move[] = ['phone', 'film', 'cup', 'strum', 'banter', 'dance', 'laugh', 'jump', ...DANCES, ...SHOWN, ...MIMED, ...LYING];
/** How high over the ground a name goes, for whoever does not stand. */
export const LOW: Partial<Record<Move, number>> = { sit: 1.78, lean: 1.78, crossed: 1.78, chat: 1.78, ground: 1.32, back: 1.25, stars: 0.8, side: 1.05, ride: 2.32, coast: 2.32, prop: 2.2, halt: 2.2 };
/** One of a few, the same one for everybody who looks. */
const pick = <M extends Move>(from: readonly M[], n: number) => from[Math.floor(hash(n) * from.length)];
/** How high a giant's face is, next to where their light comes from. */
const FACE = 1.5;
/** What only the reflections look at. */
export const MIRROR = 2;
const hash = (n: number) => { n = Math.imul(n ^ n >>> 15, 2246822519); n = Math.imul(n ^ n >>> 13, 3266489917); return ((n ^ n >>> 16) >>> 0) / 4294967296; };

export async function loadCrowd(small: boolean, count: Count) {
  const [reader, data, more, distant, ...pictures] = await Promise.all([
    unpacker(), count(unzip('/square/people.bin.gz')), count(unzip('/square/moves.bin.gz')), count(picture('/square/people/far.webp')),
    ...Array.from({ length: 24 }, (_, i) => count(picture(`/square/people/${small ? 's/' : ''}${i < 12 ? 'f' : 'm'}${String(i % 12 + 1).padStart(2, '0')}.webp`))),
  ]);
  return { data, more, distant, pictures, reader };
}

/** Hands everyone's clothes to the graphics card, one at a time. */
export async function hangCrowd(renderer: T.WebGLRenderer, { pictures, distant, ...rest }: Awaited<ReturnType<typeof loadCrowd>>, next: () => void) {
  return { ...rest, wear: await pile(renderer, pictures, { color: true, next }), distant: await lay(renderer, distant, true, { anisotropy: 2 }) };
}

/** Which column of the rows lists who is drawn as what. */
const LIST = CELLS - 1;
/** Where a head turns on its neck, women and men. */
const NECK = [new T.Vector3(0, 1.522, -0.056), new T.Vector3(0, 1.587, 0.008)], HEAD = 5;
/** Heads follow whoever is worth looking at, on top of the recorded move. `gaze` in cell 9: how far round, how far up, how much of it, and which neck. */
const looking = `
  void turnHead(vec4 a, vec4 b, vec4 gaze) {
    float on = 0.; for (int i = 0; i < 4; i++) on += weight[i] * (int(joint[i]) == ${HEAD} ? 1. : int(joint[i]) == ${HEAD - 1} ? .4 : 0.);
    if (on < .01) return;
    vec3 neck = mix(vec3(${NECK[0].toArray().join()}), vec3(${NECK[1].toArray().join()}), gaze.w), ahead = vec3(0.), at = vec3(0.);
    for (int i = 0; i < 2; i++) {
      vec4 one = i == 0 ? a : b; float share = i == 0 ? 1. - a.w : a.w; if (share < .001) continue;
      vec4 q = told(${HEAD * 2}, one.x), r = told(${HEAD * 2}, one.y); q = normalize(mix(q, dot(q, r) < 0. ? -r : r, one.z));
      ahead += share * spun(q, vec3(0., 0., 1.)); at += share * (spun(q, neck) + mix(told(${HEAD * 2 + 1}, one.x).xyz, told(${HEAD * 2 + 1}, one.y).xyz, one.z) * tall);
    }
    vec3 to = vec3(sin(gaze.x) * cos(gaze.y), sin(gaze.y), cos(gaze.x) * cos(gaze.y)); ahead = normalize(ahead); to = normalize(mix(ahead, to, gaze.z));
    vec4 turn = normalize(vec4(cross(ahead, to), 1. + dot(ahead, to)));
    inside = mix(inside, at + spun(turn, inside - at), on); facing = mix(facing, spun(turn, facing), on);
  }`;

/** `hangs` is what the corners know, when they are not those of a body. */
export const stood = (few: boolean, looks = true, hangs = '') => { const worn = winter && looks && !hangs; return `
  ${WHICH}
  ${told(JOINTS)} uniform sampler2D rows; uniform float tall, time; uniform int lot; ${hangs || 'attribute vec4 spot, joint, weight;'} float person = 0.;
  // The last column lists where the people of every shape start, and after that who they are.
  int listed(int i) { return int(texelFetch(rows, ivec2(${LIST}, i >> 2), 0)[i & 3]); }
  vec4 cell(int i) { return texelFetch(rows, ivec2(i, int(person)), 0); } ${pose} ${worn ? (few ? quilted.far : quilted).corner : ''}${few ? '' : `
  ${hangs ? '' : 'attribute float lid, jaw;'}
  // Everyone blinks every few seconds, in their own time: down in a sixteenth of a second, up again in an eighth.
  float shut() {
    float seed = fract(person * .61803), rate = .2 + .1 * seed, beat = time * rate + seed * 9., at = (fract(beat) - .8 * fract(sin(floor(beat) * 12.9898 + seed * 78.233) * 43758.5453)) / rate;
    return clamp(min(at * 16., 1.7 - at * 8.), 0., 1.);
  }
  // And their eyes wander: mostly ahead, now and then to one side.
  vec2 glance() {
    float seed = fract(person * .7548), beat = time * (.45 + .3 * seed) + seed * 5.; vec4 k = floor(beat) + vec4(-1., 0., -1., 0.), r = fract(sin(k * vec4(12.9898, 12.9898, 39.425, 39.425) + seed * 78.233) * 43758.5453) * 2. - 1.;
    r *= abs(r); return mix(r.xz, r.yw, smoothstep(0., .035, fract(beat)));
  }`}
  vec3 spun(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
  void posed(vec2 poses, float part, float share, inout vec3 p, inout vec3 n) {
    vec3 at = vec3(0.), way = vec3(0.); vec3 from = spot.xyz * tall${worn ? ' + normal * puffed' : ''};${few ? '' : `
    if (lid != 0. && cell(10).w != 1.) { float down = lid * 1e-4, t = shut(); from.y -= down * t; from.z += abs(down) * t * (1. - t) * .5; }${hangs ? '' : `
    if (jaw > 0.) { float open = jaw * max(0., -cell(10).w); from.y -= open * .014; from.z -= open * .005; }`}`}
    for (int i = 0; i < ${few ? 2 : 4}; i++) {
      float w = weight[i]; if (w <= 0.) continue;
      int x = int(joint[i]) * 2; vec4 q = told(x, poses.x); vec3 t = told(x + 1, poses.x).xyz;
      ${few ? '' : `vec4 r = told(x, poses.y); q = mix(q, dot(q, r) < 0. ? -r : r, part); t = mix(t, told(x + 1, poses.y).xyz, part);`}
      q = normalize(q); at += w * (spun(q, from) + t * tall); way += w * spun(q, normal);
    }
    ${few ? 'at /= weight.x + weight.y;' : ''} p += at * share; n += way * share;
  }
  vec3 inside = vec3(0.), facing = vec3(0.); float layer = 0., glow = 0.;
  ${few ? '' : 'uniform vec4 glows[4];'} ${looks ? looking : ''}
  vec3 standing() {
    person = float(listed(listed(lot + which) + gl_InstanceID));
    vec4 stand = cell(0), how = cell(10), a = vec4(pose(cell(1)), how.x); layer = floor(how.y); // what is left over is how high the ground is, in sixteenths
    ${worn ? 'quilted(how.z);' : ''}
    vec4 b = how.x > 0. ? vec4(pose(cell(2)), 0.) : vec4(0.);
    // Both moves count, near and far: half a mix is half a person.
    posed(a.xy, a.z, 1. - a.w, inside, facing); if (a.w > .001) posed(b.xy, b.z, a.w, inside, facing);
    ${looks ? 'vec4 gaze = cell(9); if (gaze.z > .01) turnHead(a, b, gaze);' : ''}
    float c = cos(stand.z), s = sin(stand.z); mat3 turn = mat3(c, 0., -s, 0., 1., 0., s, 0., c); facing = normalize(facing);
    ${few ? '' : `// The screen in someone's hand lights their face.
    for (int i = 0; i < 4; i++) if (a.x >= glows[i].x && a.x < glows[i].y) { vec3 to = vec3(-.07, glows[i].zw) - inside; float near = dot(to, to); glow = (1. - a.w) * max(dot(facing, to) / sqrt(near) + .15, 0.) * .042 / (near + .03); }`}
    facing = turn * facing; return turn * inside * stand.w + vec3(stand.x, fract(how.y) * 16., stand.y);
  }`; };

function cloth(shared: Record<string, T.IUniform>, few: boolean, lot: number) {
  return new T.ShaderMaterial({
    uniforms: { ...shared, lot: { value: lot } }, side: T.FrontSide, alphaToCoverage: !few,
    vertexShader: `${stood(few)} ${wave} ${seasonal(few ? knitted.far.corner : knitted.corner)} attribute vec2 face;
      varying vec3 vUv, vAt, vFacing, vSaid; varying float vKind, vOpen, vHigh, vGlow; flat varying int vWho; flat varying float vPart, vShown; varying vec2 vRest;
      void main() {
        vec3 at = standing(); vGlow = glow; vWho = int(person); vPart = cell(10).w; vShown = cell(11).x; vRest = spot.xy * tall;
        vUv = vec3(face, layer); vAt = at; vFacing = facing; vHigh = inside.y; ${seasonal(`knitted(cell(3).rgb, cell(8).rgb);${few ? ' if (coated.a > 0.) vWool = coated;' : ''}`)}
        // A voice runs over the stones and lights whoever it passes, from below.
        float said_ = wave(distance(at.xz, speaker.xy) / speaker.z).x; vSaid = spoken.rgb * said_ * sqrt(said_) * exp(-inside.y * 1.5);
        float packed = spot.w * 32767.; vKind = floor(packed / 5400. + .00005); vOpen = (packed - vKind * 5400.) / 5399.;${few ? '' : ' if (vKind > 4.5) vUv.xy += glance() * vec2(.0085, .0022); if (lid > 0.) vOpen = mix(vOpen, max(vOpen, .9), shut());'}
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: `precision highp sampler2DArray; ${few ? 'uniform sampler2D distant;' : 'uniform sampler2DArray wear;'} uniform sampler2D rows; uniform vec3 flash;
      varying vec3 vUv, vAt, vFacing, vSaid; varying float vKind, vOpen, vHigh, vGlow; flat varying int vWho; flat varying float vPart, vShown; varying vec2 vRest; uniform float time; ${haze} ${few ? '' : thin} ${seasonal(few ? knitted.far.dot : knitted.dot + quilted.dot)}
      vec3 turned(vec3 c, float a) { const vec3 k = vec3(.57735); float s = sin(a), o = cos(a); return max(c * o + cross(k, c) * s + k * dot(k, c) * (1. - o), 0.); }
      uniform int ownRow;
      vec4 cell(int i) { return texelFetch(rows, ivec2(i, vWho), 0); }
      void main() {
        if (vShown < 1. && fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.0671106, .0058372)))) >= vShown) discard;
        ${few ? '' : 'if (vWho == ownRow ? thin(vAt, .12, .4) : thin(vAt, .75, 1.2)) discard;'}
        // What goes for the whole person is looked up here. Handing it down from every corner cost more than all the rest.
        vec4 vDye = cell(3), l0 = cell(4), l1 = cell(5), l2 = cell(6), vLegs = cell(8); vec3 vWarm = l0.rgb, vHolo = l1.rgb, vFrom = vec3(l0.w, l2.w, l1.w), vBeside = l2.xyz;
        ${few ? `// From further off everyone is one closed skin, painted from two sides.
        vec4 seen = texture2D(distant, vUv.xy); float known = clamp(seen.a * 4. - 3., 0., 1.), below = clamp(3. - seen.a * 4., 0., 1.); const bool strands = false, body = true; const float solid = 1., eye_ = 0.;` : `vec4 seen = texture(wear, vUv); float known = clamp(seen.a * 2. - 1., 0., 1.); bool eye = vKind > 4.5; float eye_ = float(eye); float below = eye ? 0. : step(2.5, vKind); bool strands = vKind > 1.5 && below < .5, body = vKind < .5 || below > .5;
        float solid = strands ? clamp((known - .35) / max(fwidth(known), .08) + .5, 0., 1.) : 1.; if (solid < .05) discard;`}
        float skin = body ? known : strands${few ? '' : ' || eye'} ? 0. : smoothstep(.06, .2, seen.r - seen.b * .72) * smoothstep(.12, .3, seen.r);
        vec3 worn = turned(seen.rgb, vDye.w); worn = mix(worn, vec3(dot(worn, vec3(.3, .6, .1))), .24 * min(abs(vDye.w), 1.)); worn = mix(worn * vDye.rgb, mix(seen.rgb, vec3(dot(seen.rgb, vec3(.3, .6, .1))), vLegs.w) * (vKind > 3.5 ? vec3(1.) : vLegs.rgb), below); vec3 c = body ? mix(worn, seen.rgb, known) : seen.rgb;
        ${seasonal(`if (body) { vec4 wool = knitted(seen.rgb, known${few ? ', below' : ', smoothstep(3., 1.2, distance(cameraPosition, vAt))'}); c = mix(c, wool.rgb, wool.a); skin *= 1. - wool.a; }${few ? '' : `
        float coated = body && below < .5 && vCoat.w != 0. ? smoothstep(.35, .65, vKnit.x) * (1. - smoothstep(.45, .55, vKnit.z)) : 0.; vec2 quilt = quilted(); c = mix(c, coat(quilt), coated); skin *= 1. - coated;`}`)}
        ${costume.dot(few)}
        // White cloth is never quite white.
        c *= 1. - .42 * smoothstep(.35, 1., dot(c, vec3(.3, .6, .1)));
        // Dark skin is lit for, as a camera crew would: a little more light goes in, and more of it shines back.
        float deep = skin * smoothstep(.2, .02, dot(c, vec3(.3, .6, .1))); c *= 1. + .75 * deep;
        vec3 n = normalize(vFacing), v = normalize(cameraPosition - vAt); 
        ${few ? '' : `// Up close the folds painted on the cloth catch the light too.
        float fold = dot(texture(wear, vUv, 1.6).rgb, vec3(.35, .5, .15)) * smoothstep(9., 2.5, distance(cameraPosition, vAt)) * (strands ? .5 : mix(1., .3, skin));${seasonal(' float gap = 1. - .8 * quilt.y * coated; fold = mix(fold, quilt.x * .55 * smoothstep(20., 9., distance(cameraPosition, vAt)), coated);')} vec3 px = dFdx(vAt), py = dFdy(vAt), r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1);
        vec3 slope = sign(det) * (dFdx(fold) * r1 + dFdy(fold) * r2); n = normalize(abs(det) * n - slope * .02);`}
        float open = mix(.25, 1., vOpen) * mix(.55, 1., smoothstep(0., .9, vHigh)), up = n.y * .5 + .5;
        // Evening sky from above, warm stone from below.
        vec3 light = mix(vec3(.13, .1, .1) + vWarm * .13 + vHolo * .12, vec3(.17, .21, .36), up) * open;
        // Next to a hologram the rest of the evening looks darker, as it does to an eye.
        float bright = max(vHolo.r, max(vHolo.g, vHolo.b)), shone = smoothstep(.08, .5, bright); light *= 1. - .45 * shone;
        // Coloured light would turn a face green or grey, so a face gets half of it in plain moonlight.
        vec3 holo = mix(vHolo, bright * vec3(.62, .74, .95), .6 * max(skin, eye_));
        // Whatever faces you catches a little of the square behind you.
        light += vec3(.1, .085, .1) * max(dot(n, v), 0.) * open;
        // Skin lets light creep round and through it, cloth much less.
        vec3 wrap = mix(vec3(.14), vec3(.5, .28, .2), skin); float a = dot(n, vFrom), b = dot(n, vBeside);
        light += vWarm * max((a + wrap) / (1. + wrap), 0.) * mix(.6, 1., vOpen) * 1.25 + holo * max((b + wrap) / (1. + wrap), 0.) * mix(.6, 1., vOpen) * 2.1;
        light += vec3(.11, .15, .27) * max(dot(n, vec3(-.38, .5, -.78)), 0.) * vOpen * (1. - .6 * shone);
        // The ring of lit trees glows on whichever side of you is turned to it, more so near the edge of the square.
        vec2 out_ = (vAt.xz - vec2(0., -15.)) / vec2(33., 28.); float ring = smoothstep(.1, .9, length(out_)), turned_ = dot(n.xz, normalize(out_ + 1e-4));
        vec3 trees = vec3(1., .56, .22) * ring; light += trees * .34 * max(turned_ * .8 + .2, 0.) * vOpen;
        light += vec3(.62, .78, 1.15) * vGlow * vOpen; light += vSaid * (.9 - .6 * n.y);
        light += flash * (.25 + max(dot(n, ${FROM}), 0.)) * vOpen;
        vec3 sum = c * light;
        float tight = strands ? 26. : skin > .5 ? 22. : 12., much = strands ? .14 : mix(.035, .1, skin) + .07 * deep${few ? '' : seasonal(' + .06 * coated')}, edge = pow(max(1. - max(dot(n, v), 0.), 0.), 4.);
        sum += (vWarm * pow(max(dot(n, normalize(vFrom + v)), 0.), tight) + vHolo * pow(max(dot(n, normalize(vBeside + v)), 0.), tight)) * much${few ? '' : seasonal(' * gap')} * vOpen * (strands ? c * 5. + .25 : vec3(1.));
        ${costume.shine}
        // Light catches the edge of someone standing in front of it.
        sum += edge${few ? '' : seasonal(' * gap')} * vOpen * (vec3(.05, .07, .13) * up + vHolo * .55 * max(-dot(vBeside, v) + .35, 0.) + vWarm * .4 * max(-dot(vFrom, v) + .35, 0.) + trees * 1.1 * max(turned_ + .35, 0.)) * (.35 + c + .35 * deep);
        ${few ? '' : `// Eyes are wet: the lights stand in them, and a little of the sky always does.
        if (eye) {
          vec3 r = reflect(-v, n); float sky = dot(r, normalize(v + vec3(.12, .5, .12)));
          sum = sum * .72 + (vHolo * .8 * smoothstep(.955, .985, dot(r, vBeside)) + vWarm * 1.6 * smoothstep(.975, .99, dot(r, vFrom)) + vec3(.5, .54, .62) * smoothstep(.978, .99, sky)) * mix(.4, 1., vOpen);
        }`}
        gl_FragColor = vec4(hazy(sum, vAt), solid);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The shape of a person, laid flat on the ground away from the light. The stencil keeps two parts of one shadow from adding up. */
const shadow = (shared: Record<string, T.IUniform>, lot: number) => new T.ShaderMaterial({
  uniforms: { ...shared, lot: { value: lot } }, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp,
  vertexShader: `${stood(true, false)} varying float vDark;
    void main() {
      vec3 at = standing(); vec4 sun = cell(7); float under = fract(cell(10).y) * 16., high = max(at.y - under, 0.), stretch = min(high / max(sun.y - high, .35), 2.6);
      vDark = sun.w * cell(11).x * (1. - .72 * smoothstep(.2, 2.6, high * (1. + stretch * .5))); vec3 flat_ = vec3(at.x + (at.x - sun.x) * stretch, .014 + under, at.z + (at.z - sun.z) * stretch);
      gl_Position = projectionMatrix * viewMatrix * vec4(flat_, 1.);
    }`,
  fragmentShader: 'varying float vDark; void main() { gl_FragColor = vec4(0., 0., .01, vDark); }',
});

export async function crowd(scene: T.Scene, { data, more, distant, wear, reader }: Awaited<ReturnType<typeof hangCrowd>>, light: Lights, { reach, shadows, seats, voice }: { reach: [number, number, number]; shadows: number; seats: Seat[]; voice: Speaking['uniforms'] }) {
  const { head: pack, part } = open<Pack>(data);

  // Joint by joint in the file, pose by pose on the graphics card.
  const course = lessons(more), lines = pack.rows + course.rows + pack.spans.reduce((sum, { stand }) => sum + stand[1] * 2, 0) + POSES + STRUM.count + BANTER.count;
  const packed = new Int16Array(pack.rows * pack.joints * 8), poses = new Float32Array(lines * pack.joints * 8), small = new Uint16Array(poses.length), size = sheet(pack.joints, lines), half = new Uint16Array(size.wide * size.high * 4);
  reader.decodeVertexBuffer(new Uint8Array(packed.buffer), pack.rows * pack.joints, 16, part(pack.moves));
  for (let j = 0; j < pack.joints; j++) for (let r = 0; r < pack.rows; r++) for (let k = 0; k < 8; k++) poses[(r * pack.joints + j) * 8 + k] = packed[(j * pack.rows + r) * 8 + k] / 32760 * (k < 4 ? 1 : pack.wide / pack.tall);
  await breath();
  let line = pack.rows;
  pack.spans.forEach(({ run }, sex) => { run[3] = longer(poses, pack.joints, pack.tall, sex as 0 | 1, run); });
  pack.spans.forEach((spans, sex) => { for (const [move, make] of [['film', raise], ['cup', sip]] as const) { spans[move] = make(poses, pack.joints, pack.tall, sex as 0 | 1, spans.stand, spans.phone, line); line += spans.stand[1]; } });
  const tricks = rehearse(poses, pack.joints, pack.tall, pack.spans, line); pack.spans.forEach(spans => Object.assign(spans, tricks));
  line += POSES; for (const [move, plays] of [['strum', true], ['banter', false]] as const) { pack.spans[1][move] = strum(poses, pack.joints, pack.tall, pack.spans[1].phone, line, plays); line += pack.spans[1][move][1]; }
  await breath();
  course.learn(poses, pack.tall, line).forEach((learnt, sex) => Object.assign(pack.spans[sex], learnt));
  for (let i = 0; i < small.length; i++) small[i] = T.DataUtils.toHalfFloat(poses[i]);
  fill(small, half, pack.joints, lines);
  const moves = new T.DataTexture(half, size.wide, size.high, T.RGBAFormat, T.HalfFloatType); moves.needsUpdate = true;

  const cells = new Float32Array(MOST * CELLS * 4), rows = new T.DataTexture(cells, CELLS, MOST, T.RGBAFormat, T.FloatType);
  const shared = { moves: { value: moves }, rows: { value: rows }, wear: { value: wear }, distant: { value: distant }, tall: { value: pack.tall }, time: { value: 0 }, flash: light.flash, glows: { value: glows(pack.spans) }, ownRow: { value: -1 }, ...voice };
  const { bodies } = pack;
  /** Pours everyone's shape into one pair of buffers. */
  const poured = async (shapes: Shaped[]): Promise<Shapes> => {
    const total = shapes.reduce((sum, { points }) => sum + points[2], 0), raw = new ArrayBuffer(total * 24), index = new Uint32Array(shapes.reduce((sum, { levels }) => sum + levels.reduce((all, [, , size]) => all + size, 0), 0));
    const starts: number[] = [], sizes: number[] = []; let base = 0, at = 0;
    for (const [i, { points: [offset, length, count], levels }] of shapes.entries()) {
      reader.decodeVertexBuffer(new Uint8Array(raw, base * 24, count * 24), count, 24, part([offset, length]));
      for (const [from, long, size] of levels) {
        const some = index.subarray(at, at + size); reader.decodeIndexBuffer(new Uint8Array(index.buffer, at * 4, size * 4), size, 4, part([from, long]));
        for (let k = 0; k < size; k++) some[k] += base;
        starts.push(at); sizes.push(size); at += size;
      }
      base += count; if (i % 6 === 5) await breath();
    }
    // Five ways of reading the same bytes, one buffer on the graphics card for each way.
    const page = <A extends T.TypedArray>(array: A, stride: number) => new T.InterleavedBuffer(array, stride), shorts = page(new Int16Array(raw), 12), signed = page(new Int8Array(raw), 24), plain = page(new Uint8Array(raw), 24), wide = page(new Uint16Array(raw), 12);
    const geometry = new T.BufferGeometry(), spot = new T.InterleavedBufferAttribute(shorts, 4, 0, true); geometry.setIndex(new T.BufferAttribute(index, 1));
    geometry.setAttribute('position', spot); geometry.setAttribute('spot', spot); geometry.setAttribute('normal', new T.InterleavedBufferAttribute(signed, 3, 8, true));
    geometry.setAttribute('lid', new T.InterleavedBufferAttribute(signed, 1, 11));
    geometry.setAttribute('joint', new T.InterleavedBufferAttribute(plain, 4, 12)); geometry.setAttribute('weight', new T.InterleavedBufferAttribute(plain, 4, 16, true));
    // Only the busker opens his mouth.
    const mouths = new Uint8Array(total); if (shapes.length > BODY && shapes === bodies) { const first = shapes.slice(0, BODY).reduce((sum, { points }) => sum + points[2], 0), lot = shapes.slice(0, BODY).reduce((sum, { levels }) => sum + levels.length, 0); mouths.set(jaw(shorts.array as Int16Array, 12, index.subarray(starts[lot], starts[lot] + sizes[lot]), first, shapes[BODY].points[2], pack.tall), first); }
    geometry.setAttribute('jaw', new T.BufferAttribute(mouths, 1, true));
    geometry.setAttribute('face', new T.InterleavedBufferAttribute(wide, 2, 10, true));
    return { geometry, starts, sizes };
  };
  await breath();
  const fine = await poured(bodies), whole = await poured(bodies.map(({ far }) => far)), only = (level: number): Shapes => ({ ...whole, starts: whole.starts.filter((_, i) => i % 2 === level), sizes: whole.sizes.filter((_, i) => i % 2 === level) });
  // Who is drawn as what: every body up close at two levels, further off at two more, and once for their shadow and their reflection.
  const FAR = bodies.length * 2, FLAT = bodies.length * 4, LOTS = bodies.length * 5, ALL = LOTS + (winter ? bodies.length * HATS : 0), lots = Array.from({ length: ALL }, () => new Int16Array(MOST)), filled = new Int32Array(ALL);
  const near = many(fine, cloth(shared, false, 0)), away = many(whole, cloth(shared, true, FAR)), flat = many(only(0), shadow(shared, FLAT), 2), twin = many(only(1), cloth(shared, true, FLAT));
  const caps = winter ? hats(fine.geometry, bodies.map(({ points }) => points[2]), pack.tall) : null, hung = caps && many(caps, woolly(shared, stood(false, true, HUNG), LOTS, reach[2]));
  twin.mesh.layers.set(MIRROR); scene.add(near.mesh, away.mesh, flat.mesh, twin.mesh); if (hung) scene.add(hung.mesh);
  const show = (lot: number, row: number) => { lots[lot][filled[lot]++] = row; };
  const list = (i: number, value: number) => { cells[((i >> 2) * CELLS + LIST) * 4 + (i & 3)] = value; };
  /** Writes down who is drawn as what, for the graphics card to look up. */
  const enlist = () => {
    let next = ALL;
    for (const [from, to, ...shapes] of [[0, FAR, near], [FAR, FLAT, away], [FLAT, LOTS, flat, twin], ...hung ? [[LOTS, ALL, hung]] : []] as [number, number, ...ReturnType<typeof many>[]][]) {
      let shape = from; for (const some of shapes) some.clear();
      for (let lot = from; lot < to; lot++) {
        const count = filled[lot]; if (!count) continue;
        for (const some of shapes) some.add(lot - from, count);
        list(shape++, next); for (let i = 0; i < count; i++) list(next++, lots[lot][i]);
        filled[lot] = 0;
      }
      for (const some of shapes) some.done();
    }
  };
  const screens = phones(scene, shared, 256); screens.mesh.layers.enable(MIRROR);
  const drinks = cups(scene, shared, 128), ridden = scooters(scene, shared, 128); ridden.mesh.layers.enable(MIRROR);
  const warm = winter ? wraps(scene, shared, 256) : null;

  // The dark patch right under someone's feet, whatever the light.
  const blot = document.createElement('canvas'); blot.width = blot.height = 64;
  const ink = blot.getContext('2d')!, fade = ink.createRadialGradient(32, 32, 2, 32, 32, 32);
  fade.addColorStop(0, '#000f'); fade.addColorStop(0.45, '#0009'); fade.addColorStop(1, '#0000'); ink.fillStyle = fade; ink.fillRect(0, 0, 64, 64);
  const shade = new T.InstancedMesh(new T.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blot), transparent: true, depthWrite: false, fog: false }), MOST);
  shade.frustumCulled = false; shade.renderOrder = 1; shade.count = 0; shade.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(shade);
  const patches = shade.instanceMatrix.array; for (let i = 0; i < MOST; i++) shade.setMatrixAt(i, new T.Matrix4());

  // All of it is there inside the Town Hall as well, except the reflections.
  for (const { mesh } of [near, away, flat, ...hung ? [hung] : [], screens]) mesh.layers.enable(WITHIN);
  for (const each of [shade, ...drinks.all, ...warm ? [warm.worn] : []]) each.layers.enable(WITHIN);
  const landed: Landed[] = [], goes = (move: Move): move is Gait => move === 'walk' || move === 'run';
  const people = new Map<number, Someone>(), leaving = new Map<number, Someone>(), free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
  const color = new T.Color();
  const dress = (someone: Someone, n: number, look: Look) => {
    someone.body = (look[0] * 16 + look[1]) % bodies.length;
    // The same clothes come in many colours, so two people in one coat still differ. Everybody watching sees the same ones.
    const seed = look.reduce((sum, value) => Math.imul(sum, 31) + value | 0, n + 7), kind = hash(seed), pale = 0.66 + hash(seed + 1) * 0.5;
    color.setHSL(hash(seed + 2), 0.3 * hash(seed + 3), 0.5).multiplyScalar(pale * 1.9);
    cells.set(kind < 0.16 ? [pale, pale, pale, 0] : [color.r, color.g, color.b, (hash(seed + 4) - 0.5) * (kind < 0.55 ? 1.8 : 6.2)], (someone.row * CELLS + 3) * 4);
    // Trousers keep to the colours trousers come in.
    const [tint, grey] = LEGS[Math.floor(hash(seed + 5) * LEGS.length)], worn = 0.8 + hash(seed + 6) * 0.45;
    cells.set([tint[0] * worn, tint[1] * worn, tint[2] * worn, grey], (someone.row * CELLS + 8) * 4);
    cells[(someone.row * CELLS + 10) * 4 + 2] = winter && coated(someone.body, hash(seed + 10)) ? dyed(hash(seed + 11)) : 0;
    // Two in five wear a hat, and half of those the red one while the fir is up.
    someone.hat = !caps?.fits[someone.body] || hash(seed + 7) > 0.42 ? -1 : festive && hash(seed + 8) < 0.5 ? 2 : hash(seed + 9) < 0.6 ? 1 : 0;
    someone.cup = someone.body !== HOODED[0] && hash(seed + 12) < (winter ? 0.16 : 0.07);
  };
  // Two people can be told to stand on the same stone. A coarse grid finds who is that close, and each takes half a step back.
  const WIDE = 0.52, TILE = 0.6, TILES = 160, first = new Int16Array(TILES * TILES), after = new Int16Array(MOST), close: (Someone | undefined)[] = Array(MOST);
  // The rooms of the town hall lie further off than the grid is wide, so it starts again there.
  const tile = (at: number) => 1 + ((Math.floor(at / TILE) + TILES / 2) % (TILES - 2) + TILES - 2) % (TILES - 2);
  const spread = (dt: number, me: number) => {
    const step = Math.min(0.4, dt * 4), back = Math.min(0.2, dt * 0.35), still = people.get(me); first.fill(-1); close.fill(undefined);
    for (const someone of people.values()) {
      // Far away nobody can tell who stands in whom, so they sort themselves out now and then.
      if (someone.hidden || someone.distant && turn % 8) continue;
      someone.asideX -= someone.asideX * back; someone.asideZ -= someone.asideZ * back;
      if (someone.seat) continue;
      const x = someone.x + someone.asideX, z = someone.z + someone.asideZ, i = tile(x), j = tile(z + 15);
      for (let near = 0; near < 9; near++) {
        for (let row = first[(j + (near / 3 | 0) - 1) * TILES + i + near % 3 - 1]; row >= 0; row = after[row]) {
          const other = close[row]!; let dx = x - other.x - other.asideX, dz = z - other.z - other.asideZ;
          if (dx * dx + dz * dz >= WIDE * WIDE) continue;
          let apart = Math.sqrt(dx * dx + dz * dz);
          if (apart < 0.02) { dx = Math.sin(someone.roll * 6.28); dz = Math.cos(someone.roll * 6.28); apart = 1; }
          const push = (WIDE - Math.min(apart, WIDE - 0.02)) * step / apart, mine = someone === still || someone.part || someone.rest ? 0 : other === still || other.part || other.rest ? 1 : 0.5;
          someone.asideX += dx * push * mine; someone.asideZ += dz * push * mine;
          other.asideX -= dx * push * (1 - mine); other.asideZ -= dz * push * (1 - mine);
        }
      }
      after[someone.row] = first[j * TILES + i]; first[j * TILES + i] = someone.row; close[someone.row] = someone;
    }
  };
  const camera = new T.Vector3(), frustum = new T.Frustum(), lens = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(), 1.2), lit = nowhere();
  /** When a firework last lit the square, and what time it is. */
  let burst = -99, now = 0, turn = 0;
  const news: Line = { wait: 0.35 };
  /** Sets a move going: which poses, how many a second, and when it began. */
  const play = (o: number, [from, count, rate]: Span, at: number, pace: number) => { cells[o] = from; cells[o + 1] = count; cells[o + 2] = rate * pace; cells[o + 3] = now - at / pace; };

  /** Where a head turns: to a friend, to the fireworks, or up to the giant they came to hear. Now and then they look away. */
  const attend = (someone: Someone, clock: number, heard: Someone | null | undefined, look: boolean, busy: boolean) => {
    someone.toHeads = 0; if (busy) return;
    const giant = someone.host >= 0 ? light.places[someone.host] : null; let to = 0, high = 0, sure = 0;
    if (heard) { to = Math.atan2(heard.x - someone.x, heard.z - someone.z); high = Math.atan2(heard.size - someone.size, 0.8); sure = 0.8; }
    else if (look) { to = Math.atan2(-someone.x, -60 - someone.z); high = 0.42; sure = 0.9; }
    else if (giant && giant.w > 0.5 && hash(Math.floor(clock / 5 + someone.roll * 7) * 31 + someone.row) > 0.2) {
      const wide = giant.x - someone.x, deep = giant.z - someone.z, far = Math.hypot(wide, deep);
      if (far < 28 && wide * Math.sin(someone.toFace) + deep * Math.cos(someone.toFace) > far * 0.25) { to = Math.atan2(wide, deep); high = Math.min(0.5, Math.atan2(giant.y * FACE - 1.6, far) * 0.8); sure = 0.85; }
    }
    const off = Math.atan2(Math.sin(to - someone.face), Math.cos(to - someone.face)); if (!sure || Math.abs(off) > 2) return;
    someone.toRound = Math.max(-1.1, Math.min(1.1, off)); someone.toUp = high; someone.toHeads = sure;
  };

  /** A file with moves kept from before may not have the newest. Then they just stand. */
  const known = (someone: Someone, move: Move): Move => pack.spans[bodies[someone.body].sex][move] ? move : 'stand';
  const swap = (someone: Someone, next: Move, at: number, back: boolean) => {
    const how = change(someone, next, at, back); if (how) { const [, count, rate] = pack.spans[bodies[someone.body].sex][someone.was]; someone.wasEnd = goes(someone.was) ? Infinity : last(someone.wasAt, count, rate); } return how;
  };
  /** Moves one person on: where they walk, who they look at, and what they do meanwhile. `met` is you, standing by them. */
  const live = (n: number, someone: Someone, clock: number, dt: number, mine: boolean, met: Someone | null, festive: boolean) => {
    if (someone.part) {
      const { at, ease, pace = 1 } = someone.part, move = known(someone, someone.part.move);
      if (move !== someone.now) swap(someone, move, at, false); else someone.hurry = false;
      if (move === someone.now) { someone.pace = pace; someone.at = at; } else someone.at += dt * someone.pace;
      someone.wasAt += dt * someone.wasPace; someone.ease = Math.min(1, someone.ease + dt / (someone.hurry ? Math.min(ease, EASE) : ease)); return;
    }
    const { way } = someone, on = someone.led ? null : follow(way, news, dt), round = 1 - Math.exp(-14 * dt), fromX = someone.x, fromZ = someone.z;
    // The corners between one place and the next are rounded off.
    if (someone.led) { someone.x = someone.toX; someone.z = someone.toZ; } else { someone.x += (way.x - someone.x) * round; someone.z += (way.z - someone.z) * round; }
    const went = Math.hypot(someone.x - fromX, someone.z - fromZ) / Math.max(dt, 0.001), dx = someone.toX - someone.x, dz = someone.toZ - someone.z, away = Math.hypot(dx, dz);
    // Being put somewhere else is not walking.
    someone.speed += ((went > 14 ? 0 : went) - someone.speed) * round;
    someone.deck = Math.min(1, Math.max(0, someone.deck + (someone.ride ? dt : -dt) / 0.22));
    if (someone.ride) {
      const was = someone.face, bend = on && way.ahead.length && away > 0.05 ? on[2] : someone.toFace; someone.face += around(bend - was) * (1 - Math.exp(-(someone.led ? 30 : 8) * dt)); someone.turn = 0;
      const ahead = (someone.x - fromX) * Math.sin(someone.face) + (someone.z - fromZ) * Math.cos(someone.face); if (went < 14) someone.rolled = (someone.rolled + ahead * SPIN) % (Math.PI * 2);
      const rolls = someone.speed > (someone.now === 'ride' || someone.now === 'coast' ? 0.3 : 0.55), { sex } = bodies[someone.body], next = known(someone, rolls ? sex ? 'ride' : 'coast' : sex ? 'prop' : 'halt');
      someone.lean += ((rolls ? leaning(someone.speed, around(someone.face - was) / Math.max(dt, 0.004)) : 0) - someone.lean) * (1 - Math.exp(-6 * dt));
      // Which pose it is goes with the lean, and time all but stands still in it.
      const bent = Math.min(BENDS - 1.01, (someone.lean + 1) / 2 * (BENDS - 1)) / BENDS;
      if (next !== someone.now) { swap(someone, next, rolls ? bent : 0, true); } else someone.hurry = false;
      const posed = someone.now === 'ride' || someone.now === 'coast'; someone.pace = posed ? 0.001 : 1; someone.at = posed ? bent : someone.at + dt;
      someone.wasAt += dt * someone.wasPace; someone.ease = Math.min(1, someone.ease + dt / EASE); someone.act = null; someone.toHeads = 0; someone.heads *= Math.exp(-5 * dt); someone.still = false; return;
    }
    // Fireworks go up over the town hall, and most people who stand about turn to look, each in their own time.
    const idle = !mine && someone.speed < 0.35 && !someone.seat && !someone.rest, heard = idle && someone.heed > clock ? people.get(someone.toward) : idle && met && someone.roll < (someone.watching ? 0.2 : 0.8) && Math.hypot(met.x - someone.x, met.z - someone.z) < 2.4 ? met : null, look = festive && idle && !heard && !someone.watching && someone.roll < 0.85;
    const face = someone.seat && away > 0.2 ? Math.atan2(dx, dz) : heard ? Math.atan2(heard.x - someone.x, heard.z - someone.z) : look ? Math.atan2(-someone.x, -60 - someone.z) + (someone.roll - 0.42) * 0.6 : on && away > 0.05 ? on[2] : someone.toFace;
    const turned = Math.atan2(Math.sin(face - someone.face), Math.cos(face - someone.face));
    // Whoever stands about turns like a person: it gets going, and comes to rest. Whoever walks goes where they look at once.
    if (idle) { const quick = 2.6 + someone.roll * 2.4, off = Math.exp(-quick * dt), push = someone.turn - quick * turned; someone.face += turned * (1 - off) + push * dt * off; someone.turn = (someone.turn - quick * push * dt) * off; }
    else { someone.face += turned * (1 - Math.exp(-11 * dt)); someone.turn = 0; }

    const spans = pack.spans[bodies[someone.body].sex], mood = hash(Math.floor(clock / 23 + someone.roll * 9) * 7919 + someone.row) * (mine ? 0.76 : 1);
    const moving = someone.speed > (goes(someone.now) ? 0.25 : 0.35), wanted: Move = moving ? gait(someone.speed, on ? on[3] : someone.move, someone.now === 'run') : someone.act ?? (someone.seat && away < 0.2 ? mood < 0.25 ? 'sit' : mood < 0.4 ? 'lean' : pick(BENCHED, Math.floor(mood * 1e6)) : someone.rest && clock - way.told > (someone.led ? 0.12 : 0.5) ? pick(someone.rest === 2 ? LYING : DOWN, n) : someone.cup ? 'cup' : REST.find(([, upTo]) => mood < upTo)?.[0] ?? (mood < 0.92 ? (someone.watching || look ? 'film' : 'listen') : 'phone'));
    const next = known(someone, wanted); if (moving) someone.act = null;
    const { sex } = bodies[someone.body], long = (move: Move) => spans[move][1] / spans[move][2], tells = Math.abs(someone.x - camera.x) + Math.abs(someone.z - camera.z) < 60 && !someone.hidden;
    // Whoever stood still was left alone for a few pictures, and the first step is no longer than one of them.
    let begins = dt; if (next === someone.now) someone.hurry = false;
    else {
      const legs = goes(someone.now) ? someone.now : null;
      const how = swap(someone, next, goes(next) ? legs ? matched(sex, legs, next, someone.at / long(legs)) * long(next) : 0.1 * long(next) : next === someone.act ? 0 : someone.roll * 40, next !== someone.act); if (how === 'new') begins = Math.min(dt, 0.035);
      // The other foot closes up, unless one came down just now.
      if (how && legs && !moving && tells && clock - someone.stepped > 0.2) landed.push({ n, x: someone.x, z: someone.z, face: someone.face, foot: someone.foot = -someone.foot, run: false, last: true });
    }
    const doing = someone.now;
    someone.pace = goes(doing) ? cadence(someone.speed / spans[doing][3] / someone.size, doing) : 0.92 + someone.roll * 0.16;
    if (goes(doing)) {
      const foot = landing(sex, doing, someone.at / long(doing), (someone.at + dt * someone.pace) / long(doing)), run = doing === 'run', ahead = (run ? 0.12 : 0.27) * someone.size;
      if (foot) { someone.foot = foot; someone.stepped = clock; if (tells) landed.push({ n, x: someone.x + someone.asideX + Math.sin(someone.face) * ahead + Math.cos(someone.face) * 0.075 * foot, z: someone.z + someone.asideZ + Math.cos(someone.face) * ahead - Math.sin(someone.face) * 0.075 * foot, face: someone.face, foot, run, last: false }); }
    }
    someone.at += dt * someone.pace; someone.wasAt += dt * someone.wasPace; someone.ease = Math.min(1, someone.ease + begins / (moving || someone.hurry || someone.act || someone.was === 'walk' || someone.was === 'run' ? EASE : SETTLE));
    if (someone.act && someone.now === someone.act && someone.at > someone.until) someone.act = null;

    if ((someone.row + turn) % 4 === 0) attend(someone, clock, heard, look, moving || AWAY.includes(next));
    const soft = 1 - Math.exp(-(2.2 + someone.roll * 2.5) * dt);
    if (someone.toHeads) { someone.round += (someone.toRound - someone.round) * soft; someone.up += (someone.toUp - someone.up) * soft; }
    someone.heads += (someone.toHeads - someone.heads) * soft;
    someone.still = !mine && !moving && !someone.act && away < 0.01 && someone.speed < 0.02 && someone.ease === 1 && Math.abs(turned) < 0.01 && Math.abs(someone.turn) < 0.01 && Math.abs(someone.toHeads - someone.heads) < 0.01 && (!someone.toHeads || Math.abs(someone.toRound - someone.round) + Math.abs(someone.toUp - someone.up) < 0.02);
  };

  /** Whoever stands near someone turns to them for a while, but not everyone who is listening to a host. */
  const notice = (n: number, reach: number, long: number) => {
    const someone = people.get(n);
    if (someone && !someone.hidden) for (const other of people.values()) if (other !== someone && Math.hypot(other.x - someone.x, other.z - someone.z) < reach && other.roll < (other.watching ? 0.3 : 0.9)) { other.toward = n; other.heed = now + long + other.roll; other.still = false; }
  };

  return {
    people, notice, shared,
    /** The feet that came down since the last picture. */
    landed,
    add(n: number, look: Look, [x, z, face, move]: Pose) {
      const known = people.get(n);
      if (known) { if (!known.part) dress(known, n, look); return; }
      const row = free.pop();
      if (row === undefined) return;
      const roll = hash(n + 11), seat = move ? null : seated(seats, x, z, face); if (seat) ({ x, z, face } = seat);
      const someone: Someone = {
        row, body: 0, x, z, face, toX: x, toZ: z, toFace: face, move, speed: 0, way: trail(x, z), led: false, now: 'stand', at: roll * 60, pace: 1, was: 'stand', wasAt: 0, wasPace: 1, wasEnd: Infinity, ease: 1, hurry: false, shown: 0, foot: 1, stepped: 0,
        act: null, until: 0, roll, size: 0.93 + hash(n + 5) * 0.13, hidden: false, watching: false, asideX: 0, asideZ: 0, seat, rest: seat ? 0 : resting(x, z, move), ride: move === RIDING, deck: move === RIDING ? 1 : 0, lean: 0, rolled: 0, colour: n, toward: 0, heed: 0,
        distant: false, owed: 0, drawn: -9, litX: 1e3, litZ: 0, dark: 0, host: -1, round: 0, up: 0, heads: 0, toRound: 0, toUp: 0, toHeads: 0, hat: -1, cup: false, still: false, turn: 0, part: null, tall: footing(x, z),
      };
      people.set(n, someone); dress(someone, n, look);
    },
    remove(n: number) {
      const someone = people.get(n);
      if (!someone) return;
      // Whoever is in the picture goes softly.
      people.delete(n); if (someone.drawn < turn || someone.hidden || someone.part) free.push(someone.row); else leaving.set(someone.row, someone);
    },
    clear() { for (const [n, { row, part }] of people) if (!part) { free.push(row); people.delete(n); } },
    /** Puts a street performer in their place, in their costume. They answer to `direct` from then on. Tells which row is theirs. */
    cast(n: number, body: number, wears: number, [x, z, face]: [number, number, number], size: number, high: number, dye = wears ? 0.8 : 1) {
      this.add(n, [body >> 4, body & 15], [x, z, face, 0]);
      const someone = people.get(n); if (!someone) return -1;
      Object.assign(someone, { part: { move: 'stand', at: 0, ease: SETTLE, high }, size, hat: -1, cup: false, seat: null, x, z, face, toX: x, toZ: z, toFace: face, led: true });
      const o = someone.row * CELLS * 4; cells.set([dye, dye, dye, 0], o + 12); cells.set(wears ? [0.6, 0.6, 0.6, 0.9] : [0.8, 0.8, 0.85, 0.2], o + 32); cells[o + 42] = 0; cells[o + 43] = wears;
      return someone.row;
    },
    direct(n: number, move: Move, at: number, ease: number, pace = 1) { const part = people.get(n)?.part; if (part) Object.assign(part, { move, at, ease, pace }); },
    /** How wide the mouth of somebody without a costume is open. It goes under nought where a costume goes over. */
    speak(n: number, mouth: number) { const someone = people.get(n); if (someone) cells[(someone.row * CELLS + 10) * 4 + 3] = -mouth; },
    /** Where they are heading. They walk there rather than jump, unless it is far. `led` is for whoever is told with every picture. */
    move(n: number, [x, z, face, move]: Pose, led = false, seat = led || move ? null : seated(seats, x, z, face)) {
      const someone = people.get(n);
      if (!someone) return;
      if (seat) ({ x, z, face } = seat);
      const { way } = someone, away = Math.hypot(x - someone.x, z - someone.z), rest = seat ? 0 : resting(x, z, move, led ? way : undefined);
      if (led) { if (x !== way.x || z !== way.z) way.told = now; way.x = x; way.z = z; } else if (away > 14) { halt(way, x, z); Object.assign(someone, { x, z, face }); } else if (seat) sent(way, x, z, face, 1.4, 1.9, 0.28); else heard(way, news, [x, z, face, move], now);
      Object.assign(someone, { toX: x, toZ: z, toFace: face, move, seat, rest, ride: move === RIDING, still: false, led });
    },
    /** A rough place, for someone too far away to be told exactly. */
    drift(n: number, x: number, z: number) {
      const someone = people.get(n);
      if (!someone) return;
      const [wasX, wasZ] = someone.seat?.spot ?? [someone.toX, someone.toZ];
      if (Math.hypot(x - wasX, z - wasZ) < 0.6) return;
      // Across the chamber somebody among the seats can only be sitting.
      const near = indoors(z) && !stands(x, z) ? seats.filter(one => Math.hypot(one.x - x, one.z - z) < 0.5)[0] : undefined;
      if (near) { this.move(n, [...near.spot, near.face, 0]); return; }
      someone.seat = null; someone.rest = 0;
      someone.toFace = Math.atan2(x - someone.x, z - someone.z);
      someone.toX = x; someone.toZ = z; someone.move = 0; someone.still = false; someone.led = false; sent(someone.way, x, z, someone.toFace, 1.3, someone.ride ? 9 : 6, 2.1);
    },
    emote(n: number, emote: number) {
      const someone = people.get(n);
      if (!someone) return;
      const act = acts[emote - 1] ?? 'wave'; someone.act = act === 'dance' ? pick(DANCES, n * 31 + Math.floor(Date.now() / 20_000)) : act; someone.still = false;
      const [, count, rate] = pack.spans[bodies[someone.body].sex][someone.act]; someone.until = Math.min(count / rate - EASE, act === 'dance' ? 11 : 6.5);
      if (someone.now === someone.act && someone.ease === 1) swap(someone, someone.act, 0, false);
      if (someone.act === 'wave') notice(n, 9, 3.5);
    },
    /** Someone who writes in the chat uses their hands, for about as long as it would take to say it. */
    talk(n: number, letters: number) {
      const someone = people.get(n), long = Math.min(7, 2 + letters * 0.06);
      if (!someone) return;
      if (!someone.act && !someone.seat && !someone.rest) Object.assign(someone, { act: 'talk', until: long, still: false });
      notice(n, 6, long);
    },
    /** Something hot to drink, for as long as they are here. */
    treat(n: number) { const someone = people.get(n); if (someone && !someone.part && someone.body !== HOODED[0]) { someone.cup = true; someone.still = false; } },
    /** Who sits there already. */
    on(seat: Seat, but: number) { for (const [n, someone] of people) if (someone.seat === seat && n !== but) return n; return 0; },
    hide(n: number, hidden: boolean) {
      const someone = people.get(n);
      if (someone) someone.hidden = hidden;
    },
    /** Moves everyone on, and picks who is drawn and how finely from where you stand. */
    step(clock: number, dt: number, eye: T.PerspectiveCamera, me: number) {
      eye.updateMatrixWorld(); camera.setFromMatrixPosition(eye.matrixWorld);
      frustum.setFromProjectionMatrix(lens.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
      now = shared.time.value = clock; turn++; landed.length = 0; shade.count = 0; screens.clear(); drinks.clear(); ridden.clear(); warm?.clear();
      if (Math.max(light.flash.value.r, light.flash.value.g, light.flash.value.b) > 0.02) burst = clock;
      // Between two rockets they keep their phones up.
      const within = indoors(camera.z), festive = clock - burst < 20 && !within;
      spread(dt, me);
      const own = people.get(me), met = own && !own.hidden && own.speed < 0.35 ? own : null;
      shared.ownRow.value = own?.row ?? -1;
      const zoom = eye.projectionMatrix.elements[5] / 1.8;
      const draw = (n: number, someone: Someone, leaves: boolean) => {
        const { sex } = bodies[someone.body], spans = pack.spans[sex], waits = (someone.row + turn) % (someone.still ? 8 : someone.distant ? 2 : 1) !== 0;
        someone.owed += dt;
        if (!waits) { live(n, someone, clock, someone.owed, n === me, met, festive); someone.owed = 0; }
        // Nobody sees through the walls of the town hall.
        if (someone.hidden || indoors(someone.z) !== within) return;
        someone.shown = Math.min(1, Math.max(0, someone.shown + (leaves ? -dt : dt) / FADE)); const whole = someone.shown > 0.5;
        const x = someone.x + someone.asideX, z = someone.z + someone.asideZ;
        // A door can move someone a floor in one frame. Culling at the old
        // height would skip the height update on every subsequent frame.
        const ground = someone.part?.high ?? footing(x, z);
        const high = someone.tall = avatarHeight(someone.tall, ground, someone.drawn === turn - 1, dt);
        ball.center.set(x, 0.9 + high, z);
        const distance = ball.center.distanceTo(camera), far = distance / zoom, seen = frustum.intersectsSphere(ball);
        // A wall can push the chase camera through the runner. Fade only the
        // nearest surfaces of our own body instead of dropping the whole row.
        someone.distant = n !== me && (!seen || far > 22 && someone.speed < 0.35);
        if ((someone !== own && distance < 0.8) || (!seen && distance > 9)) return;
        const o = someone.row * CELLS * 4, smooth = mixed(someone.ease);
        cells[o] = x; cells[o + 1] = z; cells[o + 44] = someone.shown; cells[o + 41] = someone.body + high / 16;
        if (!waits || someone.drawn !== turn - 1) {
          cells[o + 2] = someone.face; cells[o + 3] = someone.size;
          play(o + 4, spans[someone.now], someone.at + someone.owed * someone.pace, someone.pace);
          if (smooth < 1) {
            const wasAt = someone.wasAt + someone.owed * someone.wasPace, [from, count] = spans[someone.was];
            if (wasAt < someone.wasEnd) play(o + 8, spans[someone.was], wasAt, someone.wasPace); else play(o + 8, [from + count - 1, 1, 1, 0], 0, 1);
          }
          cells[o + 36] = someone.round; cells[o + 37] = someone.up; cells[o + 38] = someone.heads; cells[o + 39] = sex;
          cells[o + 40] = 1 - smooth;
        }
        // The light on them only changes where they walk or a host starts, so those who stand still take turns at being lit again.
        if ((someone.row + turn) % (someone.still && far > 12 ? 16 : 4) === 0 || someone.drawn !== turn - 1 || Math.abs(x - someone.litX) + Math.abs(z - someone.litZ) > 0.04) {
          light.at(x, z, lit, high); someone.host = lit.host; someone.litX = x; someone.litZ = z; someone.dark = lit.dark;
          someone.watching = lit.holo.r + lit.holo.g + lit.holo.b > 0.5 && lit.beside.x * Math.sin(someone.toFace) + lit.beside.z * Math.cos(someone.toFace) > 0.5;
          cells[o + 16] = lit.warm.r; cells[o + 17] = lit.warm.g; cells[o + 18] = lit.warm.b; cells[o + 19] = lit.from.x;
          cells[o + 20] = lit.holo.r; cells[o + 21] = lit.holo.g; cells[o + 22] = lit.holo.b; cells[o + 23] = lit.from.z;
          cells[o + 24] = lit.beside.x; cells[o + 25] = lit.beside.y; cells[o + 26] = lit.beside.z; cells[o + 27] = lit.from.y;
          cells[o + 28] = lit.caster.x; cells[o + 29] = lit.caster.y; cells[o + 30] = lit.caster.z;
        }
        cells[o + 31] = someone.dark * Math.min(1, Math.max(0, (shadows - far) / 6)); someone.drawn = turn;
        if (seen) { const level = n === me || far < reach[0] ? 0 : far < reach[1] ? 1 : far < reach[2] ? 2 : 3; show((level < 2 ? 0 : FAR - 2) + someone.body * 2 + level, someone.row); }
        if (far < shadows) show(FLAT + someone.body, someone.row);
        if (seen && whole && far < 45 && (someone.now === 'film' || someone.now === 'phone')) screens.show(someone.row, sex, someone.now === 'film', smooth);
        if (seen && whole && someone.deck) ridden.show(someone.row, someone.lean, someone.rolled, mixed(someone.deck), someone.colour);
        if (seen && whole && far < 40 && someone.now === 'cup') drinks.show(someone.row, smooth);
        if (seen && whole && !someone.part) warm?.show(someone.row, far, !HOODED.includes(someone.body));
        if (seen && whole && someone.hat >= 0 && far < reach[2]) show(LOTS + someone.body * HATS + someone.hat, someone.row);
        if (seen) { const i = shade.count++ * 16; patches[i + 12] = x; patches[i + 13] = 0.012 + high; patches[i + 14] = z; }
      };
      for (const [n, someone] of people) draw(n, someone, false);
      for (const [row, someone] of leaving) { draw(0, someone, true); if (!someone.shown || someone.drawn !== turn) { leaving.delete(row); free.push(row); } }
      enlist(); rows.needsUpdate = true; screens.done(); drinks.done(); ridden.done(); warm?.done();
      shade.instanceMatrix.clearUpdateRanges(); shade.instanceMatrix.addUpdateRange(0, shade.count * 16); shade.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const texture of [moves, wear, distant, rows]) texture.dispose(); },
  };
}
