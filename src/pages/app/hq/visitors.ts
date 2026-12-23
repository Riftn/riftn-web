import * as T from 'three';
import { at, ease, surface, wrap } from './kit';
import { dances, person, type Move } from './people';

/** Where someone stands: across, along, which way they face, and whether they are on the move. */
export type Spot = [x: number, z: number, heading: number, moving: number, walking: number];
export type Visitor = { id: string; name: string; pose: Spot };
type Actor = ReturnType<typeof person>;

/** Everyone gets colours of their own, the same ones on every screen. */
function outfit(seed: number) {
  const hue = Math.round((seed * 137.508) % 360);
  return { coat: `hsl(${hue}, 62%, 52%)`, trim: `hsl(${hue}, 48%, 14%)`, glow: `hsl(${hue}, 100%, 82%)`, shoe: '#e8eefb' };
}
const number = (id: string) => [...id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 100003, 7);

/** A flat label that always faces you. */
function label(width: number, height: number) {
  const { ctx, map } = surface(width, height);
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  sprite.center.set(0.5, 0);
  return { ctx, map, sprite, ratio: height / width };
}

/** Puts words into a speech bubble. */
function write(bubble: ReturnType<typeof label>, text: string) {
  const { ctx: g, map, sprite } = bubble;
  g.clearRect(0, 0, 720, 260);
  g.font = '600 44px Manrope,system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = wrap(g, text, 620, 4), tall = lines.length * 54 + 34, wide = Math.max(...lines.map(line => g.measureText(line).width)) + 64, top = 246 - tall;
  g.fillStyle = '#f4f9ff'; g.beginPath(); g.roundRect(360 - wide / 2, top, wide, tall, 30); g.fill();
  g.beginPath(); g.moveTo(344, 244); g.lineTo(376, 244); g.lineTo(360, 260); g.fill();
  g.fillStyle = '#0a1530'; lines.forEach((line, i) => g.fillText(line, 360, top + 46 + i * 54));
  map.needsUpdate = true; sprite.visible = true;
}

/** The other people in HQ: a robot each, with their name over it and what they say. */
export function visitors(scene: T.Scene, compact: boolean) {
  const signs = new T.Scene();
  const here = new Map<string, ReturnType<typeof arrive>>();
  /** The team's own speech, one bubble each. */
  const team = new Map<number, { bubble: ReturnType<typeof label>; spot: T.Vector3; spoke: number }>();

  function arrive({ id, name, pose }: Visitor) {
    const seed = number(id), look = outfit(seed);
    const actor: Actor = person(look, seed % 100);
    actor.root.position.set(pose[0], 0, pose[1]); actor.root.rotation.y = pose[2];
    if (compact) actor.root.traverse(part => { part.castShadow = false; });
    const tag = label(512, 96), bubble = label(720, 260);
    const g = tag.ctx;
    g.font = '700 46px Manrope,system-ui';
    const [text] = wrap(g, name, 420, 1), room = g.measureText(text).width + 56;
    g.fillStyle = '#071226d9'; g.beginPath(); g.roundRect(256 - room / 2, 8, room, 78, 39); g.fill();
    g.strokeStyle = look.glow; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 49);
    tag.map.needsUpdate = true; bubble.sprite.visible = false;
    scene.add(actor.root); signs.add(tag.sprite, bubble.sprite);
    return { actor, tag, bubble, goal: pose, clock: seed % 50, spoke: 0, dance: 0, wave: 0, move: dances[seed % dances.length] as Move, grown: 0 };
  }
  function leave(id: string) {
    const visitor = here.get(id);
    if (!visitor) return;
    here.delete(id);
    const { actor, tag, bubble } = visitor;
    actor.root.removeFromParent();
    actor.root.traverse(part => {
      if (!(part instanceof T.SkinnedMesh)) return;
      part.geometry.dispose(); part.material.dispose(); part.skeleton.dispose();
    });
    for (const { sprite, map } of [tag, bubble]) { sprite.removeFromParent(); map.dispose(); sprite.material.dispose(); }
  }

  return {
    /** Names and speech, drawn on top of the finished picture so they stay easy to read. */
    signs,
    /** Everyone who is here now. Anyone missing from the list has left. */
    all(list: Visitor[]) {
      for (const id of [...here.keys()]) if (!list.some(visitor => visitor.id === id)) leave(id);
      for (const visitor of list) if (!here.has(visitor.id)) here.set(visitor.id, arrive(visitor));
    },
    move(id: string, pose: Spot) { const visitor = here.get(id); if (visitor) visitor.goal = pose; },
    say(id: string, text: string) {
      const visitor = here.get(id);
      if (!visitor) return;
write(visitor.bubble, text); visitor.spoke = 7;
    },
    /** One of the team says something, from wherever they are now. */
    words(who: number, spot: T.Vector3, text: string, seconds: number) {
      let voice = team.get(who);
      if (!voice) { voice = { bubble: label(720, 260), spot, spoke: 0 }; signs.add(voice.bubble.sprite); team.set(who, voice); }
      write(voice.bubble, text); voice.spoke = seconds;
    },
    emote(id: string, kind: string) {
      const visitor = here.get(id);
      if (!visitor) return;
      if (kind === 'dance') visitor.dance = 9;
      else visitor.wave = 2.4;
      return visitor.actor.root.position;
    },
    dance(seconds: number) { for (const visitor of here.values()) visitor.dance = seconds; },
    step(dt: number, camera: T.PerspectiveCamera) {
      const you = camera.position;
      for (const visitor of here.values()) {
        const { actor: { root, act }, tag, bubble, goal } = visitor, spot = root.position;
        const gapX = goal[0] - spot.x, gapZ = goal[1] - spot.z, gap = Math.hypot(gapX, gapZ), before = at().copy(spot);
        // Close the distance smoothly, or step straight there after a long jump.
        const pull = gap > 5 ? 1 : ease(8, dt);
        spot.x += gapX * pull; spot.z += gapZ * pull;
        const pace = before.distanceTo(spot) / Math.max(dt, 0.001), walking = pace > 0.25 && gap < 5;
        const turn = goal[2] - root.rotation.y;
        root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(10, dt);
        visitor.grown += (1 - visitor.grown) * ease(6, dt); root.scale.setScalar(visitor.grown);
        visitor.dance = Math.max(0, visitor.dance - dt); visitor.wave = Math.max(0, visitor.wave - dt); visitor.spoke = Math.max(0, visitor.spoke - dt);
        // Legs keep up with how fast they are really going.
        visitor.clock += dt * (walking ? T.MathUtils.clamp(pace / 1.5, 0.6, 1.9) : 1);
        act({ time: visitor.clock, dt, move: walking ? 'walk' : visitor.dance > 0 ? visitor.move : undefined, rest: true, typing: false, groove: 0.5, wave: visitor.wave > 0 && !walking, turn: 0 });
        const away = Math.hypot(you.x - spot.x, you.z - spot.z);
        // Nobody stands inside your eyes.
        root.visible = away > 0.55;
        const size = Math.max(0.62, away * 0.155);
        tag.sprite.visible = root.visible; tag.sprite.position.set(spot.x, 1.93 * visitor.grown, spot.z); tag.sprite.scale.set(size, size * tag.ratio, 1);
        const shown = Math.min(1, visitor.spoke * 3);
        bubble.sprite.visible = root.visible && shown > 0; bubble.sprite.material.opacity = shown;
        bubble.sprite.position.set(spot.x, 1.95 + size * tag.ratio, spot.z); bubble.sprite.scale.set(size * 1.7, size * 1.7 * bubble.ratio, 1);
      }
      for (const voice of team.values()) {
        const { bubble: { sprite, ratio }, spot } = voice, size = Math.max(0.8, Math.hypot(you.x - spot.x, you.z - spot.z) * (camera.aspect < 1 ? 0.31 : 0.36));
        voice.spoke = Math.max(0, voice.spoke - dt);
        const shown = Math.min(1, voice.spoke * 3);
        sprite.visible = shown > 0; sprite.material.opacity = shown;
        sprite.position.set(spot.x, 1.9, spot.z); sprite.scale.set(size, size * ratio, 1);
      }
    },
    dispose() {
      for (const { bubble: { sprite, map } } of team.values()) { sprite.removeFromParent(); map.dispose(); sprite.material.dispose(); }
      team.clear();
      for (const id of [...here.keys()]) leave(id);
    },
  };
}
