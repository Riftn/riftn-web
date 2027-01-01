import * as THREE from 'three';
import { probeGpu } from '@/lib/game-gpu';
import { HOME, smallArt, soon } from '../arcade-view';
import { floorSpeed, floorTravel, pinchTouches } from '../pad-ways';
import { backdrop } from './backdrop';
import { streetFrame, waitForStreetPrograms } from './frame';
import { PLANTER, planters } from './green';
import { glow, ground, hallDoors, homeward, memory, sign, spill, title, type Plate, type Tint } from './paint';
import { plinth, townHall } from './hall';
import { ARCH, ICON, portals, type Portal } from './portal';
import { PRESSED, signs } from './signs';
import { heavens } from './sky';
import { powerUp } from '../street-lights';
import { streetPower } from './power';
import { entranceLift, nightStart, skyWidth } from './moonlight';
import { laid, wetLight, wetStones, type Lamp } from './wet';
import { cabinets } from './cabinet';
import { gateFraming, homeGate } from './home-gate';
import type { Marquee, Sight } from './marquee';

/** One building on the street. */
export interface StreetPlace {
  id: string;
  title: string;
  art: string;
  external?: boolean;
  /** Not open yet, so nobody walks in. */
  soon?: boolean;
  /** What to keep in view where the picture is cropped, 0 to 1 each way. */
  focus?: readonly [number, number];
  /** Stands across the far end of the street instead of along it. */
  end?: boolean;
  /** A game we made ourselves. */
  original?: boolean;
  maker: { name: string; handle?: string; avatar?: string; badge?: string };
  /** "Created by", what a game costs and how it is played, in the reader's language. */
  by: string;
  cost?: string;
  ways: Plate['ways'];
  /** The game in a few words. */
  about: string;
  /** The memory a computer needs for it, and whether that is a lot. */
  memory?: { words: string; heavy: boolean };
}

export interface StreetEvents {
  /** The building being stood at: -1 at none of them, HOME at the way out, null between two. */
  at: (index: number | null, focused: boolean) => void;
  moved?: () => void;
  /** Gone in, with the game's picture as it fills the screen. */
  enter: (index: number, picture?: HTMLCanvasElement) => void;
  maker: (index: number) => void;
  scoreTitle: string;
  scores: (game: string) => void;
  /** How the scoreboard is seen: close enough for its small rows, from far down the street, or not at all. */
  reading: (seen: Sight) => void;
  /** With how long its last steps took. */
  ready: (took: Record<string, number>) => void;
  /** Every lamp is on. */
  lit: () => void;
  failed: () => void;
}

/** The ways the keys can move somebody. */
export type Way = 'on' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'run';

export interface Street {
  /** A key goes down or comes up. */
  hold: (way: Way, down: boolean) => void;
  look: (x: number, y: number) => void;
  /** Every key is up, and nothing holds the view any more. */
  free: () => void;
  walkTo: (index: number) => void;
  step: (by: number) => void;
  enter: (index: number) => void;
  /** Back from a game or from Home: at the entrance again. */
  outside: () => void;
  /** New names, faces or badges for the same buildings. */
  repaint: (places: readonly StreetPlace[]) => void;
  scores: (sign: Marquee) => void;
  /** Nothing runs any more, but everything stays ready. False while it is still being built. `lost`: the graphics card was taken away meanwhile. */
  rest: (lost: () => void) => boolean;
  /** Up again at the entrance, already lit, in this very frame. */
  wake: (host: HTMLElement, tell: StreetEvents) => void;
  /** Something of the app lies over the street: the entrance is drawn for the way back, and then it stands still. */
  cover: () => void;
  close: () => void;
}

/** Metres. */
const WALL = 11, SCREEN = 9.4, GAP = 22, DOOR = { width: ARCH.width, height: ARCH.height };
/** Up to the portal, then through it. Milliseconds. */
const REACH = 560, CROSS = 780;
/** How high you look from while walking: near enough to where you stand before a machine that the ground does not swing up. */
const EYE = 3.6;
const BIG = 4;
/** The portals of the machines are larger than the one in the town hall's door. */
const WIDER = 1.2;
const TURN = Math.PI * 0.29;
/** The street opens up by this much with every pair, so the far machines and the square stay in view from the start. */
const FLARE = 0.5, FLARE_NARROW = 0.8;
const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const picture = (src: string | undefined) => new Promise<HTMLImageElement | null>((done) => {
  if (!src) return done(null);
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.decoding = 'async';
  image.onload = () => done(image);
  image.onerror = () => done(null);
  image.src = src;
});

interface Building {
  group: THREE.Group;
  paint: (place: StreetPlace) => void;
  art: () => Promise<void>;
  light: THREE.MeshBasicMaterial;
  portal: Portal;
  poster: HTMLCanvasElement;
  map: THREE.Texture;
  /** Where to stand, and what to look at from there. */
  stand: THREE.Vector3;
  look: THREE.Vector3;
  door: THREE.Vector3;
  /** Where the door is along the wall, in the building's own metres. */
  hole: number;
}

export function openStreet(host: HTMLElement, first: readonly StreetPlace[], start: number, still: boolean, tell: StreetEvents): Street {
  let places = first;
  const narrow = host.clientWidth / host.clientHeight <= 0.85;
  // Edge and embedded browsers can expose WebGL 2 through a CPU renderer.
  // Spend the smaller budget on the street and portals, not a second mirrored scene.
  const gpu = probeGpu();
  const lightMode = gpu.software || !gpu.webgl2;
  const renderer = new THREE.WebGLRenderer({ antialias: !lightMode, powerPreference: lightMode ? 'default' : 'high-performance' });
  const canvas = renderer.domElement;
  const pendingDraw = streetFrame(renderer.getContext());
  let firstPaint: (() => void) | undefined;
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  host.append(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#030511');
  scene.fog = new THREE.Fog('#070a18', 50, 260);
  const camera = new THREE.PerspectiveCamera(narrow ? 66 : 54, 1, 0.1, 200);
  const street = new THREE.Group();
  scene.add(street);

  const kept: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(thing: T) => { kept.push(thing); return thing; };
  const sharp = lightMode ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const texture = (from: HTMLCanvasElement) => {
    const made = keep(new THREE.CanvasTexture(from));
    made.colorSpace = THREE.SRGBColorSpace;
    made.anisotropy = lightMode ? 1 : 4;
    return made;
  };
  const flat = (from: HTMLCanvasElement, look: THREE.MeshBasicMaterialParameters = {}) => keep(new THREE.MeshBasicMaterial({ map: texture(from), ...look }));
  const board = (width: number, height: number, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, height)), material);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const dark = keep(new THREE.MeshBasicMaterial({ color: '#0a0a0e' }));
  const sandstone = keep(new THREE.MeshBasicMaterial({ color: '#855037', fog: false }));
  const frame = keep(new THREE.MeshBasicMaterial({ color: '#050507' }));
  const unseen = keep(new THREE.MeshBasicMaterial({ visible: false }));

  let dirty = true, closed = false;
  const gates = portals(keep);
  scene.add(gates.rush);
  const lamps = signs(keep, gates.time);
  const wide = SCREEN * 9 / 16, rows = Math.ceil(places.filter((place) => !place.end).length / 2), side = narrow ? 6.9 : 12.4;
  /**
   * How far the machines stand from the middle, and how much of the lens is used while walking: longer than by a machine.
   * The first pair stands wider, so the plates of the next are already in view from the entrance.
   */
  const apart = narrow ? 1 : 3, sideAt = (z: number) => side + Math.max(0, -z / GAP) * (narrow ? FLARE_NARROW : FLARE) + apart * smooth(-GAP, 0, z), LENS = narrow ? 1 : 1.38;
  camera.far = 620;
  camera.updateProjectionMatrix();
  const cabinetSill = 4.66;
  const addCabinet = cabinets(keep, WALL, cabinetSill, wide, narrow);
  const entryX = SCREEN / 2 - 1.22;
  const kick = keep(plinth(WALL - .48, 3.68, entryX, WIDER));

  /** Gives the road the light of a machine, once its picture is in. */
  let shine: ((index: number) => void) | null = null;
  const power = streetPower(still);
  const raise = (place: StreetPlace, index: number): Building => {
    const sill = cabinetSill;
    const group = new THREE.Group(), hole = { x: place.end ? 0 : entryX };
    let tint: Tint = [150, 160, 185], lamp: Tint | null = null, plain = false;

    const face = place.end ? new THREE.Mesh(keep(plinth(WALL, 3.18, 0)), sandstone) : new THREE.Mesh(kick, dark);

    const poster = document.createElement('canvas');
    poster.width = narrow || lightMode ? 640 : 1024; poster.height = poster.width * 9 / 16;
    poster.getContext('2d')!.fillRect(0, 0, poster.width, poster.height);
    const shown = flat(poster);
    const screen = board(SCREEN, wide, shown, 0, sill + wide / 2, 0.1);

    const name = document.createElement('canvas'), person = document.createElement('canvas');
    name.width = 1024; name.height = 128;
    const lit = flat(name, { transparent: true, depthWrite: false, fog: !place.end });
    const letters = board(9.6, 1.2, lit, 0, 5.96, 1.27), roof = lamps.raise();
    let faces: [HTMLImageElement | null, HTMLImageElement | null] = [null, null], shownAs = place;
    const hue = (): Tint => place.id === 'tide-crown' ? [26, 255, 227] : place.id === 'street-slayer' ? [184, 71, 255] : place.end ? [255, 171, 45] : tint;
    const print = () => { sign(person, shownAs, hue(), ...faces); plate.map!.needsUpdate = dirty = true; };
    sign(person, place, hue(), null, null);
    const plate = flat(person);
    let makerRevision = 0;
    const maker = board(SCREEN - 2.6, 2.86, plate, -1.48, 1.63, 0.04);

    const light = flat(glow(), { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const carpet = flat(spill(), { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const portal = place.end ? gates.raise(texture(hallDoors()), 6) : gates.raise(shown.map!);
    portal.group.position.x = hole.x;
    if (!place.end) portal.group.scale.setScalar(WIDER);
    const step = board(DOOR.width * 2.1, 5.2, carpet, hole.x, 0.05, 2.9);
    step.rotation.x = -Math.PI / 2;
    const pool = board(WALL * 1.25, 7, light, 0, 0.04, 3.5);
    pool.rotation.x = -Math.PI / 2;
    const way = board(DOOR.width, DOOR.height, unseen, hole.x, DOOR.height / 2, 0.4);
    const mark = (mesh: THREE.Object3D, part: string) => { Object.assign(mesh.userData, { index, part }); };
    mark(face, 'wall'); mark(screen, 'wall'); mark(letters, 'wall'); mark(maker, 'maker'); mark(way, 'door');
    step.userData.floor = pool.userData.floor = way.userData.floor = true;
    const trim = place.end ? null : addCabinet(group, shown.map!, place.id);
    if (place.end) {
      townHall(group, keep);
      title(name, place.title.toUpperCase(), [255, 171, 45], true);
      maker.scale.setScalar(.153);
      maker.position.set(-4.22, -.5, 4.58);
      step.position.set(0, -.98, 6.72);
      pool.position.set(0, -.97, 6.6);
    } else {
      const bezel = board(WALL - .48, wide + .78, frame, 0, sill + wide / 2, -.294);
      screen.rotation.x = bezel.rotation.x = -.108;
      screen.position.z = -.26;
      if (place.memory) {
        const tag = memory(place.memory.words, place.memory.heavy), metre = SCREEN / 1024, inset = 26 * metre;
        const label = board(tag.width * metre, tag.height * metre, flat(tag, { transparent: true, depthWrite: false }), (SCREEN - tag.width * metre) / 2 - inset, (wide - tag.height * metre) / 2 - inset, 0.03);
        screen.add(label);
      }
      roof.group.scale.y = PRESSED;
      roof.group.position.set(0, sill + wide + .58, .77);
      letters.position.set(0, sill + wide + 1.33, .78);
      group.add(bezel, screen, roof.group);
    }
    group.add(face, letters, maker, portal.group, step, pool, way);
    // The casing, roof lettering and portal trim belong to the same storefront.
    group.traverse((part) => {
      if (part instanceof THREE.Mesh && !part.userData.floor && !part.userData.part) mark(part, 'wall');
    });

    const colour = () => {
      const [r, g, b] = hue();
      const base = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
      light.color.copy(base).multiplyScalar(0.68);
      carpet.color.copy(base).multiplyScalar(1.48);
      portal.tint(r, g, b);
      shine?.(index);
      trim?.(lamp ? new THREE.Color().setRGB(lamp[0] / 255, lamp[1] / 255, lamp[2] / 255, THREE.SRGBColorSpace) : base);
    };
    colour();

    if (place.end) {
      group.position.set(0, 0, -(rows - 1) * GAP - (narrow ? 40 : 46));
      group.scale.setScalar(narrow ? 2.1 : 3.9);
      group.position.y = group.scale.y;
    } else {
      const way_ = index % 2 ? 1 : -1;
      group.position.set(way_ * sideAt(-Math.floor(index / 2) * GAP), 0, -Math.floor(index / 2) * GAP);
      group.rotation.y = -way_ * TURN;
      if (!narrow) group.scale.setScalar(1.12);
    }
    street.add(group);
    group.updateMatrixWorld();

    // Keep the eye on the street side of the opposite row, even in portrait.
    const off = place.end ? 21.8 : Math.min(14.55, (2 * side - 2) / Math.sin(TURN));
    return {
      group, light: carpet, portal, poster, map: shown.map!, hole: hole.x,
      stand: group.localToWorld(new THREE.Vector3(0, place.end ? 2.45 : 5.45, off)),
      look: group.localToWorld(new THREE.Vector3(0, place.end ? 7.3 : 6.23, 0)),
      door: group.localToWorld(new THREE.Vector3(hole.x, 1.5, 0)),
      paint: (next) => {
        if (place.end) title(name, next.title.toUpperCase(), [255, 171, 45], true);
        else if (plain) title(name, next.title, tint);
        lit.map!.needsUpdate = true;
        const revision = ++makerRevision;
        void Promise.all([picture(next.maker.avatar), picture(next.maker.badge)]).then(([avatar, badge]) => {
          if (closed || revision !== makerRevision) return;
          faces = [avatar, badge]; shownAs = next;
          print();
        });
        dirty = true;
      },
      art: async () => {
        // A phone paints them half as large.
        const [image, colours] = await Promise.all([picture(narrow || lightMode ? smallArt(place.art) : place.art).then((one) => one ?? picture(place.art)), place.end ? null : roof.light(place.id)]);
        if (closed) return;
        lamp = colours; plain = !colours && !place.end;
        if (plain) { title(name, place.title, tint); lit.map!.needsUpdate = true; }
        if (!image) { dirty = true; return; }
        const pen = poster.getContext('2d')!, [fx, fy] = place.focus ?? [0.5, 0.5];
        const grow = Math.max(poster.width / image.width, poster.height / image.height), w = poster.width / grow, h = poster.height / grow;
        pen.drawImage(image, (image.width - w) * fx, (image.height - h) * fy, w, h, 0, 0, poster.width, poster.height);
        // The picture's own light falls on the wall, the portal and the wet ground.
        const dot = document.createElement('canvas');
        dot.width = dot.height = 1;
        const drop = dot.getContext('2d')!;
        drop.drawImage(poster, 0, 0, 1, 1);
        const seen = drop.getImageData(0, 0, 1, 1).data, most = Math.max(seen[0], seen[1], seen[2], 1);
        const least = Math.min(seen[0], seen[1], seen[2]) * 0.55;
        tint = [0, 1, 2].map((i) => Math.round(30 + (seen[i] - least) / (most - least) * 215)) as unknown as Tint;
        colour();
        print();
        if (plain) title(name, place.title, tint);
        for (const one of [shown, lit]) one.map!.needsUpdate = true;
        dirty = true;
      },
    };
  };

  const buildings = places.map(raise);
  const mouth = { stand: new THREE.Vector3(0, narrow ? 4.2 : 4.4, narrow ? 24 : 37), look: new THREE.Vector3(0, narrow ? 6 : 8.4, -20) };
  const HOME_Z = mouth.stand.z + (narrow ? 21 : 18);
  const marquee = homeGate(keep, BIG, narrow || lightMode, () => { dirty = true; });
  marquee.update({ id: '', title: tell.scoreTitle, rows: [] });
  const home = (() => {
    const poster = homeward(narrow ? 640 : 1024), map = texture(poster);
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 1024;
    const mark = gates.mark.value = texture(stamp);
    void picture('/brand/riftn-icon-white.svg').then((icon) => {
      if (!icon || closed) return;
      stamp.getContext('2d')!.drawImage(icon, 0, 0, stamp.width, stamp.height);
      mark.needsUpdate = dirty = true;
    });
    const portal = gates.raise(map, 1, true), group = new THREE.Group();
    portal.tint(216, 221, 230);
    group.add(portal.group);
    // The light around the doorway overlaps the sign. Only the arched film takes you Home.
    group.traverse(part => {
      if (part instanceof THREE.Mesh && part.geometry instanceof THREE.ShapeGeometry) {
        Object.assign(part.userData, { index: HOME, part: 'door' });
      }
    });
    group.add(marquee.group);
    group.scale.setScalar(BIG);
    group.rotation.y = Math.PI;
    group.position.z = HOME_Z;
    street.add(group);
    group.updateMatrixWorld();
    return { group, portal, poster, map, colour: portal.colour, stand: new THREE.Vector3(0, 5.25, mouth.stand.z - 1), look: new THREE.Vector3(0, 7.7, HOME_Z), door: new THREE.Vector3(0, 5.4, HOME_Z) };
  })();
  /** What there is to walk into: a game, or the way home. */
  const gate = (index: number) => index === HOME ? home : buildings[index];
  const square = places.findIndex((place) => place.end);

  // One before the first machine on each side, then one with a lamp post in every gap, set back so it never stands before a plate. Two more by the portal home.
  const beds = buildings.flatMap(({ group }, index) => {
    if (index === square) return [];
    const way = index % 2 ? 1 : -1, row = Math.floor(index / 2);
    const matrix = row ? new THREE.Matrix4().makeRotationY(-way * TURN).setPosition(way * (sideAt(GAP * 0.44 - row * GAP) + (narrow ? 2.6 : 3.8)), 0, GAP * 0.44 - row * GAP)
      : group.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(way * (WALL / 2 + PLANTER.width / 2 + 0.35), 0, -1.1));
    return [{ matrix, flip: way > 0, post: row > 0 }];
  });
  for (const way of [-1, 1]) for (const x of [8.4, 12.14, 15.88]) {
    beds.push({ matrix: new THREE.Matrix4().makeRotationY(Math.PI).setPosition(way * x, 0, HOME_Z - 1), flip: way < 0, post: false });
  }
  const green = planters(keep, beds, narrow || lightMode, lightMode);
  street.add(green.group);
  const behind = backdrop(renderer, keep, narrow || lightMode, { sideAt, front: HOME_Z + 14, end: (square >= 0 ? buildings[square].group.position.z : -(rows - 1) * GAP - 46) - (narrow ? 22 : 28), gap: GAP }, lightMode);
  street.add(behind.group);

  // The wet street: the same buildings upside down under a ground that lets some of them through.
  const mirror = lightMode ? new THREE.Group() : street.clone(true);
  const lying: THREE.Object3D[] = [];
  mirror.traverse((one) => { if (one.userData.floor) lying.push(one); });
  lying.forEach((one) => one.removeFromParent());
  // The town hall is seen from all along the street, where its image would slide over the ground with you. It gets one that stays put (`shadow` below).
  if (square >= 0 && !lightMode) mirror.children[square].removeFromParent();
  mirror.scale.y = -1;
  mirror.visible = !lightMode;
  if (!lightMode) scene.add(mirror);
  const stones = texture(ground());
  stones.anisotropy = sharp;
  stones.wrapS = stones.wrapT = THREE.RepeatWrapping;
  stones.repeat.set(12, 14);
  const length = Math.max(220, rows * GAP + 240) + HOME_Z + 60 - 40;
  stones.repeat.y = length / 16;
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(240, length)), keep(new THREE.MeshBasicMaterial({ map: stones, transparent: true })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.01, HOME_Z + 60 - length / 2);
  floor.renderOrder = 1;
  if (lightMode) floor.material.opacity = 3;
  scene.add(floor);
  const shines: Lamp[] = buildings.flatMap((building, i) => i === square
    ? [-4.02, -3.22, -2.08, 0, 2.08, 3.22, 4.02].map((x) => ({ at: building.group.localToWorld(new THREE.Vector3(x, -1, 4.3)), colour: new THREE.Color(0xff8f2e).multiplyScalar(Math.abs(x) > 3 ? 1.5 : 1.15), bright: true }))
    : [{ at: building.door, colour: building.light.color }]);
  for (const x of [-3, 0, 3]) shines.push({ at: new THREE.Vector3(x, 0, HOME_Z), colour: home.colour.clone().multiplyScalar(0.6) });
  for (const x of [-8.4, 8.4]) shines.push({ at: new THREE.Vector3(x, 0, HOME_Z - 1.18), colour: new THREE.Color(0xff9a32), bright: true });
  if (!narrow) for (const at of green.lamps) shines.push({ at, colour: new THREE.Color(0xff9a3c).multiplyScalar(0.42) });
  const paved = keep(wetStones());
  paved.anisotropy = sharp;
  const skyTime = { value: 0 }, started = nightStart() ?? performance.now();
  const wet = wetLight(keep, shines, paved, skyTime), glare = new THREE.Color(), full = shines.map(({ colour }) => colour.clone());
  // Each strip of light on the ground comes on with the lamp it belongs to.
  const lampAt = buildings.flatMap((_, index) => index === square ? Array<number>(7).fill(-1) : [index]);
  const reflectLamps = () => {
    full.forEach((colour, i) => {
      const from = lampAt[i] ?? 0;
      wet.setColorAt(i, glare.copy(colour).multiplyScalar(from < 0 ? power.hall() : power.machine(from)));
    });
    wet.instanceColor!.needsUpdate = dirty = true;
  };
  shine = (index) => {
    const one = shines.findIndex(({ at }) => at === buildings[index].door);
    if (one < 0 || index === square) return;
    // Further rows lie over each other from the start, so each gives less.
    full[one].copy(buildings[index].light.color).multiplyScalar((narrow ? 0.48 : 0.7) / (1 + Math.floor(index / 2) * 0.35));
    reflectLamps();
  };
  buildings.forEach((_, index) => shine!(index));
  scene.add(wet);
  const hall = square >= 0 ? buildings[square].group : null, size = hall?.scale.y ?? 1;
  const shadow = !lightMode && hall && laid(keep, paved, { front: hall.position.z + 6.2 * size, wide: 15 * size, high: 16 * size, from: narrow ? 100 : 135, eye: EYE });
  if (shadow) scene.add(shadow.image);
  /** Draws the town hall by itself for its image in the ground. */
  const reflect = () => {
    if (!hall || !shadow) return;
    const { background, fog } = scene, hidden = [...scene.children.filter((one) => one !== street), ...street.children.filter((one) => one !== hall)].filter((one) => one.visible);
    hidden.forEach((one) => { one.visible = false; });
    scene.background = null;
    const { near, far } = fog as THREE.Fog;
    Object.assign(fog!, { near: 1e4, far: 2e4 });
    renderer.setRenderTarget(shadow.seen);
    renderer.clear();
    power.lit(() => renderer.render(scene, shadow.lens));
    renderer.setRenderTarget(null);
    Object.assign(fog!, { near, far });
    scene.background = background;
    hidden.forEach((one) => { one.visible = true; });
  };

  // Match the still's camera, including the extra headroom for the moon. A direction has w=0,
  // so walking never moves the sky. Only the player's viewing direction changes what is visible.
  const inset = narrow ? .135 : .03, headroom = entranceLift(narrow);
  const lens = camera.clone(), span = skyWidth(narrow);
  lens.zoom = LENS;
  lens.position.copy(mouth.stand);
  lens.lookAt(mouth.look);
  lens.setViewOffset(span, 1, 0, inset - headroom, span, 1);
  lens.updateMatrixWorld();
  const { sky, dots } = heavens(renderer, keep, narrow, lens.projectionMatrix.clone().multiply(lens.matrixWorldInverse), skyTime, lightMode);
  sky.add(behind.far);
  scene.add(sky);
  street.traverse((one) => { one.renderOrder = 2; });

  // A pair shares one strand. Never string a cable to the square or an empty slot, nor across the name on the town hall.
  let lightRows: ((now: number) => void) | undefined, litSince = 0, waking = !still;
  const pairs: number[] = [], strands: THREE.Object3D[] = [];
  for (let i = 0; i + 1 < places.length; i += 2) {
    if (!places[i].end && !places[i + 1].end && pairs.length < (narrow ? 4 : 3)) pairs.push(i);
  }
  if (pairs.length) {
    const corner = (index: number) => buildings[index].group.localToWorld(
      new THREE.Vector3((index % 2 ? 1 : -1) * (WALL / 2 - .14), cabinetSill + wide + 2.69, .43)
    );
    const spans = pairs.map((index) => corner(index).distanceTo(corner(index + 1))), lampsOf = spans.map((span) => Math.round(span / 0.92)), count = lampsOf.reduce((sum, n) => sum + n, 0);
    let active = 0;
    const bronze = keep(new THREE.MeshBasicMaterial({ color: 0x99552b, fog: false }));
    const mount = keep(new THREE.InstancedMesh(keep(new THREE.TorusGeometry(.117,.037,8,20)), bronze, pairs.length * 2));
    const sockets = keep(new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(.036,.073,.18,12)), bronze, count));
    const bulbs = keep(new THREE.InstancedMesh(keep(new THREE.SphereGeometry(.102,16,12)),
      keep(new THREE.MeshBasicMaterial({ color: 0xfff8db, fog: false })), count));
    const warm = flat(glow('#ffe3a3','rgba(255,150,42,.42)'), {
      transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, fog:false
    });
    const halos = keep(new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1.5,1.5)), warm, count));
    const matrix = new THREE.Matrix4();
    const wires: number[] = [];
    const litAt: number[] = [];
    const colour = new THREE.Color(0, 0, 0);
    pairs.forEach((index,row) => {
      const left = corner(index), right = corner(index + 1);
      const middle = left.clone().lerp(right,.5);
      // The curve hangs half as low as its middle point.
      middle.y -= row === 0 ? 3.2 : row === 1 ? 3.6 : row === 2 ? 1.8 : 0.8;
      const cable = new THREE.QuadraticBezierCurve3(left,middle,right);
      mount.setMatrixAt(row*2,matrix.makeTranslation(left.x,left.y,left.z));
      mount.setMatrixAt(row*2+1,matrix.makeTranslation(right.x,right.y,right.z));
      const tube = new THREE.TubeGeometry(cable,48,.022,5,false);
      const vertices = tube.getAttribute('position');
      for (let j = 0; j < tube.index!.count; j++) {
        const k = tube.index!.getX(j);
        wires.push(vertices.getX(k),vertices.getY(k),vertices.getZ(k));
      }
      tube.dispose();
      for (let i=0;i<lampsOf[row];i++) {
        const point = cable.getPointAt((i+1)/(lampsOf[row]+1)), id = active++;
        sockets.setMatrixAt(id, matrix.makeTranslation(point.x,point.y-.09,point.z));
        matrix.makeTranslation(point.x,point.y-.25,point.z);
        bulbs.setMatrixAt(id,matrix);
        halos.setMatrixAt(id,matrix);
        litAt.push(powerUp.strand(row, i / Math.max(1, lampsOf[row] - 1)));
        for (const mesh of [bulbs, halos]) mesh.setColorAt(id, colour);
      }
    });
    const wire = keep(new THREE.BufferGeometry());
    wire.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
    halos.count = bulbs.count = sockets.count = active;
    halos.renderOrder = 3;
    // Animate the actual bulbs, including the soft halo around each one.
    // Always finish on a manual skip, even when idle animation is disabled.
    lightRows = (now) => {
      const elapsed = still || host.dataset.revealed ? powerUp.end : now - litSince;
      if (!host.dataset.ready || elapsed < powerUp.strand(0, 0)) return;
      let done = true;
      for (let i = 0; i < active; i++) {
        const value = smooth(0, 100, elapsed - litAt[i]);
        colour.setScalar(value);
        bulbs.setColorAt(i, colour);
        halos.setColorAt(i, colour);
        if (value < 1) done = false;
      }
      bulbs.instanceColor!.needsUpdate = halos.instanceColor!.needsUpdate = dirty = true;
      if (done) lightRows = undefined;
    };
    strands.push(new THREE.Mesh(wire,bronze),mount,sockets);
    scene.add(...strands,bulbs,halos);
  }

  const spot = (index: number) => index <= HOME ? home : index < 0 ? mouth : buildings[Math.min(index, buildings.length - 1)];

  const last = buildings.length - 1;
  let here = start, goal = start, speed = 0, long = 0, told: number | null | undefined;
  let into: { index: number; since: number; gone?: boolean } | null = null;
  /** Somebody went in, and the street waits for them behind the game. */
  let away = false;
  // With a mouse and keys you walk by yourself. A finger, or a click on a building, moves you along the street instead.
  let own = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const me = { at: new THREE.Vector3(), turn: 0, tilt: 0, ahead: 0, aside: 0, push: 0 };
  const held = new Set<Way>();
  const stick = new THREE.Vector2();
  const trip = floorTravel(me);
  let glide: { from: THREE.Vector3; facing: THREE.Quaternion; zoom: number; since: number; ms: number } | null = null;
  const standAt = (index: number) => {
    const { stand, look } = spot(index), x = look.x - stand.x, z = look.z - stand.z;
    me.at.copy(stand);
    me.turn = Math.atan2(-x, -z);
    me.tilt = Math.atan2(look.y - stand.y, Math.hypot(x, z));
    me.ahead = me.aside = me.push = 0;
  };
  standAt(start);
  camera.zoom = LENS;
  /** A ring on the ground shows where you are going. */
  const ring = new THREE.Mesh(keep(new THREE.RingGeometry(0.42, 0.54, 40)), keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, fog: false })));
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 4;
  ring.visible = false;
  scene.add(ring);
  const halt = () => { trip.stop(); if (ring.visible) { ring.visible = false; dirty = true; } };
  /** On your own feet from wherever the view is now. */
  let explored = start !== -1;
  const moved = () => {
    if (!explored) { explored = true; tell.moved?.(); }
  };
  const loose = () => {
    if (own || into) return;
    const facing = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    own = true; glide = null; long = speed = 0;
    lean.x = lean.y = lean.toX = lean.toY = 0;
    me.at.copy(camera.position); me.turn = facing.y; me.tilt = facing.x;
    me.ahead = me.aside = me.push = 0;
    dirty = true;
  };
  /** The street takes over, from where you stand. */
  const guided = (index: number) => {
    moved();
    halt();
    stick.set(0, 0);
    own = false; here = goal = index; speed = long = 0;
    lean.x = lean.y = lean.toX = lean.toY = 0;
    const far = camera.position.distanceTo(spot(index).stand);
    glide = still ? null : { from: camera.position.clone(), facing: camera.quaternion.clone(), zoom: camera.zoom, since: performance.now(), ms: Math.min(2200, 500 + far * 45) };
    dirty = true;
  };
  const probe = new THREE.Vector3(), came = new THREE.Vector3(), NOSE = 3;
  /**
   * Walls stop you far enough away to read them, and let you closer towards the portal and round their ends.
   * Walk at a portal from any side and it takes you in.
   */
  const walls = (x: number, z: number) => {
    for (const { matrix } of beds) {
      probe.setFromMatrixPosition(matrix);
      const dx = me.at.x - probe.x, dz = me.at.z - probe.z, far = Math.hypot(dx, dz) || 1;
      if (far < 2.5) { me.at.x = probe.x + dx / far * 2.5; me.at.z = probe.z + dz / far * 2.5; }
    }
    came.set(x, me.at.y, z);
    me.at.x = Math.max(-sideAt(me.at.z) - 3, Math.min(sideAt(me.at.z) + 3, me.at.x));
    if (!trip.target && Math.abs(me.at.x) < 4.4 && me.at.z > HOME_Z - 3.4 && me.at.z > z) { into = { index: HOME, since: performance.now() }; host.dataset.going = ''; return; }
    me.at.z = Math.min(HOME_Z - 3, me.at.z);
    if (square >= 0) me.at.z = Math.max(buildings[square].group.position.z + 0.5, me.at.z);
    for (let index = 0; index < buildings.length; index++) {
      const { group, hole } = buildings[index], edge = WALL / 2 + 0.6;
      probe.copy(me.at); group.worldToLocal(probe);
      if (Math.abs(probe.x) >= edge || probe.z >= NOSE || probe.z <= -7.6) continue;
      const off = probe.x - hole, reach = Math.hypot(off, probe.z), before = group.worldToLocal(came.clone());
      const gone = Math.hypot(probe.x - before.x, probe.z - before.z) || 1, toward = (Math.hypot(before.x - hole, before.z) - reach) / gone;
      // Somebody on the way to a spot on the ground passes the portals by.
      if (!trip.target && reach < 2.1 && toward > 0.25) { into = { index, since: performance.now() }; host.dataset.going = ''; return; }
      const nose = 0.8 + (NOSE - 0.8) * smooth(DOOR.width / 2 + 0.2, DOOR.width / 2 + 2.6, Math.abs(off)) * smooth(0, 2.6, edge - Math.abs(probe.x));
      if (probe.z >= nose) continue;
      if (nose - probe.z < edge - Math.abs(probe.x)) probe.z = nose; else probe.x = Math.sign(probe.x) * edge;
      const { y } = me.at;
      me.at.copy(group.localToWorld(probe)).setY(y);
    }
  };
  /** Off to a spot on the ground, still facing the same way. */
  const stroll = ({ x, z }: { x: number; z: number }, event: PointerEvent) => {
    if (stick.lengthSq() || [...held].some(way => way !== 'run')) { trip.forgetTap(); return; }
    if (!trip.tap(event, { x, z })) return;
    moved();
    loose();
    if (trip.target) trip.target.from = Math.hypot(x - me.at.x, z - me.at.z);
    if (still) { const was = me.at.clone(); me.at.set(x, me.at.y, z); walls(was.x, was.z); halt(); dirty = true; return; }
    ring.position.set(x, 0.05, z);
    ring.visible = dirty = true;
  };
  /** One moment of walking. Says whether anything moved. */
  const walk = (dt: number) => {
    const on = (way: Way) => held.has(way) ? 1 : 0, pace = held.has('run') ? 11 : 5.6, ease = 1 - Math.exp(-11 * dt);
    const ahead = on('on') - on('back'), aside = on('right') - on('left'), both = ahead && aside ? Math.SQRT1_2 : 1;
    const heading = trip.target;
    if (heading) {
      // Straight there, whichever way you face. Slower at the end, and no pushing against a wall.
      const x = heading.x - me.at.x, z = heading.z - me.at.z, left = Math.hypot(x, z), go = floorSpeed(left) / (left || 1);
      const response = 1 - Math.exp(-22 * dt);
      heading.since += dt;
      if (left < 0.12 || (heading.since > 0.4 && heading.from - left < 0.25)) { halt(); return false; }
      if (heading.since > 0.4) { heading.since = 0; heading.from = left; }
      const sin = Math.sin(me.turn), cos = Math.cos(me.turn);
      me.ahead += ((-sin * x - cos * z) * go - me.ahead) * response;
      me.aside += ((cos * x - sin * z) * go - me.aside) * response;
    } else {
      me.ahead += (ahead * both * pace - me.ahead) * ease;
      me.aside += (aside * both * pace - me.aside) * ease;
    }
    me.push *= Math.exp(-4.5 * dt);
    const turning = on('turnLeft') - on('turnRight') - stick.x;
    me.turn += turning * 1.9 * dt;
    const tilt = me.tilt;
    if (stick.y) me.tilt = Math.max(-0.7, Math.min(0.9, tilt - stick.y * 1.2 * dt));
    const forth = me.ahead + me.push, { x, z } = me.at;
    if (Math.abs(forth) < 0.02 && Math.abs(me.aside) < 0.02) { me.ahead = me.aside = me.push = 0; return turning !== 0 || tilt !== me.tilt; }
    me.at.x += (-Math.sin(me.turn) * forth + Math.cos(me.turn) * me.aside) * dt;
    me.at.z += (-Math.cos(me.turn) * forth - Math.sin(me.turn) * me.aside) * dt;
    me.at.y += (EYE - me.at.y) * Math.min(1, dt * 1.3);
    walls(x, z);
    return true;
  };
  /** The building somebody walking by is in front of and looking at. */
  const facing = () => {
    if (me.at.z > mouth.stand.z - 6 && Math.cos(me.turn) < -0.8) return HOME;
    let best = -1, most = 0;
    buildings.forEach(({ group, look }, index) => {
      group.worldToLocal(probe.copy(me.at));
      if (Math.abs(probe.x) > 7 || probe.z < -1 || probe.z > 14) return;
      const x = look.x - me.at.x, z = look.z - me.at.z, toward = (-Math.sin(me.turn) * x - Math.cos(me.turn) * z) / (Math.hypot(x, z) || 1);
      const score = toward - probe.z / 60;
      if (toward > 0.76 && score > most) { most = score; best = index; }
    });
    return best;
  };
  const lean = { x: 0, y: 0, toX: 0, toY: 0 };
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), down = new THREE.Vector3();

  const place_ = (now: number) => {
    const from = Math.floor(here), part = here - from, a = spot(from), b = spot(from + 1);
    eye.copy(a.stand).lerp(b.stand, part);
    aim.copy(a.look).lerp(b.look, part);
    if (from >= 0 && part > 0) {
      const mid = Math.sin(part * Math.PI);
      aim.z -= mid * 5;
      aim.x *= 1 - mid * 0.35;
    }
    // A long way is walked down the middle of the street, not from door to door.
    if (long > 0.001) {
      eye.lerp(down.set(0, 2.8, eye.z + 2), long);
      aim.lerp(down.set(0, 3.6, eye.z - 26), long);
    }
    if (own) {
      eye.copy(me.at);
      const level = Math.cos(me.tilt);
      aim.set(me.at.x - Math.sin(me.turn) * level * 10, me.at.y + Math.sin(me.tilt) * 10, me.at.z - Math.cos(me.turn) * level * 10);
    }
    // Fit the projecting control deck in portrait without backing the camera
    // through the opposite machine. Leave the street and square lenses alone.
    const framing = (i: number) => i < 0 ? LENS : i === square || !buildings[i] ? 1 :
      Math.min(1, (buildings[i].stand.distanceTo(buildings[i].look) - 1.65) *
        Math.tan(camera.fov * Math.PI / 360) * camera.aspect / (WALL / 2 + .48));
    // Only broaden the view while looking back at the entrance. Leave room for both touch pads.
    const distance = HOME_Z - eye.z;
    const facingHome = smooth(.58, .98, (aim.z - eye.z) / Math.max(.01, aim.distanceTo(eye))) *
      smooth(6, 15, distance) * smooth(42, 29, distance);
    const { halfHeight, zoom: fitGate } = gateFraming(distance, camera.aspect, camera.fov, LENS);
    const walkingLens = facingHome > 0 ? LENS : camera.zoom + (LENS - camera.zoom) * 0.08;
    let zoom = own ? walkingLens : THREE.MathUtils.lerp(framing(from), framing(from + 1), part);
    if (own && Math.abs(LENS - zoom) < .002) zoom = LENS;
    zoom = THREE.MathUtils.lerp(zoom, fitGate, facingHome);
    zoom = THREE.MathUtils.lerp(zoom, LENS, long);
    if (into) {
      const t = smooth(0, 1, (now - into.since) / REACH), door = gate(into.index).door;
      zoom = THREE.MathUtils.lerp(zoom, 1, t);
      eye.lerp(door, t * 0.985);
      const { group } = gate(into.index);
      aim.lerp(down.set(0, 0, -3).applyQuaternion(group.quaternion).add(door), t);
    }
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.rotateY(-lean.x * 0.05);
    camera.rotateX(-lean.y * 0.03);
    if (glide) {
      const t = smooth(0, 1, (now - glide.since) / glide.ms);
      camera.position.lerpVectors(glide.from, camera.position, t);
      camera.quaternion.slerpQuaternions(glide.facing, camera.quaternion.clone(), t);
      zoom = THREE.MathUtils.lerp(glide.zoom, zoom, t);
      if (t >= 1) glide = null;
    }
    // Ease back to the original framing for walking, reading a cabinet and entering a portal.
    const view = camera.view;
    const reveal = smooth(16, 0, camera.position.distanceTo(mouth.stand));
    const center = own ? Math.min(.19, (7.7 - eye.y) / (2 * halfHeight)) : 0;
    const offset = (view?.fullHeight ?? 0) * THREE.MathUtils.lerp(inset - headroom * reveal, (narrow ? .065 : .01) - center, facingHome);
    if (camera.zoom !== zoom || (view && view.offsetY !== offset)) {
      if (view) view.offsetY = offset;
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
  };

  let ratio = Math.min(window.devicePixelRatio || 1, narrow ? 2 : 1.75);
  const fit = () => {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    if (lightMode) ratio = Math.min(1, Math.sqrt(240_000 / (width * height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (square >= 0) {
      const { group, stand } = buildings[square];
      const distance = Math.max(19, 8.7 / (camera.aspect * Math.tan(camera.fov * Math.PI / 360)));
      stand.z = group.position.z + distance * group.scale.z;
    }
    // Leave room for the words along the bottom.
    camera.setViewOffset(width, height, 0, height * inset, width, height);
    camera.updateProjectionMatrix();
    gates.tall.value = height * ratio;
    dots.value = ratio;
    gates.going.ratio.value = width / height;
    dirty = true;
  };
  const watch = new ResizeObserver(fit);
  watch.observe(host);
  fit();

  const sphere = new THREE.Sphere(), sight = new THREE.Frustum(), seen = new THREE.Matrix4();
  const portalsInView = [...buildings, home];
  let focused = false, homeVisible = false;
  const panelBounds = new THREE.Box3().setFromObject(marquee.panel);
  let reading: Sight = '';
  let lit = -1, before = 0, loop = 0, slow = 0, frames = 0, drawn = 0, tired = still, alive = true, drying = 0;
  /** Portals stir as somebody comes near. Says whether one is in sight, so an empty view can rest. */
  const stir = (now: number, dt: number) => {
    gates.time.value = now / 1000 % 3600;
    sight.setFromProjectionMatrix(seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // A step back and forth on the line must not flip the sign each time.
    const off = HOME_Z - camera.position.z, seesPanel: Sight = into || !sight.intersectsBox(panelBounds) ? '' : off > (reading === 'far' ? 40 : 46) ? 'far' : 'near';
    if (seesPanel !== reading) { reading = seesPanel; tell.reading(reading); }
    let any = false;
    portalsInView.forEach(({ door, portal }, i) => {
      const index = i === buildings.length ? HOME : i;
      const near = smooth(narrow ? 24 : 17, 5, camera.position.distanceTo(door)), to = Math.max(near * 0.7, index === lit ? 1 : 0);
      portal.wake.value += (to - portal.wake.value) * Math.min(1, dt * 4);
      portal.dive.value = into?.index === index ? smooth(0, 1, (now - into.since) / REACH) : 0;
      sphere.center.copy(door);
      sphere.radius = index === HOME ? 8 : 2.5;
      const visible = sight.intersectsSphere(sphere);
      if (index === HOME) homeVisible = visible;
      any ||= visible;
    });
    const { rush, going } = gates;
    const rushing = into !== null && !still && now - into.since > REACH * 0.72;
    if (into?.index === HOME && rushing && !rush.visible) {
      // The icon goes on from exactly where it stands in the doorway.
      const foot = home.portal.group.localToWorld(new THREE.Vector3(0, ICON.middle - ICON.tall / 2, 0)).project(camera);
      const top = home.portal.group.localToWorld(new THREE.Vector3(0, ICON.middle + ICON.tall / 2, 0)).project(camera);
      const high = Math.max(1 / going.ratio.value, 1) / 2, wide = Math.max(going.ratio.value, 1) / 2;
      going.begin.value.set((foot.x + top.x) / 2 * wide, (foot.y + top.y) / 2 * high, (top.y - foot.y) * high);
    }
    rush.visible = rushing;
    home.portal.shown.value = rushing ? 0 : 1;
    if (into && rushing) {
      gates.goHome(into.index === HOME);
      const { portal, map } = gate(into.index);
      going.art.value = map;
      going.t.value = Math.min(1, (now - into.since - REACH * 0.72) / CROSS);
      going.tint.value.copy(portal.colour);
    }
    return any;
  };
  const draw = (now: number) => {
    loop = requestAnimationFrame(draw);
    if (into?.gone || !pendingDraw.painted()) return;
    const gone = now - before, dt = Math.min(gone / 1000, 0.05);
    before = now;
    if (firstPaint) {
      if (renderer.getContext().isContextLost()) { fail(); return; }
      firstPaint();
      firstPaint = undefined;
      return;
    }
    if (waking && host.dataset.ready) {
      litSince ||= now;
      power.view(canvas.width / 2, camera.projectionMatrix.elements[5] * canvas.height / 2, camera.position.z, GAP, square >= 0 ? camera.position.z - buildings[square].group.position.z - 26 : 1e4);
      if (power.tick(now, Boolean(host.dataset.revealed))) { waking = false; tell.lit(); }
      if (shadow) (shadow.image.material as THREE.ShaderMaterial).uniforms.lit.value = power.hall();
      reflectLamps();
    }
    const walking = own && !into && walk(dt), along = !own && (Math.abs(goal - here) > 0.0008 || Math.abs(speed) > 0.002);
    const moving = walking || along || glide !== null;
    if (moving) moved();
    if (along) {
      if (still) { here = goal; speed = 0; }
      else {
        const pull = 5.2, change = here - goal, turn = (speed + pull * change) * dt, fade = Math.exp(-pull * dt);
        speed = (speed - pull * turn) * fade;
        here = goal + (change + turn) * fade;
      }
      if (Math.abs(goal - here) <= 0.0008 && Math.abs(speed) <= 0.002) { here = goal; speed = 0; }
    }
    const far = still || own ? 0 : smooth(1.3, 3, Math.abs(goal - here));
    long += (far - long) * Math.min(1, dt * 5);
    if (long < 0.001) long = 0;
    lean.x += (lean.toX - lean.x) * Math.min(1, dt * 6);
    lean.y += (lean.toY - lean.y) * Math.min(1, dt * 6);
    const leaning = Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) > 0.002;
    const near = Math.round(here), at = into ? into.index : own ? facing() : Math.abs(here - near) < 0.3 && long < 0.3 && !glide ? near : null;
    const settled = !own && !into && !glide && !along && long === 0 && at !== null && at !== -1;
    if (at !== told || focused !== settled) {
      told = at; focused = settled; tell.at(at, focused);
    }
    lightRows?.(now);
    const awake = moving || leaning || long > 0 || into !== null || dirty;
    // Standing still, only the portals move: half the pictures will do, and none when no portal is in sight.
    if (!awake) {
      frames = slow = 0;
      if (still || !alive || now - drawn < (lightMode ? 65 : homeVisible ? 0 : tired ? 66 : 30)) return;
    }
    dirty = false;
    if (drying && mirror.visible) {
      // The ground dries over the reflections before they go.
      const dry = Math.min(1, (now - drying) / 900);
      (floor.material as THREE.MeshBasicMaterial).opacity = 1 + dry * 2;
      if (dry === 1) mirror.visible = false;
      dirty = true;
    }
    place_(now);
    sky.position.copy(camera.position);
    skyTime.value = still ? 0 : (now - started) * .001;
    camera.updateMatrixWorld();
    alive = stir(now, Math.min((now - drawn) / 1000, 0.1));
    drawn = now;
    renderer.render(scene, camera);
    // Let the browser present the entrance before exposing it. Keep the
    // software renderer one frame deep even when artwork arrives in a burst.
    if (lightMode || !host.dataset.revealed || !host.dataset.ready) pendingDraw.sent();
    // Once through the door you stay there until the street hears you are outside again.
    if (into && (still || now - into.since > REACH * 0.72 + CROSS)) {
      into.gone = away = true;
      // The way home hands over its own last picture, in full detail.
      if (into.index === HOME && !still) { gates.going.t.value = 1; renderer.render(scene, camera); }
      tell.enter(into.index, still ? undefined : into.index === HOME ? canvas : gate(into.index).poster);
      return;
    }
    // A device that cannot keep up gets fewer dots first, then loses the reflections.
    if (moving && gone < 250 && ++frames > 4) {
      slow += gone;
      if (frames === 34) {
        if (slow / 30 > 27) {
          // A new size wipes the canvas, so it is drawn again before anybody sees that.
          if (ratio > 1) { ratio = Math.max(1, ratio * 0.7); fit(); renderer.render(scene, camera); }
          else if (mirror.visible) drying ||= now;
          else tired = true;
        }
        frames = slow = 0;
      }
    }
  };

  const clamp = (value: number) => Math.min(last, Math.max(HOME, value));
  const walkTo = (index: number) => { if (into) return; if (own) guided(clamp(index)); else goal = clamp(index); };
  const enter = (index: number) => {
    if (into || glide || !gate(index)) return;
    if (!still && (own ? index !== told : Math.abs(here - index) > 0.6)) { walkTo(index); return; }
    if (places[index]?.soon) return;
    // Open a new tab during the user gesture and keep the street active on return.
    if (places[index]?.external) { tell.enter(index); return; }
    if (still) { away = true; tell.enter(index); return; }
    if (!own) goal = index;
    into = { index, since: performance.now() };
    host.dataset.going = '';
  };
  const step = (by: number) => {
    if (own) {
      // From between the buildings: on to the first pair ahead, or back to the last one passed.
      const row = Math.max(0, Math.min(rows, Math.ceil(-me.at.z / GAP - 0.2)));
      here = goal = (told ?? -1) !== -1 ? told! : me.at.z > mouth.stand.z - 4 ? -1 : by > 0 ? row * 2 - 1 : row * 2;
    }
    walkTo(Math.round(goal) + by);
  };

  /** A pinch walks: fingers apart is forward, together is back. */
  const pace = (by: number) => {
    moved(); loose(); halt();
    me.push = Math.max(-16, Math.min(16, me.push + by));
    dirty = true;
  };
  // Safari has its own events for a trackpad pinch.
  let grown = 1;
  const grow = (event: Event) => {
    event.preventDefault();
    const { scale = 1 } = event as Event & { scale?: number };
    if (event.type === 'gesturechange' && !into && !finger) pace(Math.log(scale / grown) * 40);
    grown = scale;
  };

  // The wheel walks the way you look, and lets go where it stops.
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (into) return;
    // Two fingers on a trackpad arrive as a wheel with Ctrl: apart is negative.
    if (event.ctrlKey) { if (event.deltaY) pace(-Math.max(-40, Math.min(40, event.deltaY)) / 3); return; }
    const raw = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX, delta = raw * (event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1);
    if (!delta) return;
    moved(); loose(); halt();
    me.push = Math.max(-11, Math.min(11, me.push + Math.max(-120, Math.min(120, delta)) / 17));
  };

  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  const under = (event: PointerEvent, homeOnly = false): { index: number; part: string; spot?: THREE.Vector3; game?: string } | null => {
    const box = canvas.getBoundingClientRect();
    point.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2);
    ray.setFromCamera(point, camera);
    // Reflections and pools of light belong to the ground.
    for (const hit of ray.intersectObjects(homeOnly ? home.group.children : street.children, true)) {
      const { index, part } = hit.object.userData as { index?: number; part?: string };
      if (hit.object === marquee.panel && hit.uv) return { index: HOME, part: 'scores', game: marquee.pick(hit.uv) };
      if (index !== undefined && part) return { index, part };
    }
    const spot = ray.intersectObject(floor, false)[0]?.point;
    if (spot && Math.abs(spot.x) < sideAt(spot.z) + 3) return { index: -1, part: 'ground', spot };
    return null;
  };
  let finger: { id: number; x: number; y: number; moved: boolean; look: boolean; turns?: boolean } | null = null;
  const pinch = pinchTouches();
  const press = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' && !into) {
      pinch.press(event.pointerId, event.clientX, event.clientY);
      if (finger) canvas.setPointerCapture(event.pointerId);
    }
    if (finger) { finger.moved = true; trip.forgetTap(); return; }
    if (into || event.button) { trip.forgetTap(); return; }
    const look = event.pointerType === 'mouse';
    finger = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, look };
    canvas.setPointerCapture(event.pointerId);
  };
  const brighten = (index: number) => {
    if (index === lit) return;
    for (const one of [lit, index]) if (buildings[one]) buildings[one].light.color.multiplyScalar(one === index ? 1.5 : 1 / 1.5);
    lit = index;
    dirty = true;
  };
  let hoverFrame = 0, pointer: PointerEvent | null = null;
  const hover = () => {
    hoverFrame = 0;
    if (!pointer || finger || closed || into) return;
    // At the Home end there are no cabinets behind the arch to hit-test.
    const hit = under(pointer, homeVisible && told === HOME);
    canvas.style.cursor = hit ? 'pointer' : 'grab';
    brighten(hit && (hit.part === 'door' || hit.part === 'wall') && hit.index === told ? hit.index : -1);
  };
  const move = (event: PointerEvent) => {
    if (!finger) {
      if (event.pointerType !== 'mouse') return;
      const box = canvas.getBoundingClientRect();
      if (!still && !own && goal !== HOME) { lean.toX = (event.clientX - box.left) / box.width * 2 - 1; lean.toY = (event.clientY - box.top) / box.height * 2 - 1; }
      pointer = event;
      if (!hoverFrame) hoverFrame = requestAnimationFrame(hover);
      return;
    }
    const spread = pinch.move(event.pointerId, event.clientX, event.clientY);
    if (pinch.on) { if (spread && !into) pace(spread * 220 / host.clientHeight); return; }
    if (event.pointerId !== finger.id) return;
    const x = finger.x - event.clientX, y = finger.y - event.clientY;
    if (!finger.moved && Math.hypot(x, y) < 9) return;
    moved();
    halt();
    finger.moved = true;
    canvas.style.cursor = 'grabbing';
    // A mouse turns your head: the street follows the hand.
    if (finger.look) {
      loose();
      const span = camera.fov / 180 * Math.PI / host.clientHeight * 1.5;
      me.turn -= x * span;
      me.tilt = Math.max(-0.7, Math.min(0.9, me.tilt - y * span));
      finger.x = event.clientX; finger.y = event.clientY;
      dirty = true;
      return;
    }
    // A finger walks up and down the way you look, or turns your head sideways: whichever it set out to do.
    loose();
    finger.turns ??= Math.abs(x) > Math.abs(y);
    if (finger.turns) me.turn -= x * camera.fov / 180 * Math.PI / host.clientHeight * 1.6;
    else { me.push = Math.max(-16, Math.min(16, me.push + y * 110 / host.clientHeight)); }
    finger.x = event.clientX; finger.y = event.clientY;
    dirty = true;
  };
  const lift = (event: PointerEvent) => {
    if (pinch.on) {
      pinch.lift(event.pointerId);
      if (!pinch.on) finger = null;
      return;
    }
    pinch.lift(event.pointerId);
    if (!finger || event.pointerId !== finger.id) return;
    const { moved } = finger;
    finger = null;
    canvas.style.cursor = 'grab';
    const hit = !moved && event.type === 'pointerup' ? under(event) : null;
    if (hit?.spot) { stroll(hit.spot, event); return; }
    trip.forgetTap();
    if (!hit) return;
    if (hit.part === 'scores') { halt(); held.clear(); stick.set(0,0); tell.scores(hit.game ?? ''); return; }
    if (hit.part === 'surround') { guided(HOME); return; }
    if (glide && hit.index === goal) return;
    if (glide || hit.index !== told || (own && hit.part !== 'door')) guided(hit.index);
    else if (hit.part === 'maker') tell.maker(hit.index);
    else enter(hit.index);
  };
  let failed = false, shown = false, resting = false, covered = 0;
  const fail = () => {
    if (closed || failed) return;
    failed = true;
    cancelAnimationFrame(loop);
    tell.failed();
  };
  const lost = (event: Event) => { event.preventDefault(); fail(); };
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('gesturestart', grow, { passive: false });
  canvas.addEventListener('gesturechange', grow, { passive: false });
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('lostpointercapture', lift);
  canvas.addEventListener('webglcontextlost', lost);

  buildings.forEach((building, index) => building.paint(places[index]));
  // Nearest pictures first; the street is shown once the ones in sight are up.
  const order = buildings.map((_, index) => index).sort((a, b) => Math.abs(a - Math.max(0, start)) - Math.abs(b - Math.max(0, start)));
  void (async () => {
    const began = performance.now();
    // The poster textures already exist. Warm the shaders while their pictures load.
    const pictures = soon(Promise.all(order.slice(0, 4).map((index) => buildings[index].art())), 1500);
    place_(began);
    // Start compilation here. A material can disappear between the renderer's
    // asynchronous checks if the page closes or a new street takes its place.
    power.wire([street, mirror, floor, ...strands]);
    renderer.compile(scene, camera);
    const [art] = await Promise.all([
      pictures.then(() => performance.now()),
      waitForStreetPrograms(renderer.info.programs, () => closed || failed),
    ]);
    if (closed || failed) return;
    reflect();
    const compiled = performance.now();
    loop = requestAnimationFrame((now) => {
      if (closed || failed) return;
      before = now;
      try { draw(now); } catch { fail(); return; }
      if (renderer.getContext().isContextLost()) { fail(); return; }
      firstPaint = () => { shown = true; tell.ready({ art_ms: Math.round(art - began), compile_ms: Math.round(compiled - art), draw_ms: Math.round(performance.now() - compiled), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, dots: ratio }); };
    });
    for (let i = 4; i < order.length && !closed && !failed; i += 2) await Promise.allSettled(order.slice(i, i + 2).map((index) => buildings[index].art()));
  })().catch(fail);

  /** At the entrance again, if somebody had gone in. */
  const outside = () => {
    if (into || away) { here = goal = -1; long = speed = 0; glide = null; if (own) standAt(-1); }
    into = null; away = false; delete host.dataset.going; held.clear(); stick.set(0, 0); halt(); dirty = true;
  };
  const stop = () => { cancelAnimationFrame(loop); cancelAnimationFrame(hoverFrame); loop = hoverFrame = 0; finger = pointer = null; };
  /** Draws one picture now, without waiting for the next frame. */
  const picture_ = () => {
    const now = performance.now();
    pendingDraw.clear();
    before = drawn = now;
    place_(now);
    sky.position.copy(camera.position);
    camera.updateMatrixWorld();
    stir(now, 0);
    renderer.render(scene, camera);
  };

  return {
    walkTo, step, enter, outside: () => {
      clearTimeout(covered);
      covered = 0;
      outside();
      if (shown && !loop && !resting && !failed && !closed) { before = performance.now(); loop = requestAnimationFrame(draw); }
    },
    cover: () => {
      if (!shown || covered || !loop) return;
      // The other screen is still on its way in.
      covered = window.setTimeout(() => {
        if (closed || failed) return;
        outside();
        picture_();
        stop();
      }, 900);
    },
    rest: (lost) => {
      if (!shown || failed || closed || renderer.getContext().isContextLost()) return false;
      clearTimeout(covered);
      covered = 0;
      resting = true;
      stop();
      watch.disconnect();
      held.clear();
      tell = { ...tell, at: () => undefined, moved: undefined, reading: () => undefined, lit: () => undefined, failed: lost };
      canvas.remove();
      // The picture itself takes more of the graphics card than anything on it.
      renderer.setPixelRatio(1);
      renderer.setSize(1, 1, false);
      return true;
    },
    wake: (next, events) => {
      host = next; tell = events; resting = false;
      host.append(canvas);
      canvas.style.cursor = '';
      host.dataset.ready = host.dataset.revealed = '';
      away = true;
      own = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      lean.x = lean.y = lean.toX = lean.toY = 0;
      explored = focused = false;
      told = undefined; reading = '';
      brighten(-1);
      outside();
      camera.zoom = LENS;
      watch.observe(host);
      fit();
      picture_();
      loop = requestAnimationFrame(draw);
      tell.ready({});
    },
    scores: marquee.update,
    hold: (way, down) => {
      if (!down) { held.delete(way); return; }
      held.add(way);
      if (way === 'run') return;
      loose();
      halt();
    },
    look: (x, y) => {
      if (x || y) { loose(); halt(); }
      stick.set(x, y);
    },
    free: () => { held.clear(); stick.set(0, 0); loose(); halt(); },
    repaint: (next) => {
      next.forEach((one, index) => {
        if (JSON.stringify([one.title, one.maker, one.by, one.about, one.cost, one.ways]) !== JSON.stringify([places[index]?.title, places[index]?.maker, places[index]?.by, places[index]?.about, places[index]?.cost, places[index]?.ways])) buildings[index]?.paint(one);
      });
      places = next;
    },
    close: () => {
      closed = true;
      clearTimeout(covered);
      marquee.close();
      cancelAnimationFrame(hoverFrame);
      cancelAnimationFrame(loop);
      watch.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      kept.forEach((one) => one.dispose());
      pendingDraw.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
