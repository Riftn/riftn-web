import * as T from 'three';
import { annex } from './floor';
import { airy, ease, surface, wrap } from './kit';

export type Line = { id: string; text: string; note: string; color: string };
export type Section = { name: string; count: string; lines: Line[]; idle: string };

/** The pages are drawn at this size, then made larger. */
const pages = { width: 8.4, height: 3.3 }, size = 1.66;
/** The glass at the back of the room. Four columns of thirteen show at once: fifty pieces of work and room to spare. */
export const glass = { width: pages.width * size, height: pages.height * size, y: 3.12, z: -8.75 - annex, size };
/** The glass curves round you: this far forward, for the square of the distance from the glass.y. */
const bend = 0.042;
const rows = 13, columnWidth = 2.1, shown = pages.width / columnWidth, wide = 672, tall = 1056;
const head = 132, rowTall = (tall - head - 18) / rows;

export function workWall(scene: T.Scene, behind: T.Object3D[], compact: boolean) {
  // Whatever stands behind the glass is drawn small, then blurred by the glass itself.
  const view = new T.WebGLRenderTarget(compact ? 256 : 448, compact ? 256 : 280, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const eye = new T.PerspectiveCamera();
  eye.layers.set(1);
  behind.forEach(object => object.traverse(o => o.layers.enable(1)));
  const uniforms = { view: { value: view.texture }, size: { value: new T.Vector2(pages.width, pages.height) }, time: { value: 0 }, slide: { value: 0 }, far: { value: 0 } };
  const curved = new T.PlaneGeometry(pages.width, pages.height, 48, 1), spots = curved.attributes.position;
  for (let i = 0; i < spots.count; i++) spots.setZ(i, bend * (spots.getX(i) * size) ** 2 / size);
  const pane = new T.Mesh(curved, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 spot; varying vec4 seen; varying vec3 world; void main() { spot = position.xy; world = (modelMatrix * vec4(position, 1.)).xyz; seen = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = seen; }',
    fragmentShader: `uniform sampler2D view; uniform vec2 size; uniform float time, slide, far; varying vec2 spot; varying vec4 seen; varying vec3 world;
      float box(vec2 p) { vec2 q = abs(p) - size * .5 + .2; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .2; }
      vec3 blurred(vec2 uv, float spread) {
        vec3 sum = vec3(0.);
        for (int i = 0; i < 14; i++) { float k = float(i), r = sqrt((k + .5) / 14.) * spread; sum += min(texture2D(view, uv + vec2(cos(k * 2.4), sin(k * 2.4)) * r, 2.2).rgb, vec3(1.6)); }
        return sum / 14.;
      }
      void main() {
        float d = box(spot);
        if (d > 0.) discard;
        // A thick rounded edge bends what is behind it, a little more for red than for blue.
        vec2 out2 = normalize(vec2(box(spot + vec2(.01, 0.)) - d, box(spot + vec2(0., .01)) - d) + 1e-5);
        float edge = smoothstep(-.3, 0., d), bend = edge * edge * .07;
        vec2 uv = seen.xy / seen.w * .5 + .5;
        uv += vec2(sin(spot.y * 2.3 + time * .35), cos(spot.x * 1.9 - time * .28)) * .0035;
        vec3 back = vec3(blurred(uv - out2 * bend * 1.25, .034).r, blurred(uv - out2 * bend, .034).g, blurred(uv - out2 * bend * .75, .034).b);
        vec3 ray = normalize(cameraPosition - world);
        float glance = pow(1. - abs(ray.z), 2.);
        vec3 film = .5 + .5 * cos(6.283 * (vec3(0., .33, .62) + spot.x * .09 + spot.y * .16 + ray.x * .7 + time * .025 + slide * .06));
        // Strong light behind the glass is softened, so the words stay readable in front of it.
        vec3 c = back * mix(.42, .24, far) / (1. + dot(back, vec3(.5, .9, .6)) * 1.9) + vec3(.008, .013, .036);
        c += film * (mix(.022, .01, far) + glance * .1 + edge * .1);
        c += vec3(.5, .8, 1.) * .05 * smoothstep(.25, 0., abs(fract((spot.x + spot.y * .55) * .11 - time * .03) - .5));
        // Fine lines only while they are wide enough to draw cleanly.
        c += vec3(.3, .7, 1.) * .012 * smoothstep(1.6, .5, fwidth(spot.y) * 150.) * sin(spot.y * 150. - time * 2.);
        c += (film * .5 + vec3(.35, .75, 1.)) * (smoothstep(-.022, -.006, d) * 1.05 + smoothstep(-.16, 0., d) * .1);
        gl_FragColor = vec4(c, smoothstep(0., -.012, d));
      }`,
  }));
  pane.position.set(0, glass.y, glass.z); pane.scale.setScalar(size); pane.frustumCulled = false; pane.renderOrder = 2;
  const wall = new T.Group();
  scene.add(airy(pane), wall);
  wall.position.set(0, glass.y, glass.z + 0.03); wall.scale.setScalar(size);

  /** 0 shows the lists, 1 the headlines. One is gone before the other comes, so their words are never on top of each other. */
  const swap = { value: 0 };
  // Columns are reused as they slide out of view, so a long list costs no more than a short one.
  const shape = new T.PlaneGeometry(columnWidth, pages.height, 12, 1);
  const columns = Array.from({ length: shown + 2 }, () => {
    const { ctx, map } = surface(wide, tall);
    const mesh = new T.Mesh(shape, new T.ShaderMaterial({
      uniforms: { map: { value: map }, reach: { value: glass.width / 2 }, swap }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 at; varying float side; void main() { at = uv; vec4 p = modelMatrix * vec4(position, 1.); side = p.x; p.z += ' + bend + ' * p.x * p.x; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: 'uniform sampler2D map; uniform float reach, swap; varying vec2 at; varying float side; void main() { vec4 c = texture2D(map, at, -.6); gl_FragColor = vec4(c.rgb * 1.05, c.a * smoothstep(.45, 0., swap) * smoothstep(reach - .015, reach - .1, abs(side))); }',
    }));
    mesh.renderOrder = 3; wall.add(airy(mesh));
    return { ctx, map, mesh, key: '' };
  });

  // From across the room the lists are too small to read, so each app shows a big headline instead.
  const posters = Array.from({ length: shown }, (_, i) => {
    const { ctx, map } = surface(wide, tall);
    const mesh = new T.Mesh(shape, new T.ShaderMaterial({
      uniforms: { map: { value: map }, swap }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 at; void main() { at = uv; vec4 p = modelMatrix * vec4(position, 1.); p.z += ' + bend + ' * p.x * p.x; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: 'uniform sampler2D map; uniform float swap; varying vec2 at; void main() { vec4 c = texture2D(map, at, -.6); gl_FragColor = vec4(c.rgb * 1.1, c.a * smoothstep(.55, 1., swap)); }',
    }));
    mesh.position.x = (i - (shown - 1) / 2) * columnWidth; mesh.renderOrder = 3; wall.add(airy(mesh));
    return { g: ctx, map, mesh, key: '' };
  });
  function headline({ g, map }: typeof posters[number], { name, count, lines, idle }: Section, first: boolean) {
    const left = 46, room = wide - left - 34;
    g.clearRect(0, 0, wide, tall); g.textBaseline = 'alphabetic';
    if (!first) { g.fillStyle = '#ffffff30'; g.fillRect(4, 70, 3, tall - 140); }
    g.font = '800 148px Manrope,system-ui'; g.fillStyle = '#fff'; g.fillText(name, left, 186, room);
    g.font = '700 66px Manrope,system-ui'; g.fillStyle = '#5dffa8'; g.fillText(count, left, 286, room);
    let y = 350;
    g.font = '700 62px Manrope,system-ui';
    for (const { text, color } of lines.length ? lines.slice(0, 3) : [{ text: idle, color: '#8fb4ff' }]) {
      g.fillStyle = color; g.beginPath(); g.roundRect(left, y + 14, 12, 184, 6); g.fill();
      g.fillStyle = '#fff';
      wrap(g, text, room - 40, 3).forEach((line, row) => g.fillText(line, left + 40, y + 62 + row * 64));
      y += 230;
    }
    map.needsUpdate = true;
  }

  let sections: Section[] = [], strip: { section: number; page: number; pages: number }[] = [], version = 0, picked = '';
  /** `spot` is the column in the glass.y of the glass. */
  let spot = 0, goal = 0, speed = 0, held = false, rest = 0, span = shown, chosen = 0, settle = 0;
  const limits = () => { const room = Math.min(span, strip.length); return [(room - 1) / 2, strip.length - 1 - (room - 1) / 2]; };
  const clamp = (value: number) => T.MathUtils.clamp(value, ...limits() as [number, number]);
  const start = (section: number) => strip.findIndex(column => column.section === section);
  const snap = (value: number) => { const [low] = limits(); return clamp(Math.round(value - low) + low); };
  const leading = () => strip[Math.round(T.MathUtils.clamp(goal - limits()[0], 0, strip.length - 1))]?.section ?? 0;

  function draw(column: typeof columns[number], index: number) {
    const place = strip[index], g = column.ctx, key = place ? [index, version, picked].join() : '';
    column.mesh.visible = !!place;
    if (!place || column.key === key) return;
    column.key = key;
    const { name, count, lines, idle } = sections[place.section], left = 44, right = wide - 34;
    const fit = (text: string, room: number) => { if (g.measureText(text).width <= room) return text; while (text && g.measureText(text + '…').width > room) text = text.slice(0, -1); return text.trimEnd() + '…'; };
    g.clearRect(0, 0, wide, tall);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    if (!place.page) {
      g.font = '700 54px Manrope,system-ui'; g.fillStyle = '#fff'; g.fillText(name, left, 84);
      const end = left + g.measureText(name).width + 20;
      g.font = '600 25px Manrope,system-ui'; g.fillStyle = '#5dffa8'; g.fillText(fit(count, right - end), end, 82);
    } else {
      g.font = '600 27px Manrope,system-ui'; g.fillStyle = '#ffffff8c'; g.fillText(name + '  ' + (place.page + 1) + '/' + place.pages, left, 82);
    }
    g.fillStyle = '#ffffff2e'; g.fillRect(left, 110, right - left, 2);
    const mine = lines.slice(place.page * rows, (place.page + 1) * rows);
    if (!mine.length) { g.font = '500 28px Manrope,system-ui'; g.fillStyle = '#ffffffb0'; g.fillText(fit(idle, right - left), left, head + 48); }
    mine.forEach(({ id, text, note, color }, row) => {
      const y = head + row * rowTall, on = id === picked;
      g.fillStyle = on ? '#8fe9ff3d' : '#ffffff10'; g.beginPath(); g.roundRect(left - 10, y + 3, right - left + 20, rowTall - 7, 15); g.fill();
      if (on) { g.strokeStyle = '#a9f4ff'; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = color; g.beginPath(); g.arc(left + 12, y + rowTall / 2, 7, 0, 7); g.fill();
      g.font = '600 25px Manrope,system-ui'; g.fillStyle = '#fff'; g.fillText(fit(text, right - left - 42), left + 34, y + 31);
      g.font = '500 20px Manrope,system-ui'; g.fillStyle = color; g.fillText(fit(note, right - left - 42), left + 34, y + 56);
    });
    column.map.needsUpdate = true;
  }

  return {
    pane,
    section: () => chosen,
    /** Looks again at the same work, or at new work, without losing your place. */
    update(fresh: Section[]) {
      const first = !strip.length;
      sections = fresh; version++;
      posters.forEach((poster, i) => {
        const section = fresh[i], key = section ? JSON.stringify([section.name, section.count, section.idle, section.lines.slice(0, 3)]) : '';
        if (section && key !== poster.key) { poster.key = key; headline(poster, section, !i); }
      });
      strip = fresh.flatMap(({ lines }, section) => { const pages = Math.max(1, Math.ceil(lines.length / rows)); return Array.from({ length: pages }, (_, page) => ({ section, page, pages })); });
      if (first) spot = goal = limits()[0]; else goal = snap(goal);
    },
    /** How many columns fit on this screen, up close. */
    look(columnsInView: number) { span = columnsInView; goal = snap(Math.max(start(chosen), 0) + limits()[0]); },
    to(section: number) { chosen = section; rest = 0; goal = clamp(start(section) + limits()[0]); },
    nudge(amount: number) { rest = 0; goal = snap(goal + amount); chosen = leading(); },
    grab() { held = true; speed = 0; rest = 0; goal = spot; },
    drag(moved: number) { const metres = moved / size,  [low, high] = limits(); const over = goal < low || goal > high; goal = spot = goal - metres / columnWidth * (over ? 0.35 : 1); speed = -metres / columnWidth; rest = 0; },
    letGo() { held = false; goal = snap(goal + speed * 9); chosen = leading(); },
    wheel(amount: number) { rest = 0; goal = clamp(goal + amount); speed = 0; chosen = leading(); settle = 0.18; },
    /** The piece of work under a point on the glass. */
    find(point: T.Vector3) {
      const index = Math.round(spot + point.x / columnWidth / size), place = strip[index];
      const row = Math.floor(((glass.height / 2 - (point.y - glass.y)) / glass.height * tall - head) / rowTall);
      return place && row >= 0 && row < rows ? sections[place.section].lines[place.page * rows + row]?.id : undefined;
    },
    /** The app whose headline is at a point on the glass, while headlines show. */
    app(point: T.Vector3) { return swap.value > 0.5 ? T.MathUtils.clamp(Math.floor((point.x + glass.width / 2) / columnWidth / size), 0, shown - 1) : undefined; },
    pick(id: string) { picked = id; },
    step(dt: number, time: number, idle: boolean, away: number) {
      const far = T.MathUtils.smoothstep(away, 5.2, 7.4);
      uniforms.far.value = far;
      // Which of the two you get has some give, so standing on the line does not flip it back and forth.
      swap.value = T.MathUtils.clamp(swap.value + (away > (swap.value > 0.5 ? 6 : 6.6) ? dt : -dt) / 0.4, 0, 1);
      posters.forEach(({ mesh, key }) => { mesh.visible = swap.value > 0.55 && !!key; });
      if (!strip.length) return;
      if (settle > 0 && (settle -= dt) <= 0) goal = snap(goal);
      // Left alone, it moves on to the next app by itself.
      rest += dt;
      if (idle && rest > 9) { rest = 0; const [low, high] = limits(); chosen = goal >= high - 0.01 ? 0 : (leading() + 1) % sections.length; goal = goal >= high - 0.01 ? low : clamp(start(chosen) + low); }
      if (!held) spot += (goal - spot) * ease(7, dt);
      uniforms.time.value = time; uniforms.slide.value = spot;
      const from = Math.floor(spot - (columns.length - 1) / 2);
      for (let i = 0; i < columns.length; i++) {
        const index = from + i, column = columns[((index % columns.length) + columns.length) % columns.length];
        column.mesh.position.x = (index - spot) * columnWidth;
        draw(column, index);
        if (swap.value > 0.45 || Math.abs(column.mesh.position.x) > (pages.width + columnWidth) / 2) column.mesh.visible = false;
      }
    },
    /** Draws what is behind the glass, from where the visitor stands. */
    render(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
      eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      eye.matrixAutoUpdate = false; camera.updateMatrixWorld(); eye.matrix.copy(camera.matrixWorld); eye.matrixWorldNeedsUpdate = true;
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(view); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = shadows;
    },
    dispose() { view.dispose(); [...columns, ...posters].forEach(({ map }) => map.dispose()); },
  };
}
