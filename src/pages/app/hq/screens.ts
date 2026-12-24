import * as T from 'three';
import { surface, wrap } from './kit';

/** `title` names the desk, `job` is what it is working on right now. */
export type Screen = { title: string; count?: string; busy: boolean; job: string; note?: string; alert?: boolean };
/** Lines somebody really wrote, and the file they are in. */
export type Snippet = { file: string; lines: string[] };

/** How far the big screen turns towards whoever sits at the desk. */
export const turned = 0.24;

const wide = 896, tall = 460, first = 156, step = 27, rows = 11, columns = 66;
const ink = { word: '#c6a8ff', plain: '#e3e9f3', quiet: '#7f8ba0', text: '#ffc98f' };
const words = /^(import|export|from|const|let|return|if|else|for|of|in|function|async|await|type|interface|switch|case|default|new|null|true|false|undefined|void|typeof|class|extends|val|var|fun|when|override|private|suspend|object|data)$/;

/** Cuts a line of code into pieces, each with its own shade. */
export function shade(line: string): [string, string][] {
  if (/^\s*(\/\/|\/?\*|\{\/\*)/.test(line)) return [[line, ink.quiet]];
  return (line.match(/\/\/.*$|'[^']*'?|"[^"]*"?|`[^`]*`?|[A-Za-z_$][\w$]*|\s+|[^\sA-Za-z_$'"`]+?/g) ?? []).map((part): [string, string] =>
    [part, part.startsWith('//') ? ink.quiet : /^['"`]/.test(part) ? ink.text : words.test(part) ? ink.word : ink.plain]);
}

/** Types through the pieces one after the other, for ever. */
export function typist(pieces: Snippet[]) {
  let piece = 0, line = 0, letter = 0, wait = 0, finished = false, shown: { number: number; text: string }[] = [];
  return {
    /** Moves on by `seconds`, and tells whether anything new was typed. */
    type(seconds: number) {
      const now = pieces[piece];
      if (!now) return false;
      if ((wait -= seconds) > 0) return false;
      if (finished) { finished = false; piece = (piece + 1) % pieces.length; line = letter = wait = 0; shown = []; return true; }
      const full = (now.lines[line] ?? '').slice(0, columns), start = full.search(/\S|$/);
      if (letter < start) letter = start;
      letter += Math.max(1, Math.round((seconds + Math.max(0, -wait)) * 26)); wait = 0;
      if (letter >= full.length) {
        shown = [...shown, { number: line + 1, text: full }].slice(1 - rows);
        letter = 0; line++;
        wait = /^\s*$/.test(full) ? 0.05 : 0.22;
        // A finished piece stays up for a moment before the next one starts.
        if (line >= now.lines.length) { finished = true; wait = 2.5; }
      }
      return true;
    },
    page() {
      const now = pieces[piece];
      return now ? { file: now.file, done: shown, number: line + 1, now: (now.lines[line] ?? '').slice(0, Math.min(letter, columns)) } : undefined;
    },
  };
}

/**
 * Glass that reads the right way round from both sides: each side has its own face, and a face is never seen from behind.
 * The big pane is for visitors. The small one stands in front of the keyboard, turned to the one who types.
 */
export function deskScreen(scene: T.Scene, { x, z }: { x: number; z: number }, seat: number, compact: boolean) {
  const scale = compact ? 0.75 : 1, page = surface(wide * scale, tall * scale), sign = surface(768, 394);
  // Dark glass that nothing shows through, so two screens in a line never mix their words.
  const faces = (map: T.Texture, w: number) => {
    const material = new T.MeshBasicMaterial({ map }), shape = new T.PlaneGeometry(w, w * tall / wide), pane = new T.Group();
    for (const side of [0, Math.PI]) {
      const face = new T.Mesh(shape, material);
      face.rotation.y = side; face.position.z = side ? -0.004 : 0.004; pane.add(face);
    }
    scene.add(pane);
    return { pane, material };
  };
  const big = faces(page.map, 1.36), far = faces(sign.map, 1.36), small = faces(page.map, 0.62);
  const spot = new T.Vector3(x + Math.sign(x) * 0.54, 1.38, z);
  big.pane.position.copy(spot); far.pane.position.copy(spot);
  big.pane.rotation.y = far.pane.rotation.y = Math.sign(x) * turned;
  small.pane.position.set(seat, 1.08, z + 0.02); small.pane.rotation.x = 0.24;
  let screen: Screen = { title: '', job: '', busy: false }, typing = typist([]), away = 0, since = 0, stale = true;

  /** From across the room: what they are on, and the same code in letters big enough to see. */
  function headline(now: ReturnType<typeof typing.page>) {
    const g = sign.ctx;
    g.fillStyle = screen.alert ? '#8f0f0a' : '#080d16'; g.fillRect(0, 0, 768, 394);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#fff';
    if (screen.alert || !now) {
      g.font = '800 92px Manrope,system-ui'; g.fillText(screen.title, 40, 128, 688);
      g.font = '700 60px Manrope,system-ui'; g.fillStyle = '#d9dee3'; wrap(g, screen.job, 688, 3).forEach((line, row) => g.fillText(line, 40, 216 + row * 68));
      sign.map.needsUpdate = true; return;
    }
    g.font = '800 46px Manrope,system-ui';
    const room = screen.count === undefined ? 700 : 672 - g.measureText(screen.count).width;
    g.fillText(screen.title, 34, 62, room);
    if (screen.count !== undefined) { g.textAlign = 'right'; g.fillText(screen.count, 734, 62); g.textAlign = 'left'; }
    g.fillStyle = '#ffffff2e'; g.fillRect(34, 84, 700, 2);
    g.font = '600 31px ui-monospace,Menlo,Consolas,monospace';
    const letter = g.measureText('0').width, all = [...now.done.slice(-6), { number: now.number, text: now.now }], indent = Math.min(...all.filter(({ text }) => text.trim()).map(({ text }) => text.search(/\S/)));
    all.forEach(({ text }, row) => {
      const y = 128 + row * 41;
      let at = 34;
      for (const [part, tone] of shade(text.slice(Number.isFinite(indent) ? indent : 0, (Number.isFinite(indent) ? indent : 0) + 37))) { g.fillStyle = tone; g.fillText(part, at, y); at += part.length * letter; }
      if (row === all.length - 1) { g.fillStyle = '#fff'; g.fillRect(at + 3, y - 26, 15, 32); }
    });
    sign.map.needsUpdate = true;
  }

  function draw() {
    const g = page.ctx, now = typing.page();
    headline(now);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, wide, tall);
    g.fillStyle = screen.alert ? '#1c0507' : '#080d16'; g.fillRect(0, 0, wide, tall);
    if (screen.alert) { g.fillStyle = '#b3130d'; g.fillRect(0, 0, wide, 112); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.font = '700 34px Manrope,system-ui'; g.fillStyle = '#fff';
    g.fillText(wrap(g, screen.job || screen.title, wide - 76, 1)[0], 38, 58);
    g.font = '600 22px Manrope,system-ui'; g.fillStyle = screen.alert ? '#ffd9d4' : '#a9b6cc';
    g.fillText([screen.title, screen.note].filter(Boolean).join('  ·  '), 38, 94);
    if (now) { g.textAlign = 'right'; g.font = '500 20px ui-monospace,Menlo,Consolas,monospace'; g.fillStyle = screen.alert ? '#ffd9d4' : ink.quiet; g.fillText(now.file, wide - 38, 94); g.textAlign = 'left'; }
    g.fillStyle = '#ffffff2e'; g.fillRect(38, 114, wide - 76, 2);
    if (!now) return void (page.map.needsUpdate = true);
    g.font = '500 20px ui-monospace,Menlo,Consolas,monospace';
    const letter = g.measureText('0').width;
    [...now.done, { number: now.number, text: now.now }].forEach(({ number, text }, row, all) => {
      const y = first + row * step, last = row === all.length - 1;
      if (last) { g.fillStyle = '#ffffff12'; g.fillRect(24, y - 20, wide - 48, step); }
      g.fillStyle = ink.quiet; g.textAlign = 'right'; g.fillText(String(number), 66, y); g.textAlign = 'left';
      let at = 86;
      for (const [part, tone] of shade(text)) { g.fillStyle = tone; g.fillText(part, at, y); at += part.length * letter; }
      if (last) { g.fillStyle = '#fff'; g.fillRect(at + 2, y - 17, 10, 21); }
    });
    page.map.needsUpdate = true;
  }

  return {
    show(next: Screen) {
      screen = next; stale = true;
    },
    load(pieces: Snippet[]) { typing = typist(pieces); stale = true; },
    step(dt: number, eye: T.Vector3, seated: boolean, still: boolean) {
      const gap = spot.distanceTo(eye), wants = gap > (away > 0.5 ? 4.7 : 5.1);
      away = still ? Number(wants) : T.MathUtils.clamp(away + (wants ? dt : -dt) / 0.35, 0, 1);
      // From across the room a screen shows its headline, big enough to read. One face goes dark, then the other lights up.
      far.material.color.setScalar(Math.max(0, away * 2 - 1)); big.material.color.setScalar(Math.max(0, 1 - away * 2));
      far.pane.visible = away > 0.5; big.pane.visible = away <= 0.5;
      // Close by you see every letter land. Further off, fewer pictures are enough.
      since += dt;
      const pace = gap < 3.6 ? (compact ? 0.12 : 0.07) : gap < 6 ? 0.35 : 1.4;
      if (since < pace) return;
      if ((seated && typing.type(since)) || stale) { draw(); stale = false; }
      since = 0;
    },
    dispose() { page.map.dispose(); sign.map.dispose(); },
  };
}
