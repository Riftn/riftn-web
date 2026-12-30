import * as T from 'three';
import { buildAvatarUrl } from '@/lib/media-url';
import { airy, at, ease, lit, surface, wrap } from './kit';
import { lifts } from './bubbles';

/** Where someone stands: across, along, which way they face, and whether they are on the move. */
export type Spot = [x: number, z: number, heading: number, moving: number, walking: number];
export type Visitor = { id: string; name: string; avatar?: string | null; pose: Spot };

const number = (id: string) => [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 100003, 7);

/** How high a picture floats, and how big it is. */
const HEIGHT = 1.42, RADIUS = 0.19;
/** A raised hand, drawn on a 24 by 24 grid. */
const HAND = 'M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15';

/** Someone's profile picture, round. Until it loads, or without one: their first letter, or a plain figure for a guest. */
function portrait(name: string, avatar: string | null | undefined, hue: number) {
  const { ctx: g, map } = surface(256, 256);
  const back = g.createLinearGradient(0, 0, 256, 256);
  back.addColorStop(0, `hsl(${hue}, 58%, 56%)`); back.addColorStop(1, `hsl(${hue + 40}, 62%, 30%)`);
  g.fillStyle = back; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffffffeb';
  if (name.startsWith('@')) {
    g.font = '700 132px Manrope,system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((Array.from(name)[1] ?? '').toUpperCase(), 128, 138);
  } else {
    g.beginPath(); g.arc(128, 104, 44, 0, 7); g.fill();
    g.beginPath(); g.ellipse(128, 236, 82, 74, 0, 0, 7); g.fill();
  }
  const url = avatar && buildAvatarUrl(/0x[0-9a-f]{40}/i.exec(avatar)?.[0] ?? '', avatar, 256);
  if (url) {
    const picture = new Image();
    picture.crossOrigin = 'anonymous';
    picture.onload = () => {
      const { width, height } = picture, side = Math.min(width, height);
      g.fillStyle = '#0b1424'; g.fillRect(0, 0, 256, 256);
      g.drawImage(picture, (width - side) / 2, (height - side) / 2, side, side, 0, 0, 256, 256);
      map.needsUpdate = true;
    };
    picture.src = url;
  }
  return map;
}

/** The hand that comes up beside a picture when its owner waves. */
function palm() {
  const { ctx: g, map } = surface(128, 128), hand = new Path2D(HAND);
  g.translate(10, 8); g.scale(4.5, 4.5);
  g.fillStyle = '#12283a'; g.fill(hand);
  g.strokeStyle = '#eaf8ff'; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round'; g.stroke(hand);
  return map;
}

/** A soft round light. */
function glowing() {
  const { ctx: g, map } = surface(64, 64), light = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, '#fff'); light.addColorStop(1, '#fff0');
  g.fillStyle = light; g.fillRect(0, 0, 64, 64);
  return map;
}

const LARGE = '600 44px Manrope,system-ui', SMALL = '600 34px Manrope,system-ui';

/** A flat label that always faces you. */
function label(width: number, height: number) {
  const { ctx, map } = surface(width, height);
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  sprite.center.set(0.5, 0);
  // `wide` and `tall` say how much of it is filled in, `since` who spoke first, and `lift` how far it has moved up to make room.
  return { ctx, map, sprite, ratio: height / width, wide: 1, tall: 1, since: 0, lift: undefined as number | undefined };
}

/** Puts words into a speech bubble, with the work they are about underneath. */
function write(bubble: ReturnType<typeof label>, text: string, about = '') {
  const { ctx: g, map, sprite } = bubble;
  g.clearRect(0, 0, 720, 260);
  g.font = LARGE; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = wrap(g, text, 620, about ? 2 : 4), widths = lines.map(line => g.measureText(line).width);
  g.font = SMALL;
  const notes = about ? wrap(g, about, 620, 2) : [], under = notes.length ? notes.length * 42 + 8 : 0;
  const tall = lines.length * 54 + 34 + under, wide = Math.max(...widths, ...notes.map(line => g.measureText(line).width)) + 64, top = 246 - tall;
  g.fillStyle = '#f4f9ff'; g.beginPath(); g.roundRect(360 - wide / 2, top, wide, tall, 30); g.fill();
  g.beginPath(); g.moveTo(344, 244); g.lineTo(376, 244); g.lineTo(360, 260); g.fill();
  g.fillStyle = '#3558b8'; notes.forEach((line, i) => g.fillText(line, 360, top + 48 + lines.length * 54 + i * 42));
  g.font = LARGE; g.fillStyle = '#0a1530'; lines.forEach((line, i) => g.fillText(line, 360, top + 46 + i * 54));
  map.needsUpdate = true; sprite.visible = true;
  Object.assign(bubble, { wide: wide / 720, tall: (tall + 14) / 260, since: performance.now(), lift: undefined });
}

/** This many get their picture, name and words drawn. Past that, the ones further off are a light with a colour of their own. */
const CLOSE_UP = 12, CROWD = 1000;
const hueOf = (id: string) => Math.round((number(id) * 137.508) % 360);

/** The other people in HQ: their picture floating where they stand, with their name over it and what they say. */
export function visitors(scene: T.Scene) {
  const disc = new T.CircleGeometry(RADIUS, 48), ring = new T.TorusGeometry(RADIUS + 0.012, 0.011, 10, 64), flat = new T.PlaneGeometry(0.2, 0.2).translate(0, 0.1, 0);
  const raised = palm(), light = glowing();
  const signs = new T.Scene();
  // Never seen: it readies the graphics card for the first words.
  const first = label(8, 8); first.sprite.visible = false; signs.add(first.sprite);
  const here = new Map<string, ReturnType<typeof arrive>>();
  /** Everyone on the floor, drawn close up or not, with where they stand now. */
  const everyone = new Map<string, { visitor: Visitor; goal: Spot; x: number; z: number; colour: T.Color; aside: [number, number] }>();
  // The whole crowd in two draws, whatever its size: small lights at waist height, so a full house never blocks the view.
  const crowd = airy(new T.InstancedMesh(new T.PlaneGeometry(0.26, 0.26), new T.MeshBasicMaterial({ map: light, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), CROWD)) as T.InstancedMesh;
  const pools = airy(new T.InstancedMesh(new T.CircleGeometry(RADIUS, 12).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: light, transparent: true, opacity: 0.16, depthWrite: false, blending: T.AdditiveBlending }), CROWD)) as T.InstancedMesh;
  for (const each of [crowd, pools]) { each.count = 0; each.frustumCulled = false; each.visible = false; each.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(each); }
  const place = new T.Matrix4(), turned = new T.Quaternion(), size = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  let chosen = 0, time = 0;
  /** The team's own speech, one bubble each. */
  const team = new Map<number, { bubble: ReturnType<typeof label>; spot: T.Vector3; spoke: number }>(), point = new T.Vector3();

  function arrive({ id, name, avatar, pose }: Visitor) {
    // Everyone gets a colour of their own, the same one on every screen.
    const seed = number(id), hue = hueOf(id), glow = `hsl(${hue}, 100%, 82%)`;
    const root = new T.Group(), body = new T.Group();
    const face = new T.Mesh(disc, new T.MeshBasicMaterial({ map: portrait(name, avatar, hue) }));
    const rim = airy(new T.Mesh(ring, lit(`hsl(${hue}, 100%, 72%)`, 1.5))) as T.Mesh;
    // A little light on the floor shows where they really stand.
    const pool = airy(new T.Mesh(disc, new T.MeshBasicMaterial({ map: light, color: glow, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending }))) as T.Mesh;
    const hand = airy(new T.Mesh(flat, new T.MeshBasicMaterial({ map: raised, transparent: true, depthWrite: false }))) as T.Mesh;
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.022; pool.scale.setScalar(1.7);
    hand.position.set(RADIUS + 0.1, -0.09, 0.02); hand.visible = false;
    body.add(face, rim, hand); root.add(body, pool);
    root.position.set(pose[0], 0, pose[1]);
    const tag = label(512, 96), bubble = label(720, 260);
    const g = tag.ctx;
    g.font = '700 46px Manrope,system-ui';
    const [text] = wrap(g, name, 420, 1), room = g.measureText(text).width + 56;
    g.fillStyle = '#071226d9'; g.beginPath(); g.roundRect(256 - room / 2, 8, room, 78, 39); g.fill();
    g.strokeStyle = glow; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 49);
    tag.wide = room / 512; tag.map.needsUpdate = true; bubble.sprite.visible = false;
    scene.add(root); signs.add(tag.sprite, bubble.sprite);
    return { root, body, hand, tag, bubble, goal: pose, clock: seed % 50, spoke: 0, dance: 0, wave: 0, lean: 0, grown: 0 };
  }
  function leave(id: string) {
    const visitor = here.get(id);
    if (!visitor) return;
    here.delete(id);
    const { root, tag, bubble } = visitor;
    root.removeFromParent();
    root.traverse(part => {
      if (!(part instanceof T.Mesh)) return;
      if (part.material.map !== raised && part.material.map !== light) part.material.map?.dispose();
      part.material.dispose();
    });
    for (const { sprite, map } of [tag, bubble]) { sprite.removeFromParent(); map.dispose(); sprite.material.dispose(); }
  }

  /** Who is near enough to be drawn close up. Someone already there keeps the place until another is clearly nearer. */
  function choose(you: T.Vector3) {
    const far = (id: string, x: number, z: number) => Math.hypot(you.x - x, you.z - z) - (here.has(id) ? 0.8 : 0);
    const near = everyone.size <= CLOSE_UP ? [...everyone.values()] :
      [...everyone.values()].map(person => ({ person, away: far(person.visitor.id, person.x, person.z) })).sort((a, b) => a.away - b.away).slice(0, CLOSE_UP).map(({ person }) => person);
    const ids = new Set(near.map(({ visitor }) => visitor.id));
    for (const id of [...here.keys()]) if (!ids.has(id)) leave(id);
    for (const { visitor, goal, x, z } of near) if (!here.has(visitor.id)) {
      const come = arrive({ ...visitor, pose: [x, z, goal[2], goal[3], goal[4]] });
      come.goal = goal; here.set(visitor.id, come);
    }
  }
  function drawCrowd(dt: number, camera: T.PerspectiveCamera) {
    let n = 0;
    if (everyone.size > here.size) for (const [id, person] of everyone) {
      const gapX = person.goal[0] - person.x, gapZ = person.goal[1] - person.z, pull = Math.hypot(gapX, gapZ) > 5 ? 1 : ease(3, dt);
      person.x += gapX * pull; person.z += gapZ * pull;
      if (here.has(id) || n >= CROWD) continue;
      // People who come in stand on the same spot, so in a crowd everyone keeps a little to their own side.
      const x = person.x + person.aside[0], z = person.z + person.aside[1];
      const away = Math.hypot(camera.position.x - x, camera.position.z - z);
      if (away < 1) continue;
      turned.setFromAxisAngle(up, Math.atan2(camera.position.x - x, camera.position.z - z));
      crowd.setMatrixAt(n, place.compose(point.set(x, 0.78 + person.aside[1] * 0.12 + Math.sin(time * 1.7 + person.aside[0] * 9) * 0.04, z), turned, size.setScalar(1)));
      pools.setMatrixAt(n, place.makeTranslation(x, 0.022, z));
      crowd.setColorAt(n, person.colour); pools.setColorAt(n, person.colour); n++;
    }
    for (const each of [crowd, pools]) {
      each.count = n; each.visible = n > 0;
      if (!n) continue;
      each.instanceMatrix.needsUpdate = true;
      if (each.instanceColor) each.instanceColor.needsUpdate = true;
    }
  }

  /** Keeps bubbles on screen, and moves them up until every one of them can be read. */
  function makeRoom(dt: number, camera: T.PerspectiveCamera) {
    const talking = [...here.values(), ...team.values()].map(({ bubble }) => bubble).filter(({ sprite }) => sprite.visible).sort((a, b) => a.since - b.since);
    if (!talking.length) return;
    const [across, , , , , upward] = camera.projectionMatrix.elements;
    const seen = ({ sprite, wide, tall }: ReturnType<typeof label>) => {
      point.copy(sprite.position).applyMatrix4(camera.matrixWorldInverse);
      const away = Math.max(0.1, -point.z);
      return { ahead: point.z < 0, x: point.x * across / away, y: point.y * upward / away, width: sprite.scale.x * wide * across / away, height: sprite.scale.y * tall * upward / away, away };
    };
    const names = [...here.values()].filter(({ tag }) => tag.sprite.visible).map(({ tag }) => seen(tag)).filter(({ ahead }) => ahead);
    const bubbles = talking.map(bubble => {
      const box = seen(bubble), edge = 0.98 - box.width / 2, side = Math.max(-edge, Math.min(edge, box.x)) - box.x;
      // Someone just off to the side still gets their whole bubble on screen.
      if (box.ahead && edge > 0 && side) { box.x += side; bubble.sprite.position.addScaledVector(point.setFromMatrixColumn(camera.matrixWorld, 0), side * box.away / across); }
      // Someone close is taller than the picture: their words stay under the menu.
      const top = (camera.aspect < 1 ? 0.6 : 0.78) - box.height, down = Math.min(0, top - box.y);
      if (box.ahead && down) { box.y += down; bubble.sprite.position.addScaledVector(point.setFromMatrixColumn(camera.matrixWorld, 1), down * box.away / upward); }
      return { bubble, box };
    }).filter(({ box }) => box.ahead);
    lifts(names, bubbles.map(({ box }) => box), bubbles.map(({ bubble }) => bubble.lift), ease(5, dt)).forEach((lift, i) => {
      const { bubble, box } = bubbles[i];
      bubble.lift = lift;
      // No room left above: the oldest words are over the menu, so they go.
      if (box.y + lift + box.height > 0.99) bubble.sprite.visible = false;
      bubble.sprite.position.addScaledVector(point.setFromMatrixColumn(camera.matrixWorld, 1), lift * box.away / upward);
    });
  }

  return {
    /** Names and speech, drawn on top of the finished picture so they stay easy to read. */
    signs,
    /** Everyone who is here now. Anyone missing from the list has left. */
    all(list: Visitor[]) {
      const ids = new Set(list.map(({ id }) => id));
      for (const id of [...everyone.keys()]) if (!ids.has(id)) { everyone.delete(id); leave(id); }
      for (const visitor of list) if (!everyone.has(visitor.id)) {
        const seed = number(visitor.id), turn = seed * 2.399, off = 0.25 + (seed % 97) / 97;
        everyone.set(visitor.id, { visitor, goal: visitor.pose, x: visitor.pose[0], z: visitor.pose[1], colour: new T.Color(`hsl(${hueOf(visitor.id)}, 85%, 68%)`), aside: [Math.cos(turn) * off, Math.sin(turn) * off] });
      }
      chosen = 0;
    },
    move(id: string, pose: Spot) {
      const person = everyone.get(id), visitor = here.get(id);
      if (person) person.goal = pose;
      if (visitor) visitor.goal = pose;
    },
    say(id: string, text: string) {
      const visitor = here.get(id);
      if (!visitor) return;
      write(visitor.bubble, text); visitor.spoke = 7;
    },
    /** One of the team says something, from wherever they are now. */
    words(who: number, spot: T.Vector3, text: string, seconds: number, about?: string) {
      let voice = team.get(who);
      // Cut short: the bubble goes with the voice.
      if (!text) { if (voice) voice.spoke = Math.min(voice.spoke, 0.3); return; }
      if (!voice) { voice = { bubble: label(720, 260), spot, spoke: 0 }; signs.add(voice.bubble.sprite); team.set(who, voice); }
      write(voice.bubble, text, about); voice.spoke = seconds;
    },
    emote(id: string, kind: string) {
      const visitor = here.get(id);
      if (!visitor) return;
      if (kind === 'dance') visitor.dance = 9;
      else visitor.wave = 2.4;
      return visitor.root.position;
    },
    dance(seconds: number) { for (const visitor of here.values()) visitor.dance = seconds; },
    step(dt: number, camera: T.PerspectiveCamera) {
      const you = camera.position;
      camera.updateMatrixWorld();
      time += dt;
      if ((chosen -= dt) <= 0) { chosen = 0.5; choose(you); }
      drawCrowd(dt, camera);
      /** How far in front of you something is, which sets how big it looks. */
      const depth = (spot: T.Vector3) => Math.max(0.3, -point.set(spot.x, you.y, spot.z).applyMatrix4(camera.matrixWorldInverse).z);
      // In a crowd pictures get smaller, so there is room between them.
      const full = 1 - 0.45 * Math.min(1, Math.max(0, everyone.size - CLOSE_UP) / 60);
      for (const visitor of here.values()) {
        const { root, body, hand, tag, bubble, goal } = visitor, spot = root.position;
        const gapX = goal[0] - spot.x, gapZ = goal[1] - spot.z, gap = Math.hypot(gapX, gapZ);
        // Close the distance smoothly, or go straight there after a long jump.
        const pull = gap > 5 ? 1 : ease(8, dt), pace = gap > 5 ? 0 : gap * pull / Math.max(dt, 0.001);
        spot.x += gapX * pull; spot.z += gapZ * pull;
        visitor.grown += (1 - visitor.grown) * ease(6, dt); 
        const away = Math.hypot(you.x - spot.x, you.z - spot.z);
        // Someone right beside you shrinks instead of filling the screen.
        root.scale.setScalar(visitor.grown * Math.min(1, 0.25 + away * 0.45) * full);
        visitor.clock += dt;
        visitor.dance = Math.max(0, visitor.dance - dt); visitor.wave = Math.max(0, visitor.wave - dt); visitor.spoke = Math.max(0, visitor.spoke - dt);
        // Pictures always face you, bob in the air, lean into a walk and bounce to a dance.
        const beat = visitor.clock * 7, party = Math.min(1, visitor.dance), hello = Math.min(1, visitor.wave * 2.5);
        const across = (gapX * Math.cos(camera.rotation.y) - gapZ * Math.sin(camera.rotation.y)) / Math.max(gap, 0.001);
        visitor.lean += (-across * Math.min(0.3, pace * 0.12) - visitor.lean) * ease(6, dt);
        body.rotation.set(0, Math.atan2(you.x - spot.x, you.z - spot.z), visitor.lean + party * Math.sin(beat) * 0.3 + hello * Math.sin(visitor.clock * 9) * 0.08);
        body.position.y = HEIGHT + Math.sin(visitor.clock * 1.7) * 0.025 + party * Math.abs(Math.sin(beat)) * 0.13;
        hand.visible = hello > 0; hand.scale.setScalar(Math.max(0.001, hello)); hand.rotation.z = Math.sin(visitor.clock * 11) * 0.42;
        // Nobody stands inside your eyes.
        root.visible = away > 0.7;
        const near = depth(spot), size = Math.min(Math.max(0.62, near * 0.155), near * 0.3);
        tag.sprite.visible = root.visible; tag.sprite.position.set(spot.x, (body.position.y + RADIUS + 0.06) * root.scale.y, spot.z); tag.sprite.scale.set(size, size * tag.ratio, 1);
        const shown = Math.min(1, visitor.spoke * 3);
        bubble.sprite.visible = root.visible && shown > 0; bubble.sprite.material.opacity = shown;
        bubble.sprite.position.set(spot.x, tag.sprite.position.y + 0.02 + size * tag.ratio, spot.z); bubble.sprite.scale.set(size * 1.7, size * 1.7 * bubble.ratio, 1);
      }
      for (const voice of team.values()) {
        const { bubble: { sprite, ratio }, spot } = voice, size = depth(spot) * (camera.aspect < 1 ? 0.31 : 0.36);
        voice.spoke = Math.max(0, voice.spoke - dt);
        const shown = Math.min(1, voice.spoke * 3);
        sprite.visible = shown > 0; sprite.material.opacity = shown;
        sprite.position.set(spot.x, 1.9, spot.z); sprite.scale.set(size, size * ratio, 1);
        // The words of someone at your shoulder are held at arm's length, or they would fill the screen.
        const ahead = -point.copy(sprite.position).applyMatrix4(camera.matrixWorldInverse).z;
        if (ahead > 0 && ahead < 0.3) sprite.position.addScaledVector(point.setFromMatrixColumn(camera.matrixWorld, 2), ahead - 0.3);
      }
      makeRoom(dt, camera);
    },
    dispose() {
      for (const { bubble: { sprite, map } } of team.values()) { sprite.removeFromParent(); map.dispose(); sprite.material.dispose(); }
      team.clear();
      for (const id of [...here.keys()]) leave(id);
      everyone.clear();
      for (const each of [crowd, pools]) { each.removeFromParent(); each.geometry.dispose(); (each.material as T.Material).dispose(); each.dispose(); }
      for (const shape of [disc, ring, flat]) shape.dispose();
      raised.dispose(); light.dispose();
    },
  };
}
