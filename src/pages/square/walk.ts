import { createJump } from './jump';
import * as T from 'three';
import { busker, SPOT, WHO } from './busker';
import { BODY } from './jaw';
import { acts, crowd, hangCrowd, loadCrowd, LOW, MIRROR, type Move } from './crowd';
import { dancers } from './dancers';
import { director, IDLE } from './director';
import { breath, taken } from './files';
import { RUN, snowy, stamina, WALK } from './gait';
import { chase } from './chase';
import { folk } from './folk';
import { fountain, landing, loadFountain, type Fountain } from './fountain';
import { beckons, BUSKER, facingUs, FOUNTAIN, ground, heading, nearest, out, restful, settle, type Rest, type Seat } from './ground';
import { building, ceiling, doorway, floor as level, footing, indoors, inRooms, onBoard, keepIn, room, slide, stands, zone, type Door } from './indoors';
import { arrived, clock as hour, since, TOAST, turning as midnight, until } from './newyear';
import { looks, pace, remember, suits } from './pace';
import { before as inFront, beside, facing as faces, inSight, THINGS, touched, type Thing } from './reach';
import { around, leave, RIDING, TOP, wheels } from './ride';
import { winter } from './season';
import type { Tuned } from './radio';
import { loadRooms, rooms, WITHIN, type Board, type Rooms } from './rooms';
import { BEAT, LONG } from './beat';
import { beats, gig, SONGS } from './setlist';
import { FIRST, stroller } from './visitors';
import { hailed, HAIL } from './who';
import { evening } from './sound';
import { pointed } from './tap';
import { FIRST as CAST, troupe } from './troupe';
import { hangWorld, loadWorld, world, type Quality } from './world';
import { PAD_LOOK, type PadLook } from '@/lib/pad-look';
import type { Card, Corner, Hall, Look, Pose, Step } from './wire';

/** How well the square ran for a visit: pictures a second, how sharp, with everything on or not. */
export type Speed = { fps: number; sharp: number; full: boolean; touch: boolean; people: number };
type Report = { speed?: (speed: Speed) => void; /** act: what you tapped or stand in front of. by: what is beside you, whichever way you look. */ near: (corner: number, away: number, act: Thing | '', by: Thing | 'board' | '', rest: Rest, /** You are on a scooter. */ rides: boolean) => void; /** Somebody tapped a board with what people have asked for. */ board?: () => void; /** Whether tapping this does anything. */ opens?: (thing: Thing) => boolean; tags: (tags: Tag[]) => void; /** Somebody tapped the microphone of a free corner. */ mic?: (corner: number) => void; failed: () => void; named: (n: number) => boolean; /** What somebody has just written in the chat. */ says: (n: number) => string; /** Somebody tapped a person, or the ground next to the one they had tapped: then it is nobody, 0. */ person?: (n: number) => void; /** Where the head of whoever was picked is on the screen, with every picture, or that they are out of sight. */ head?: (at: { x: number; y: number } | null) => void };
export type Tag = { n: number; x: number; y: number; size: number; /** What they are saying. */ line?: string };
type Words = Parameters<typeof world>[4];
const touch = () => matchMedia('(pointer: coarse)').matches;
type Files = [Awaited<ReturnType<typeof loadWorld>>, Awaited<ReturnType<typeof loadCrowd>>];
/** The files are the first part of the loading bar, handing them to the graphics card is the rest. */
const FETCHED = 0.65;
let files: Promise<Files> | null = null, tell: (share: number) => void = () => {}, share = 0;
/** Fetches the square once, ahead of time if there is a chance to. told hears how much has arrived. Phones get the smaller pictures. */
export function loadSquare(told = tell) {
  tell = told;
  if (files) tell(share);
  else {
    const small = touch() || innerWidth < 900; let got = 0, all = 0; share = 0;
    const count = <P,>(file: Promise<P>) => { all++; return file.then(value => { tell(share = ++got / all * FETCHED); return value; }); };
    files = Promise.all([loadWorld(small, count), loadCrowd(small, count)]);
    files.catch(() => { files = null; });
  }
  return files;
}

/** The square on screen, and you walking about in it. */
export async function walkIn(host: HTMLElement, { corners, words, report, load = loadSquare() }: { corners: Corner[]; words: Words; report: Report; load?: ReturnType<typeof loadSquare> }) {
  const [stuff, crowdData] = await load; files = null; // the pictures can only be handed over once
  const finger = touch(), cores = navigator.hardwareConcurrency ?? 4, fine = !finger && innerWidth > 900 && cores > 4;
  // An older phone starts where pace() would have taken it after a few slow seconds.
  const weak = !fine && (cores <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);
  // The picture is smoothed where it is drawn, so the canvas itself needs no help.
  // Nothing shines through the picture, and Windows gets it handed over directly. Going round by way of the page cost a laptop a third of its pictures.
  const canvas = document.createElement('canvas'), context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', desynchronized: /Windows/.test(navigator.userAgent) });
  // Windows builds a whole extra step into every shader with a value that is the same across a triangle, unless that value may come from its first corner.
  context?.getExtension('WEBGL_provoking_vertex')?.provokingVertexWEBGL(0x8e4d);
  const renderer = new T.WebGLRenderer({ canvas, context: context ?? undefined, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NoToneMapping; renderer.info.autoReset = false;
  // Asking after mistakes makes everything wait for the answer.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  canvas.tabIndex = -1; host.append(canvas);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, 0.1, 900);
  // A graphics card of its own has the memory for more. One that lives in the processor shares the computer's, and that is what runs out first.
  const pen = renderer.getContext(), told = pen.getExtension('WEBGL_debug_renderer_info'), card = String(pen.getParameter(told ? told.UNMASKED_RENDERER_WEBGL : pen.RENDERER)), strong = fine && /nvidia|geforce|radeon (rx|pro)|apple m\d/i.test(card), light = suits(card);
  const quality: Quality = { fine, mirror: strong ? 0.5 : fine ? 0.42 : weak ? 0.22 : 0.34, rest: !strong, samples: strong ? 4 : 2, bloom: fine ? 6 : 5 }, most = strong ? 5.5e6 : 2.3e6;
  let ratio = Math.min(devicePixelRatio, fine ? 1.75 : weak ? 1.25 : 1.6);
  let across = 1, down = 1;
  /** Seconds since you last did something, and whether the camera has gone its own way meanwhile. */
  let idle = 0, filming = false, filmed = 0, patience = IDLE;
  /** A canvas that gets another size is black until it is drawn again, so that waits for the start of the next picture. */
  let stale = false;
  const size = () => {
    stale = false; const { clientWidth: w, clientHeight: h } = host; across = w; down = h;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(ratio, Math.sqrt(most / (w * h)))); renderer.setSize(w, h, false);
    camera.aspect = w / h; if (!filming) camera.fov = w < h ? 70 : 62; camera.updateProjectionMatrix();
  };
  const watch = new ResizeObserver(() => { stale = true; }); watch.observe(host); size();

  // One thing after the other, so that the loading picture keeps moving and nothing stands still once you are in.
  let laid = 0; const bar = (part: number) => tell(share = FETCHED + (1 - FETCHED) * part), one = () => bar(++laid / (stuff.stones.length + crowdData.pictures.length) * 0.6);
  const hung = await hangWorld(renderer, stuff, strong ? 8 : 4, one), dressed = await hangCrowd(renderer, crowdData, one);
  const place = await world(scene, renderer, corners, quality, words, hung); await taken(renderer);
  const people = await crowd(scene, dressed, place.light, { seats: place.seats, voice: place.said, ...fine ? { reach: [8, 20, 44], shadows: 30 } : weak ? { reach: [3.5, 9, 22], shadows: 11 } : { reach: [5, 13, 30], shadows: 16 } });
  const singer = busker(people.shared, place.light, fine), STRUMS = 120; scene.add(singer.group); singer.group.traverse(each => each.layers.enable(MIRROR));
  /** He was here before you, and stays when you go. */
  const sing = () => { singer.row.value = people.cast(WHO, BODY, 0, singer.place, 1, SPOT.high); }; sing();
  /** When he last got a tip, how many there were, and whether he says thanks out loud. */
  const paid = { at: -9, count: 0, aloud: false };
  /** Sings, talks or plays along, by the clock, so that everybody sees and hears the same. */
  const performs = () => {
    const now = hour(), { into, turn } = gig(now), party = until(now) < 120 || since(now) < TOAST, set = into >= LONG && !party, open = sound?.mouth();
    // Without sound to go by his lips still move, a syllable at a time.
    const mouth = set && turn ? open ?? Math.max(0, Math.sin(into * 17) * Math.sin(into * 5.3 + 1)) : paid.aloud && clock - paid.at > 0.9 && clock - paid.at < 3 ? Math.max(0, Math.sin(clock * 17)) : 0;
    if (set && turn && turn.song >= 0) { const pace = SONGS[turn.song][2] / STRUMS; people.direct(WHO, 'strum', beats(turn, into) * 60 / STRUMS + 28, 0.8, pace); }
    else if (!set && place.show.into === null) { const pace = 60 / BEAT / STRUMS; people.direct(WHO, 'strum', now / 1000 % 3600 * pace, 0.8, pace); }
    else people.direct(WHO, 'banter', now / 1000 % 3600, 0.8);
    people.speak(WHO, mouth);
  };
  /** The corners out in the square. The stage inside the Town Hall comes after them. */
  const outer = corners.filter(({ z }) => !indoors(z));
  const acting = troupe(scene, people, place.light, place.high, place.twice, fine), regulars = folk(people, outer, winter), troop = dancers(people, scene, acting.cloth);
  let me = 0, stage = -1, close = -1, dead = false, paused = false;
  const spot = { x: 0, z: 9, face: Math.PI, move: 0 }, look = { yaw: 0, pitch: 0.12 }, eye = new T.Vector3(), aim = new T.Vector3(), wish = new T.Vector2(), keys = new Set<string>();
  const stop = new AbortController(), on = { signal: stop.signal };
  await breath(); const sound = evening((x, z) => winter && zone(x, z) === 'square' ? snowy(x, z, out(x, z), outer) : 0); let company = 0, counted = 0;
  place.hear((at, crackles, after, loud) => sound?.shell(at.x, at.y, at.z, crackles, after, loud));

  const leap = createJump();
  const canJump = () => me && !paused && !filming && !riding && !seat && !rest && !home && !swap && stage < 0 && flight >= 1 && !glide;
  const jump = () => { if (canJump()) { idle = 0; leap.start(); } };
  addEventListener('keydown', event => {
    if (paused || event.metaKey || event.ctrlKey || event.altKey || (event.target as HTMLElement)?.closest?.('input,textarea,[role=dialog]')) return;
    if (event.code === 'Space' && !(event.target as HTMLElement)?.closest?.('button,a,select,[contenteditable]')) {
      event.preventDefault();
      if (!event.repeat) jump();
      return;
    }
    if (event.code.startsWith('Arrow')) event.preventDefault();
    keys.add(event.code); idle = 0;
  }, on);
  addEventListener('keyup', event => keys.delete(event.code), on);
  addEventListener('blur', () => keys.clear(), on);
  // The right stick of a controller.
  const turning = new T.Vector2(); addEventListener(PAD_LOOK, event => { const { x, y } = (event as PadLook).detail; turning.set(x, y); }, on);
  let px = 0, py = 0, apart = 0;
  /** Who was tapped, who a finger is on just now, and whether that finger has stayed in its place. */
  let picked = 0, touching = 0, tap = false;
  /** The microphone that was pressed, until it turns out to be a drag, and where the mouse is. */
  let pressed = -1, slid = 0, read = false, chosen: Seat | null = null, mouse: { x: number; y: number } | null = null;
  const at = (x: number, y: number) => { if (stage >= 0 || paused) return -1; const box = canvas.getBoundingClientRect(); return pointed(x - box.left, y - box.top, across, down, camera, corners, i => !place.stages[i].hall && indoors(corners[i].z) === within()); };
  const within = () => indoors(camera.position.z);
  /** Whether a board with requests is at a point on the screen. */
  const poster = (x: number, y: number) => { if (stage >= 0 || paused || !within()) return false; const box = canvas.getBoundingClientRect(); return onBoard(camera.position, head.set((x - box.left) / across * 2 - 1, 1 - (y - box.top) / down * 2, 0.5).unproject(camera).sub(camera.position)); };
  /** What you tapped or stand in front of, until you look or walk away. A tap keeps it for longer. */
  let thing: Thing | '' = '', tapped = false, aimed: Thing | '' = '';
  /** What there are two of goes by one name. */
  const called = (one: Thing): Thing => one === 'lounge' ? 'radio' : one === 'rack' ? 'scooters' : one;
  const opens = (one: Thing) => (one !== 'fountain' || !!wishes) && !!report.opens?.(called(one));
  /** What is at a point, in front of the microphone there if there is one. */
  const under = (x: number, y: number, mic: number) => { if (stage >= 0 || paused) return ''; const box = canvas.getBoundingClientRect(), far = mic < 0 ? undefined : Math.hypot(corners[mic].x - camera.position.x, corners[mic].z - camera.position.z); return touched(x - box.left, y - box.top, across, down, camera, spot, opens, far); };
  const top = ({ now, tall }: { now: Move; tall: number }) => tall + (LOW[now] ?? 2.16);
  function* bodies() { for (const [n, one] of people.people) if (n !== me && n < CAST && !one.hidden && !hosts.has(n) && indoors(one.z) === within()) yield { n, x: one.x + one.asideX, z: one.z + one.asideZ, high: top(one) - 0.3 }; }
  /** Somebody at a point, unless what is there as well stands in front of them. */
  const someone = (x: number, y: number, mic: number, thing: Thing | '') => {
    if (stage >= 0 || paused || !me) return 0;
    const box = canvas.getBoundingClientRect(), found = hailed(x - box.left, y - box.top, across, down, camera, bodies()); if (!found) return 0;
    const other = thing ? THINGS[thing] : corners[mic];
    return other && Math.hypot(other.x - camera.position.x, other.z - camera.position.z) < found.far ? 0 : found.n;
  };
  const pick = (n: number) => { if (n === picked) return; picked = n; report.person?.(n); };
  const hold = (next: Thing | '') => { thing = next; tapped = !!next; idle = 0; };
  const attend = () => {
    if (stage >= 0) { hold(''); return; }
    // The camera is somewhere else for a moment, which is not you looking away.
    if (filming || flight < 1 || glide > 0) return;
    if (thing && !(tapped ? inSight(thing, spot, camera) : faces(thing, spot, camera, true))) { thing = ''; tapped = false; }
    if (!thing) { const next = inFront(spot, camera); if (next && opens(next)) thing = next; }
  };
  const touches = new Map<number, { x: number; y: number }>(), spread = () => { const [a, b] = touches.values(); return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  /** How far the camera hangs back, as a share of the usual. The wheel and two fingers change it. */
  let zoom = 1, zoomed = 1;
  const draw = (by: number) => { idle = 0; zoomed = T.MathUtils.clamp(zoomed * by, 0.55, 2.4); };
  canvas.addEventListener('wheel', event => { event.preventDefault(); if (!paused) draw(Math.exp(T.MathUtils.clamp(event.deltaY * (event.deltaMode ? 30 : 1), -120, 120) * (event.ctrlKey ? 0.008 : 0.0015))); }, { ...on, passive: false });
  canvas.addEventListener('pointerdown', event => { idle = 0; canvas.setPointerCapture(event.pointerId); px = event.clientX; py = event.clientY; touches.set(event.pointerId, { x: px, y: py }); apart = spread(); pressed = touches.size > 1 || event.button ? -1 : at(px, py); aimed = touches.size > 1 || event.button ? '' : under(px, py, pressed); if (aimed) pressed = -1; tap = touches.size < 2 && !event.button; touching = tap ? someone(px, py, pressed, aimed) : 0; if (touching) { pressed = -1; aimed = ''; } read = touches.size < 2 && !event.button && pressed < 0 && !aimed && !touching && poster(px, py); chosen = touches.size < 2 && !event.button && pressed < 0 && !aimed && !touching && !read ? chair(px, py) : null; slid = 0; }, on);
  for (const end of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(end, event => { if (end === 'pointerup' && pressed >= 0 && !place.stages[pressed].hall) report.mic?.(pressed); if (end === 'pointerup' && tap && (touching || picked)) pick(touching); tap = false; touching = 0; if (end === 'pointerup' && aimed) hold(aimed); if (end === 'pointerup' && read) report.board?.(); if (end === 'pointerup' && chosen && !people.on(chosen, me)) { if (!seat) came = stands(spot.x, spot.z) ? [spot.x, spot.z] : home ?? came; home = null; rest = 0; seat = chosen; kept = there = up = false; swing = null; } chosen = null; pressed = -1; aimed = ''; read = false; touches.delete(event.pointerId); apart = 0; for (const { x, y } of touches.values()) { px = x; py = y; } }, on);
  canvas.addEventListener('pointerleave', () => { mouse = null; }, on);
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') mouse = { x: event.clientX, y: event.clientY };
    const touch = touches.get(event.pointerId);
    if (!touch) return;
    slid += Math.hypot(event.clientX - touch.x, event.clientY - touch.y); if (slid > (event.pointerType === 'mouse' ? 6 : 14)) { pressed = -1; aimed = ''; read = false; chosen = null; tap = false; touching = 0; }
    idle = 0; touch.x = event.clientX; touch.y = event.clientY;
    if (touches.size > 1) { const now = spread(); if (apart > 0 && now > 0) draw(apart / now); apart = now; return; }
    swing = null; glanced = 0; look.yaw -= (event.clientX - px) * 0.005; look.pitch = T.MathUtils.clamp(look.pitch + (event.clientY - py) * 0.0035, -0.5, 0.9);
    px = event.clientX; py = event.clientY;
  }, on);
  canvas.addEventListener('webglcontextlost', () => report.failed(), on);

  const held = (...codes: string[]) => codes.some(code => keys.has(code)) ? 1 : 0;
  const going = new T.Vector2(), legs = stamina(); let quick = WALK;
  /** The bench you are on. `there` once you have reached it, `kept` until you let go of what brought you, and `up` on the way back to the stones. */
  let seat: Seat | null = null, there = false, kept = false, up = false, leaning = 0, hurry = false, swing: number | null = null;
  /** Where you came from when you sat down inside, and the way back there. */
  let came: [number, number] | null = null, home: [number, number] | null = null;
  /** Inside, where the rows are long, you also sit down when you stop in front of a seat. `ambled` until that has been looked at, `left_` is the one you got up from, until you are well away from it. */
  let ambled = false, still = 0, brushing = 0, left_: Seat | null = null;
  const handy = (room: number, way?: { x: number; z: number }) => within() ? beckons(place.seats, spot.x, spot.z, room, one => indoors(one.z) && Math.abs(footing(one.x, one.z) - lift) < 0.8 && !people.on(one, me), way) : null;
  const take = (one: Seat, held_: boolean) => { seat = one; came = [spot.x, spot.z]; kept = held_; there = ambled = false; leaning = brushing = still = 0; spot.move = 0; };
  const rise = () => { if (seat && indoors(spot.z)) { left_ = seat; home = there || !stands(spot.x, spot.z) ? came : null; came = null; } else up = !!seat; seat = null; there = false; swing = null; leaning = 0; };
  /** One step, with the edge of the stones letting you in gently when you come from a bench. */
  const tread = (dt: number) => {
    const x = spot.x + going.x * dt, z = spot.z + going.y * dt;
    // Everywhere but in the square itself whatever stands in the way is walked along.
    if (place.deep && (zone(spot.x, spot.z) !== 'square' && !up || [spot.z, z].some(at => at < -43) && Math.abs(spot.x) < 9.9 && Math.abs(x) < 9.9)) { const [toX, toZ] = slide(spot.x, spot.z, x, z), off = Math.hypot(toX - x, toZ - z); spot.x = toX; spot.z = toZ; return off; }
    const [toX, toZ] = settle(x, z, corners), off = Math.hypot(toX - x, toZ - z), part = 1.2 * dt / off;
    up &&= part < 1; [spot.x, spot.z] = up ? [x + (toX - x) * part, z + (toZ - z) * part] : [toX, toZ];
    return off;
  };
  /** The free seat at a point on the screen, inside the Town Hall, where there are so many that you can choose one. */
  const chair = (x: number, y: number) => {
    if (stage >= 0 || paused || swap || !within()) return null;
    const box = canvas.getBoundingClientRect(); let best: Seat | null = null, least = Infinity;
    for (const one of place.seats) {
      if (!indoors(one.z) || Math.hypot(one.x - spot.x, one.z - spot.z) > 16) continue;
      const far = head.set(one.x, footing(one.x, one.z) + 0.5, one.z).distanceTo(camera.position); head.project(camera); if (head.z > 1 || far < 1) continue;
      const off = Math.hypot((head.x + 1) / 2 * across + box.left - x, (1 - head.y) / 2 * down + box.top - y), size = Math.max(finger ? 20 : 12, down * 0.32 / far);
      if (off < size && off < least && !people.on(one, me)) { best = one; least = off; }
    }
    return best;
  };
  /** Walk up against a bench and you sit down on it. */
  const bench = (dx: number, dz: number) => {
    let best: Seat | null = null, close = within() ? 5.6 : 3.7;
    for (const one of place.seats) {
      const x = one.x - spot.x, z = one.z - spot.z, away = Math.hypot(x, z);
      if (away < close && (!within() || Math.abs(footing(one.x, one.z) - lift) < 0.8 && facingUs(one, spot.x, spot.z)) && (x * dx + z * dz) / away > 0.85 && !people.on(one, me)) { best = one; close = away; }
    }
    return best;
  };
  const sit = (dt: number, push: number) => {
    if (!seat) return;
    if (push < 0.12) kept = false;
    const x = seat.x - spot.x, z = seat.z - spot.z, away = Math.hypot(x, z), other = people.on(seat, me);
    // Two at once: whoever came to the square first keeps it.
    if (push >= 0.12 && !kept || other && other < me) { rise(); return; }
    going.set(0, 0);
    if (away > 0.02) { const go = Math.min(1, (away > 2.5 || hurry ? 3.2 : 1.9) * dt / away); hurry = away > 0.6 && (hurry || away > 2.5); spot.x += x * go; spot.z += z * go; if (away > 0.2) spot.face = Math.atan2(x, z); }
    if (away < 0.2) {
      spot.face = seat.face;
      if (!there) { there = true; swing = calm ? null : 0; }
    }
    if (swing !== null) {
      // Round to where they look, unless you would rather look yourself.
      const turn = seat.face + Math.PI - look.yaw, rest = Math.atan2(Math.sin(turn), Math.cos(turn)); swing = Math.min(1, swing + dt * 0.7);
      look.yaw += rest * (1 - Math.exp(-2.6 * swing * dt)); if (Math.abs(rest) < 0.02) swing = null;
    }
  };
  /** Sitting (1) or lying (2) on the ground, and on which spot. Any step gets you up. */
  let rest: Rest = 0, floor = [0, 0], lift = 0;
  /** On a scooter. `glanced` is how long ago you last looked somewhere yourself: until then the camera stays where you put it. */
  const scooter = wheels(); let riding = false, glanced = 9;
  const ride = (on: boolean) => {
    if (on === riding || on && (!me || stage >= 0 || swap || zone(spot.x, spot.z) !== 'square')) return;
    riding = on; scooter.stop(); legs.rest(); going.set(0, 0); spot.move = 0; idle = 0; hold('');
    if (!on) return;
    rise(); home = null; rest = 0; glanced = 9;
    const way = leave(spot.x, spot.z); if (way !== null) { spot.face = way; look.yaw = way + Math.PI; look.pitch = 0.12; spot.move = RIDING; fly(); }
  };
  const roll = (ahead: number, side: number, dt: number) => {
    spot.face = scooter.step(ahead, side, look.yaw, spot.face, dt); going.set(Math.sin(spot.face), Math.cos(spot.face)).multiplyScalar(scooter.speed);
    const { x, z } = spot, { speed } = scooter; if (speed) { tread(dt); if (dt > 0) scooter.held(((spot.x - x) * Math.sin(spot.face) + (spot.z - z) * Math.cos(spot.face)) / dt); }
    glanced += dt; if (touches.size || turning.lengthSq()) glanced = 0;
    // The camera swings round behind you, unless you are looking about.
    if (!calm && glanced > 1.2 && speed > 0.4) look.yaw += around(spot.face + Math.PI - look.yaw) * (1 - Math.exp(-2.1 * Math.min(1, speed / 2.5) * dt));
    spot.move = RIDING; leaning = brushing = 0; ambled = false; quick = WALK;
  };
  const lower = (how: Rest) => {
    if (riding) { ride(false); return; }
    if (seat || stage >= 0 || !me) return;
    // With a seat in front of them nobody sits down on the floor.
    const one = how === 1 && !rest ? handy(1.6) : null; if (one) { take(one, false); idle = 0; return; }
    if (how && !rest) {
      const near = [0, 0.5, -0.5].flatMap(x => [0, 0.5, -0.5].map(z => restful(spot.x + x, spot.z + z))).filter(([x, z]) => { if (place.deep && zone(spot.x, spot.z) !== 'square') return stands(x, z); const [sx, sz] = settle(x, z, corners); return Math.hypot(sx - x, sz - z) < 0.01; });
      if (!near.length) return; floor = near.sort((a, b) => Math.hypot(a[0] - spot.x, a[1] - spot.z) - Math.hypot(b[0] - spot.x, b[1] - spot.z))[0];
    }
    rest = how; idle = 0;
  };
  const step = (dt: number) => {
    if (!paused && turning.lengthSq()) { idle = 0; swing = null; look.yaw -= turning.x * dt * 2.4; look.pitch = T.MathUtils.clamp(look.pitch + turning.y * dt * 1.4, -0.5, 0.9); }
    let ahead = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') - wish.y, side = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + wish.x;
    const push = Math.min(1, Math.hypot(ahead, side));
    if (rest && (stage >= 0 || !paused && push >= 0.12)) rest = 0;
    if (rest) {
      const x = floor[0] - spot.x, z = floor[1] - spot.z, away = Math.hypot(x, z), go = 1.2 * dt / (away || 1); going.set(0, 0); legs.rest();
      if (go < 1 && away > 0) { spot.x += x * go; spot.z += z * go; spot.move = 0; } else { [spot.x, spot.z] = floor; spot.move = rest; }
      return;
    }
    if (stage >= 0 || swap && !swap.over) { spot.move = 0; going.set(0, 0); legs.rest(); return; }
    if (home) {
      const x = home[0] - spot.x, z = home[1] - spot.z, away = Math.hypot(x, z), go = 2.2 * dt / (away || 1); going.set(0, 0); legs.rest();
      if (go < 1) { spot.x += x * go; spot.z += z * go; spot.face = Math.atan2(x, z); spot.move = 1; } else { [spot.x, spot.z] = home; home = null; spot.move = 0; }
      return;
    }
    // Nobody rides up the steps.
    if (riding && zone(spot.x, spot.z) !== 'square') ride(false);
    if (riding) { roll(paused ? 0 : ahead, paused ? 0 : side, dt); return; }
    sit(dt, paused ? 0 : push);
    if (seat) { spot.move = 0; legs.rest(); return; }
    // Everybody walks. Whoever keeps going for a while breaks into a run.
    const run = legs.step(paused ? 0 : push, dt);
    if (paused || push < 0.12) {
      // Nobody stops dead.
      spot.move = 0; leaning = 0; quick = WALK; going.multiplyScalar(Math.exp(-13 * dt));
      if (going.lengthSq() < 0.01) going.set(0, 0); else tread(dt);
      if (ambled && !paused && (still += dt) > 0.3) { ambled = false; still = 0; const one = left_ ? null : handy(0.95); if (one) take(one, false); }
      return;
    }
    const long = Math.hypot(ahead, side); ahead /= long; side /= long;
    const want = (run ? RUN : WALK) * Math.max(0.5, push); quick += (want - quick) * (1 - Math.exp(-(want > quick ? 2.4 : 7) * dt));
    // Ahead is away from the camera, which looks along -z when yaw is nought.
    const dx = -Math.sin(look.yaw) * ahead + Math.cos(look.yaw) * side, dz = -Math.cos(look.yaw) * ahead - Math.sin(look.yaw) * side;
    const catching = 1 - Math.exp(-9 * dt); going.x += (dx * quick - going.x) * catching; going.y += (dz * quick - going.y) * catching;
    const off = tread(dt); leaning = off > quick * dt * 0.6 && !up ? leaning + dt : 0; brushing = off > quick * dt * 0.1 ? brushing + dt : 0; ambled = true; still = 0;
    if (left_ && Math.hypot(left_.x - spot.x, left_.z - spot.z) > 1.6) left_ = null;
    spot.face = Math.atan2(dx, dz); spot.move = run ? 2 : 1;
    const next = brushing > 0.12 && handy(1.5, { x: dx, z: dz }) || leaning > 0.2 && bench(dx, dz); if (next) take(next, true);
  };
  let low = 0, glide = 0, showing = 0, wanted = 0, turned = 0, flight = 1, length = 1, live: number[] = [];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, left = new T.Vector3(), way = new T.Quaternion(), next = new T.Quaternion(), facing = new T.Matrix4();
  /** The camera crosses the square in one arc instead of jumping to where you are next. */
  const fly = () => { left.copy(camera.position); way.copy(camera.quaternion); flight = calm ? 1 : 0; glide = 0; length = 0; };
  /** Keeps the camera out of the trees, which stand in a ring round the stones. */
  const clear = (at: T.Vector3, room: number) => {
    const over = out(at.x, at.z) / room;
    if (over > 1) { at.x /= over; at.z = ground.z + (at.z - ground.z) / over; }
  };
  const benched = place.seats.filter(({ z }) => !indoors(z)), crew = director(() => ({ me, people: people.people, corners: outer, live: live.filter(i => i < outer.length), seats: benched, lamps: place.light.lamps, showing: place.show.on, portrait: camera.aspect < 1, toast: midnight(hour()) }), clear, calm);
  /** How much of the way back from you the camera has room for. */
  let space = 1;
  /** Keeps the camera out of the trees, off the steps and within the walls, wherever you are. */
  const keep_ = (dt: number) => {
    const where = place.deep ? zone(spot.x, spot.z) : 'square';
    if (where === 'square') { clear(eye, 1.12); return; }
    if (where === 'rooms') {
      const room_ = Math.max(0.16, room(spot.x, spot.z, eye.x, eye.z)); space = dt ? space + (room_ - space) * (1 - Math.exp(-(room_ < space ? 16 : 3) * dt)) : room_; space = Math.min(space, room_ + 0.12);
      eye.x = spot.x + (eye.x - spot.x) * space; eye.z = spot.z + (eye.z - spot.z) * space; [eye.x, eye.z] = keepIn(spot.x, spot.z, eye.x, eye.z); eye.y = lift + 1.75 + (eye.y - lift - 1.75) * space;
      eye.y = Math.min(ceiling(eye.x, eye.z), Math.max(eye.y, level(...inRooms(eye.x, eye.z), true) + 1)); return;
    }
    if (where === 'steps') { eye.x = T.MathUtils.clamp(eye.x, -10.6, 10.6); eye.z = Math.max(eye.z, -56.1); } else eye.x = Math.sign(spot.x) * Math.max(15.7, Math.abs(eye.x));
    eye.y = Math.max(eye.y, footing(eye.x, eye.z) + 0.6);
  };
  /** Where the camera was to be, and to look, in the picture before. */
  const eyed = new T.Vector3(), looked = new T.Vector3();
  /** How much of its top speed the scooter does, gently. */
  let hasty = 0;
  const film = (dt: number) => {
    hasty += ((riding ? Math.max(0, scooter.speed) / TOP : 0) - hasty) * (1 - Math.exp(-3 * dt));
    eyed.copy(eye); looked.copy(aim);
    // Whoever stands and watches gets to see it filmed. Anything they do brings their own view back.
    idle = stage >= 0 || paused || swap || zone(spot.x, spot.z) !== 'square' || spot.move && !rest || glide > 0 || wish.lengthSq() ? 0 : idle + dt; const rolling = idle > patience, usual = (camera.aspect < 1 ? 70 : 62) + (calm ? 0 : 7 * hasty);
    const shot = rolling ? crew.step(dt) : null;
    if (rolling) filmed += dt;
    if (rolling !== filming) { filming = rolling; fly(); if (rolling) filmed = 0; else { crew.stop(); length = 0.8; if (filmed < 6) patience *= 4; } } else if (shot?.cut) { camera.position.copy(crew.eye); gaze.copy(crew.aim); camera.fov = shot.fov; camera.updateProjectionMatrix(); }
    const fov = shot?.fov ?? usual; if (Math.abs(camera.fov - fov) > 0.01) { camera.fov += (fov - camera.fov) * (1 - Math.exp(-(rolling ? 2.5 : 7) * dt)); camera.updateProjectionMatrix(); }
    lift += ((place.deep ? footing(spot.x, spot.z) : 0) - lift) * (1 - Math.exp(-9 * dt));
    const portrait = camera.aspect < 1; zoom += (zoomed - zoom) * (1 - Math.exp(-9 * dt));
    if (stage >= 0) {
      // A host sees what their giant sees, a square full of faces, and can turn right round to see the giant from the front.
      const { x, z, s } = corners[stage]; wanted += (showing * Math.PI - wanted) * (1 - Math.exp(-4.5 * dt)); turned += (wanted - turned) * (1 - Math.exp(-4.5 * dt));
      const out = heading(corners[stage]), turn = out + look.yaw + turned, front = T.MathUtils.smoothstep(0.5 - 0.5 * Math.cos(look.yaw + turned), 0.12, 1), sin = Math.sin(turn), cos = Math.cos(turn);
      const back = (portrait ? 13 : 10) * s * zoom, ahead = (1.1 + 12 * front * (1 - front)) * s, high = (portrait ? 3.9 : 3.1) * s * (0.5 + 0.5 * zoom);
      eye.set(x + T.MathUtils.lerp(Math.sin(out) * ahead, -sin * back, front), T.MathUtils.lerp(high, 2.7 * s, front) + look.pitch * 3 * s * front, z + T.MathUtils.lerp(Math.cos(out) * ahead, -cos * back, front));
      aim.set(x + T.MathUtils.lerp(Math.sin(out) * ahead + sin * 12, 0, front), T.MathUtils.lerp(portrait ? 1.1 : 1.7, 3.9 * s, front) - look.pitch * T.MathUtils.lerp(9, 2, front), z + T.MathUtils.lerp(Math.cos(out) * ahead + cos * 12, 0, front));
    } else {
      // Down a little with whoever sits down.
      low += ((there ? 1 : 0) - low) * (1 - Math.exp(-2 * dt));
      const back = (portrait ? 4.6 : 5.2) * zoom * (1 + 0.2 * hasty), flat = Math.cos(look.pitch), over = portrait ? 0 : 0.7;
      eye.set(spot.x + Math.sin(look.yaw) * back * flat + Math.cos(look.yaw) * over, lift + Math.max(0.5, 1.45 + 0.7 * zoom - 0.2 * low + Math.sin(look.pitch) * back), spot.z + Math.cos(look.yaw) * back * flat - Math.sin(look.yaw) * over); keep_(dt);
      aim.set(spot.x - Math.sin(look.yaw) * 6 + Math.cos(look.yaw) * over, lift + (portrait ? 2.75 : 2.5) - 0.9 * low - Math.sin(look.pitch) * 5, spot.z - Math.cos(look.yaw) * 6 - Math.sin(look.yaw) * over);
    }
    if (rolling) { eye.copy(crew.eye); aim.copy(crew.aim); }
    if (swap && !swap.over) return;
    if (flight < 1) {
      if (!length) length = 1 + Math.min(1.1, left.distanceTo(eye) * 0.028);
      flight = Math.min(1, flight + dt / length); const part = flight * flight * flight * (flight * (flight * 6 - 15) + 10);
      camera.position.lerpVectors(left, eye, part); camera.position.y += Math.sin(part * Math.PI) * Math.min(7, left.distanceTo(eye) * 0.22);
      // It turns as it goes and looks down a little from the top, over the crowd.
      camera.quaternion.slerpQuaternions(way, next.setFromRotationMatrix(facing.lookAt(eye, aim, camera.up)), part); camera.rotateX(-0.3 * Math.sin(part * Math.PI));
      gaze.copy(aim); return;
    }
    if (glide > 0) {
      // The first look is from above the lamps. It comes down behind you, and hurries if you are already off.
      glide = Math.max(0, glide - dt * (spot.move || stage >= 0 ? 0.9 : 0.24)); const high = glide * glide * (3 - 2 * glide), out = high ** 1.6;
      camera.position.set(eye.x + Math.sin(look.yaw) * 7 * out, eye.y + 11 * high, eye.z + Math.cos(look.yaw) * 7 * out); clear(camera.position, 1.14 - 0.16 * high);
      gaze.set(T.MathUtils.lerp(aim.x, 0, high), aim.y + 4.5 * high, T.MathUtils.lerp(aim.z, -44, high)); camera.lookAt(gaze); return;
    }
    chase(camera.position, eyed, eye, 10, dt); chase(gaze, looked, aim, 12, dt); camera.lookAt(gaze);
  };
  /** The rooms inside the Town Hall. They are fetched when somebody comes near the doors. */
  let inside: Rooms | null = null, opening: Promise<boolean> | null = null, missed = false, asked: Board | null = null, bright = true;
  const unlock = () => opening ??= (async () => {
    const made = await rooms(renderer, await loadRooms(), place.surfaces, place.light, outer.length, fine); if (dead) { made.dispose(); return false; }
    const eyes = camera.clone(); eyes.layers.set(WITHIN); await renderer.compileAsync(made.group, eyes, scene); if (dead) return false;
    scene.add(made.group); inside = made; made.shine(bright); if (asked) made.board(asked); return true;
  })().catch(() => { missed = true; setTimeout(() => { opening = null; }, 4000); return false; });
  /** On the way between the square and the rooms: it gets bright, the places change, and the light goes again. Nobody is in between, so only one of them is ever drawn. */
  let swap: { then: (() => void)[]; in: boolean; over: boolean; part: number } | null = null;
  const cross = (to: boolean, then: () => void) => {
    if (to) { missed = false; void unlock(); }
    if (swap && !swap.over) { swap.then.push(then); swap.in = to; } else swap = { then: [then], in: to, over: false, part: swap?.part ?? 0 };
  };
  /** Right behind you at once, without a way there. */
  const land = () => { flight = 1; glide = 0; space = 1; lift = footing(spot.x, spot.z); film(0); camera.position.copy(eye); gaze.copy(aim); camera.lookAt(gaze); camera.layers.set(within() ? WITHIN : 0); };
  const pass = (dt: number) => {
    if (place.deep && !inside && !opening && spot.z < -25) void unlock();
    const way = place.deep && !swap && stage < 0 && me ? doorway(spot.x, spot.z) : null;
    if (way) cross(indoors(way.to[1]), () => through(way));
    if (!swap) return;
    if (!swap.over) {
      swap.part = Math.min(1, swap.part + dt / 0.24);
      if (swap.part === 1 && (!swap.in || inside)) { const { then } = swap; swap.over = true; then.forEach(each => each()); land(); }
      // The rooms did not come, so the doors stay shut.
      else if (swap.part === 1 && missed) { swap.over = true; if (zone(spot.x, spot.z) === 'steps') spot.z = -55; else if (zone(spot.x, spot.z) === 'terrace') spot.x = Math.sign(spot.x) * 17; }
    } else if ((swap.part -= dt / 0.45) <= 0) swap = null;
    const part = Math.max(0, swap?.part ?? 0); place.warm.value = part * part * (3 - 2 * part);
  };
  const through = ({ to, turn }: Door) => {
    [spot.x, spot.z] = to; look.yaw += turn; spot.face += turn; rest = 0; seat = home = came = null; there = up = false; swing = null;
    const c = Math.cos(turn), s = Math.sin(turn); going.set(going.x * c + going.y * s, going.y * c - going.x * s);
  };
  const gaze = new T.Vector3(0, 2.5, 0), head = new T.Vector3();
  /** Which corner a host stands at. Their giant does the talking for them. */
  let hosts = new Map<number, number>();
  /** Whose names were up in the last picture. They keep their place for a while, or two people equally near would take turns with every step. */
  let named = new Set<number>();
  /** Names float over the people closest to you, except guests, who have none worth reading. What somebody says is up over anyone, you as well, as far off as the chat carries. */
  const names = () => {
    const tags: (Tag & { away: number })[] = [];
    for (const [n, { x: x_, z: z_, asideX, asideZ, hidden, now, part, tall }] of people.people) {
      if (indoors(z_) !== within()) continue;
      const written = report.says(n), giant = written ? corners[hosts.get(n) ?? -1] : undefined;
      const x = giant?.x ?? x_ + asideX, z = giant?.z ?? z_ + asideZ;
      const away = Math.hypot(x - camera.position.x, z - camera.position.z);
      if (written ? hidden && !giant || away > 45 : hidden || away > (named.has(n) ? 17.5 : 16) || away < 1.6 || n === me || n >= FIRST && n < CAST) continue;
      const line = written ? written : regulars.is(n) ? regulars.says(n) : n >= CAST ? acting.says(n) : n === WHO && clock - paid.at > 0.9 && clock - paid.at < 4 ? 'Thank you!' : undefined; if (line === '' || !line && !report.named(n)) continue;
      head.set(x, giant ? 6.7 * giant.s : part ? 2.2 + part.high : top({ now, tall }), z).project(camera);
      const edge = line ? 1.25 : 1; if (head.z < 1 && Math.abs(head.x) < edge && Math.abs(head.y) < edge) tags.push({ n, x: (head.x + 1) / 2 * across, y: (1 - head.y) / 2 * down, size: T.MathUtils.clamp(8 / away, line ? 0.92 : 0.62, 1), line, away });
    }
    // Whoever speaks comes first, then the nearest name wins where two would sit on top of each other.
    const shown: Tag[] = [];
    const rank = ({ n, away }: Tag & { away: number }) => away - (named.has(n) ? 3 : 0);
    for (const tag of tags.sort((a, b) => +!!b.line - +!!a.line || rank(a) - rank(b))) {
      if (shown.length < (finger ? 8 : 14) && (tag.line || shown.every(({ x, y, size }) => Math.abs(x - tag.x) > (named.has(tag.n) ? 62 : 80) * size || Math.abs(y - tag.y) > (named.has(tag.n) ? 14 : 20)))) shown.push(tag);
    }
    named = new Set(shown.map(({ n }) => n)); report.tags(shown); headOf();
  };

  /** Keeps the page told where the person you tapped is, until they have gone. */
  const headOf = () => {
    if (!picked) return;
    const one = people.people.get(picked); if (!one) { pick(0); return; }
    const x = one.x + one.asideX, z = one.z + one.asideZ, seen = !one.hidden && indoors(one.z) === within() && Math.hypot(x - camera.position.x, z - camera.position.z) < HAIL * 1.6;
    head.set(x, top(one), z).project(camera);
    report.head?.(seen && head.z < 1 ? { x: (head.x + 1) / 2 * across, y: (1 - head.y) / 2 * down } : null);
  };

  const react = (n: number, emote: number) => {
    const someone = people.people.get(n); people.emote(n, emote);
    if (someone && !someone.hidden) acting.copy(someone.x, someone.z, acts[emote - 1] ?? 'wave');
    if (someone && !someone.hidden && indoors(someone.z) === within() && Math.hypot(someone.x - camera.position.x, someone.z - camera.position.z) < 45) place.burst(someone.x, someone.z, emote, someone.tall);
  };

  // Visitors come and go behind your back, and the rest of the time they are where the clock says.
  const guests: ReturnType<typeof stroller>[] = [], spotted = new T.Vector3(); let strollers = 0, strolled = -1, dated = 0;
  const guest = (k: number) => guests[k] ??= stroller(k, outer);
  const unseen = (x: number, z: number) => { spotted.set(x, 1, z).project(camera); return spotted.z > 1 || Math.abs(spotted.x) > 1.1 || Math.abs(spotted.y) > 1.3; };
  const stroll = (all = false) => {
    if (!me) return;
    // The time of day, but as even as the pictures: the clock of a phone is read a little early or late every time.
    const late = Date.now() / 1000 - clock - dated; dated += Math.abs(late) > 0.3 ? late : late * 0.01; const seconds = clock + dated;
    if (!all && clock < strolled + 0.2) { for (let k = 0; k < strollers; k++) { const here = people.people.get(FIRST + k); if (here && !here.still) people.move(FIRST + k, guest(k).at(seconds), true); } return; }
    strolled = clock;
    for (let k = 0; k < Math.max(strollers, guests.length); k++) {
      const n = FIRST + k, here = people.people.get(n), pose = guest(k).at(seconds);
      if (k < strollers) { if (here) { if (pose[3] || here.move) people.move(n, pose, true); } else if (all || unseen(pose[0], pose[1])) people.add(n, guest(k).look, pose); }
      else if (here && (all || unseen(here.x, here.z))) people.remove(n);
    }
  };

  /** A place to stand in front of a stage, this far from its middle. */
  const before_ = (x: number, z: number, turn: number, away: number, inner: boolean): [number, number] => {
    if (!inner) return settle(x + Math.sin(turn) * away, z + Math.cos(turn) * away, corners);
    for (let off = Math.max(6, away); off < 12; off += 0.2) { const to: [number, number] = [x + Math.sin(turn) * off, z + Math.cos(turn) * off]; if (stands(...to)) return to; }
    return [x + 7, z];
  };
  /** The scooter that is heard best: how fast it goes, and how loud that is from where you are. */
  const hums = () => {
    let best = { speed: 0, loud: 0 };
    for (const [n, one] of people.people) { if (!one.ride || one.hidden) continue; const speed = n === me ? Math.abs(scooter.speed) : one.speed, away = n === me ? 0 : Math.hypot(one.x - spot.x, one.z - spot.z), loud = away > 14 ? 0 : Math.min(1, speed / 2) / (1 + (away / 2.5) ** 2); if (loud > best.loud) best = { speed, loud }; }
    return best;
  };
  let before = 0, clock = 0;
  const frame = (dt: number) => {
    clock += dt; step(dt); pass(dt); film(dt);
    const roomAbove = within() ? ceiling(spot.x, spot.z) - footing(spot.x, spot.z) - 2.2 : Infinity;
    const jumpHeight = leap.step(dt, canJump() ? Math.max(0, roomAbove) : 0);
    if (me) people.move(me, [spot.x, spot.z, spot.face, spot.move], true, seat);
    performs(); stroll(); acting.step(hour(), sound?.act, me && stage < 0 && glide === 0 ? { n: me, x: spot.x, z: spot.z } : null, camera.position); troop.step(hour(), sound?.act); regulars.step(dt, hour(), me && stage < 0 && glide === 0 ? { x: spot.x, z: spot.z, still: !spot.move || !!rest } : null, sound?.act); people.step(clock, dt, camera, me, jumpHeight); place.birds.step(clock, dt, people.people); place.prints?.step(people.landed, camera.position);
    const free = mouse && !filming && (!touches.size || pressed >= 0 || aimed || touching) ? mouse : null, mic = free ? at(free.x, free.y) : -1, cover_ = free ? under(free.x, free.y, mic) : '', person = free ? someone(free.x, free.y, cover_ ? -1 : mic, cover_) : 0, cover = person ? '' : cover_, over = cover || person ? -1 : mic; canvas.style.cursor = person || cover || over >= 0 || free && (poster(free.x, free.y) || chair(free.x, free.y)) ? 'pointer' : '';
    place.tick(clock, dt, camera, canvas.height, over); wishes?.step(dt, camera, filming || stage >= 0 ? null : spot);
    renderer.info.reset(); place.draw(camera, clock); names();
    if (sound) {
      if (clock > counted) { counted = clock + 0.5; company = 0; for (const [n, { x, z }] of people.people) if (n !== me && (x - spot.x) ** 2 + (z - spot.z) ** 2 < 100) company++; }
      const { elements } = camera.matrixWorld; sound.step({ eye: camera.position, right: [elements[0], elements[2]], crowd: company, landed: people.landed, me, at: spot }, hour()); sound.hum(hums()); sound.show(place.show.into, since(hour()) < TOAST ? -1 : place.show.which, hour()); place.thump(sound.thump());
    }
    const { index, away } = nearest(spot.x, spot.z, corners, ({ z }) => indoors(z) === indoors(spot.z));
    attend(); const by = beside(spot), named_ = (one: Thing | '') => one && called(one); report.near(index, away, named_(thing), by && opens(by) ? named_(by) : building(spot.x, spot.z) ? 'board' : '', rest, riding);
    if (index !== close) close = index;
  };
  const keep = pace(looks(Math.min(ratio, Math.sqrt(most / (across * down || 1))), finger), light, (sharp, now) => { if (sharp !== ratio) { ratio = sharp; stale = true; } full = !now; place.shine(now < 1, now < 2); bright = now < 1; inside?.shine(bright); }, remember, finger);
  place.shine(light < 1, light < 2); bright = light < 1;
  let stuck = 0, full = !light, shown = 0, seen = 0;
  const loop = (now: number) => {
    const ms = Math.min(100, now - (before || now)); before = now;
    if (document.hidden) return;
    if (stale) size();
    frame(ms / 1000);
    // One long wait is a hiccup. Several in a row is a device that cannot keep up.
    // The first moments are spent handing over pictures and say nothing about the rest.
    stuck = ms < 100 ? 0 : stuck + 1; if (clock > 2 && (!stuck || stuck > 3)) keep(ms);
    // Told once, after twenty seconds of walking about.
    if (clock > 6 && seen < 20) { shown++; seen += ms / 1000; if (seen >= 20) report.speed?.({ fps: Math.round(shown / seen), sharp: Math.round(ratio * 100) / 100, full, touch: finger, people: people.people.size }); }
  };
  // The fountain comes on its own, once the square is there: nobody waits for it, and without it the square is still whole.
  let wishes: Fountain | null = null;
  const raise = async () => {
    const made = await fountain(renderer, await loadFountain(fine), { time: place.time, high: place.high, light: place.light, stone: place.corner, fine });
    if (dead) return;
    await renderer.compileAsync(made.group, camera, scene); if (dead) return;
    scene.add(made.group); wishes = made;
  };
  await taken(renderer); await place.ready(camera, part => bar(0.6 + 0.4 * part));
  frame(0); await taken(renderer);
  renderer.setAnimationLoop(loop);
  const raised = raise().catch(() => undefined);

  return {
    /** Puts you where you came in. */
    arrive(n: number, look_: Look, others: Card[]) {
      // After a break in the line whoever is still here stays as they are, in place of everybody going and coming back.
      const here = new Set(others.map(([id]) => id)); if (me !== n) { people.remove(me); people.remove(n); }
      for (const id of [...people.people.keys()]) if (id !== n && id < CAST && !here.has(id) && (id < FIRST || !strollers)) people.remove(id);
      sing(); me = n; people.add(n, look_, [spot.x, spot.z, spot.face, spot.move]);
      for (const [id, , wears, pose] of others) { if (people.people.has(id)) people.move(id, pose); people.add(id, wears, pose); }
      stroll(true); people.notice(n, 7, 6);
    },
    start(x: number, z: number) {
      arrived();
      Object.assign(spot, { x, z, face: Math.PI });
      look.yaw = Math.atan2(x - corners[0].x, z - corners[0].z) * 0.8; spot.face = look.yaw + Math.PI;
      glide = calm ? 0 : 1; flight = 1; film(0); if (!glide) { camera.position.copy(eye); gaze.copy(aim); }
    },
    where: (): Pose => seat ? [...seat.spot, seat.face, 0] : [spot.x, spot.z, spot.face, spot.move],
    joined: (cards: Card[]) => { for (const [n, , wears, pose] of cards) { const known = people.people.has(n); people.add(n, wears, pose); if (!known) people.notice(n, 7, 3); } },
    /** How many people who are on Riftn, but not in here, stroll about. */
    visitors(count: number) { const first = !strollers; strollers = count; if (first) stroll(true); },
    /** Picks somebody, or nobody, from the page. */
    pick: (n: number) => { picked = n; },
    dress: (wears: Look) => people.add(me, wears, [0, 0, 0, 0]),
    left: (gone: number[]) => gone.forEach(people.remove),
    near: (steps: Step[]) => { for (const { n, pose, emote } of steps) if (n !== me) { people.move(n, pose); if (emote) react(n, emote); } },
    far: (rough: { n: number; x: number; z: number }[]) => { for (const { n, x, z } of rough) if (n !== me) people.drift(n, x, z); },
    emote: (emote: number) => { idle = 0; react(me, emote); },
    /** On a scooter, or off it. */
    ride,
    /** Down on the ground, flat on it, or up again. */
    rest: lower,
    talk: people.talk,
    /** Somebody has tipped a street performer, or made a wish at the fountain. */
    tipped(n: number, to: string, amount: number) {
      const from = people.people.get(n);
      if (to === 'fountain') {
        const { x, z } = from ?? { x: FOUNTAIN.x, z: FOUNTAIN.z + 7 }, away = Math.hypot(camera.position.x - x, camera.position.z - z);
        acting.wish({ x, z }, amount, () => landing(x, z), (at, after) => { wishes?.splash(...at, after); sound?.plop(after, away); }); people.emote(n, 1); return;
      }
      if (to !== 'busker') { acting.tip(to, from ? { x: from.x, z: from.z } : null, amount, sound?.act); return; }
      const [x, z] = singer.case, now = hour(); acting.pay(from ?? { x: x + 1, z: z + 2 }, new T.Vector3(x, 0.12, z), amount, sound?.act);
      if (clock - paid.at < 4) return;
      // In the middle of a song or a sentence it stays at a line over his head.
      paid.at = clock; paid.count++; paid.aloud = !gig(now).turn && !gig(now + 4000).turn; if (paid.aloud) sound?.act(`b${paid.count % 3 + 1}`, BUSKER.x, 1.6, BUSKER.z, -0.9);
    },
    halls(halls: (Hall | null)[]) {
      hosts = new Map(halls.flatMap((hall, i) => hall ? [[hall.host, i] as const] : [])); live = halls.flatMap((hall, i) => hall ? [i] : []);
      for (const n of people.people.keys()) people.hide(n, hosts.has(n));
      place.halls(halls);
    },
    stages: place.stages,
    /** What the boards inside the Town Hall say. */
    board(next: Board) { asked = next; inside?.board(next); },
    /** Takes you to the crowd at a corner. */
    visit(corner: number) {
      if (stage >= 0) return;
      const inner = indoors(corners[corner].z), far = inner !== within();
      const go = () => {
      idle = 0; ride(false); rise(); up = false; rest = 0; home = null;
      const { x, z, s } = corners[corner], turn = heading(corners[corner]) + (Math.random() - 0.5) * 0.7, away = (5.5 + Math.random() * 2) * s;
      [spot.x, spot.z] = before_(x, z, turn, away, inner);
      look.yaw = Math.atan2(spot.x - x, spot.z - z); look.pitch = -0.1; spot.face = look.yaw + Math.PI; if (!far) fly();
      };
      if (far) cross(inner, go); else go();
    },
    /** Opens something as a tap would, or lets go of it. */
    hold,
    jump,
    stick: (x: number, y: number) => wish.set(x, y),
    /** Stand at a corner as its host, or step down again. */
    host(corner: number) {
      const inner = corner >= 0 ? indoors(corners[corner].z) : within(), far = inner !== within();
      const go = () => {
      ride(false); rise(); up = false; home = null;
      if (corner !== stage && !far) fly();
      if (corner < 0 && stage >= 0) {
        const { x, z, s } = corners[stage], turn = heading(corners[stage]);
        [spot.x, spot.z] = before_(x, z, turn, 4.4 * s, inner);
        look.yaw = turn; spot.face = turn + Math.PI;
      }
      if (corner >= 0) { spot.x = corners[corner].x; spot.z = corners[corner].z; spot.move = 0; spot.face = heading(corners[corner]); look.yaw = look.pitch = 0; }
      stage = corner; showing = wanted = turned = 0;
      };
      if (far || swap && !swap.over) cross(inner, go); else go();
    },
    /** The sound of the evening, off or on, and in the background while someone speaks. */
    quiet: (yes: boolean) => sound?.quiet(yes),
    voice: (yes: boolean) => sound?.voice(yes),
    /** The radio in the stand, off or on, and what it is tuned to. */
    music: (yes: boolean) => { sound?.music(yes); place.music(yes); },
    station: (url: string, told: (state: Tuned) => void) => sound?.station(url, told),
    /** Shows the voice of a corner as light. level says how loud it is, null when nobody speaks there any more. */
    hear: place.voice,
    /** Turns a host round to face their own giant, or back to the crowd. */
    face(own: boolean) { showing = own ? 1 : 0; look.yaw = look.pitch = 0; },
    pause: (next: boolean) => { paused = next; if (next) keys.clear(); },
    /** One picture at a time, for tests that step the clock themselves. */
    film: { raised, frame, camera, renderer, scene, spot, look, seats: place.seats, crowd: people, people: people.people, landed: people.landed, hold: () => renderer.setAnimationLoop(null) },
    get dead() { return dead; },
    dispose() {
      dead = true; stop.abort(); watch.disconnect(); renderer.setAnimationLoop(null);
      sound?.dispose(); place.dispose(); people.dispose(); inside?.dispose();
      scene.traverse(object => {
        const { geometry, material } = object as T.Mesh;
        geometry?.dispose?.();
        for (const each of [material ?? []].flat()) { for (const value of Object.values(each)) if (value instanceof T.Texture) value.dispose(); each.dispose(); }
      });
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    },
  };
}
export type Walk = Awaited<ReturnType<typeof walkIn>>;
