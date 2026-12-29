/** The lit signs on the roofs. Each is a drawing in public/arcade/signs (tools/arcade-signs) that is built here in metal and light. */
import * as THREE from 'three';
import type { Tint } from './paint';

type Point = [number, number];
interface Part { rings: Point[][]; top: Tint; foot: Tint; z: number; deep: number; lamp: number; stir: number; beat: number }

const rgb = (hex: string): Tint => {
  const long = hex.length === 4 ? hex.replace(/[\da-f]/gi, '$&$&') : hex;
  return [1, 3, 5].map((at) => parseInt(long.slice(at, at + 2), 16)) as unknown as Tint;
};

/** The parts of a drawing, back to front. Null when there is no sign in it. */
export function readSign(svg: string): { width: number; height: number; parts: Part[] } | null {
  const [, , width, height] = svg.match(/viewBox="([^"]+)"/)?.[1].split(' ').map(Number) ?? [];
  const parts = [...svg.matchAll(/<path d="([^"]+)"[^>]*data-look="([^"]+)"/g)].map(([, d, look]): Part => {
    const [top, foot, ...rest] = look.split(' '), [z, deep, lamp, stir, beat] = rest.map(Number);
    return { rings: d.split('Z').filter(Boolean).map((ring) => ring.slice(1).split('L').map((one) => one.split(' ').map(Number) as Point)), top: rgb(top), foot: rgb(foot), z, deep, lamp, stir, beat };
  });
  return parts.length && width > 0 && height > 0 ? { width, height, parts } : null;
}
type Drawing = NonNullable<ReturnType<typeof readSign>>;

const area = (ring: Point[]) => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0) / 2;
const inside = ([x, y]: Point, ring: Point[]) => {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) is = !is;
  }
  return is;
};

/** Metres across and up that a sign may take. */
const ROOM = { width: 9.6, height: 2.7 };
const fitting = ({ width, height }: Drawing) => Math.min(ROOM.width / width, ROOM.height / height);

/** Every part with its own depth, its foot at 0. Standing on two legs. */
function build(drawing: Drawing, into: THREE.BufferGeometry) {
  const k = fitting(drawing), at: number[] = [], paint: number[] = [], look: number[] = [];
  const point = (x: number, y: number, z: number, colour: readonly number[], part: { lamp: number; stir: number; beat: number }) => {
    at.push(x * k, -y * k, z * k);
    paint.push(...colour);
    look.push(part.lamp, part.stir, part.beat);
  };
  for (const part of drawing.parts) {
    const ys = part.rings.flat().map(([, y]) => y), high = Math.min(...ys), tall = Math.max(...ys) - high || 1;
    const colour = (y: number, light: number) => part.top.map((one, i) => (one + (part.foot[i] - one) * (y - high) / tall) * light);
    const front = part.z + part.deep, solid = part.rings.filter((ring) => area(ring) > 0), holes = part.rings.filter((ring) => area(ring) <= 0);
    for (const ring of solid) {
      const own = holes.filter((hole) => inside(hole[0], ring) && !solid.some((other) => other !== ring && area(other) < area(ring) && inside(hole[0], other)));
      const all = [ring, ...own].flat();
      const vectors = (one: Point[]) => one.map(([x, y]) => new THREE.Vector2(x, y));
      // Up is down in a drawing, so the corners go round the other way.
      for (const corners of THREE.ShapeUtils.triangulateShape(vectors(ring), own.map(vectors))) for (const i of [corners[0], corners[2], corners[1]]) point(all[i][0], all[i][1], front, colour(all[i][1], 1), part);
    }
    // The sides: coloured where light comes through, metal catching a little of the night where not.
    for (const ring of part.rings) for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], long = Math.hypot(bx - ax, by - ay) || 1, facing = (bx - ax) / long;
      const light = part.lamp ? 0.42 + 0.12 * facing : 0.9 + 0.7 * facing, a = colour(ay, light), b = colour(by, light);
      point(ax, ay, part.z, a, part); point(ax, ay, front, a, part); point(bx, by, front, b, part);
      point(ax, ay, part.z, a, part); point(bx, by, front, b, part); point(bx, by, part.z, b, part);
    }
  }
  const iron = [22, 24, 32], still = { lamp: 0, stir: 0, beat: 0 }, reach = drawing.width * 0.3;
  for (const [l, r, t, b] of [[-reach - 5, -reach + 5, -60 / k / 100, 40 / k / 100], [reach - 5, reach + 5, -60 / k / 100, 40 / k / 100], [-reach, reach, -34 / k / 100, -24 / k / 100]]) {
    for (const [x, y] of [[l, b], [r, b], [r, t], [l, b], [r, t], [l, t]]) point(x, y, -2, iron, still);
  }
  into.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  into.setAttribute('paint', new THREE.BufferAttribute(Uint8Array.from(paint, (one) => Math.max(0, Math.min(255, one))), 3, true));
  into.setAttribute('look', new THREE.Float32BufferAttribute(look, 3));
  into.computeBoundingSphere();
}

const EDGE = 1.5;
/** The light round the sign, blurred, and the colour it mostly has. */
function haze(drawing: Drawing, canvas: HTMLCanvasElement): Tint {
  const { parts } = drawing, k = fitting(drawing), p = 512 / (ROOM.width + EDGE * 2), pen = canvas.getContext('2d')!;
  const sum = [0, 0, 0, 1e-6];
  for (const [blur, strength] of [[46, 0.5], [18, 0.5], [7, 0.4]]) for (const part of parts) {
    if (part.lamp < 0.6) continue;
    const mean = part.top.map((one, i) => (one + part.foot[i] * 2) / 3), size = part.rings.reduce((all, ring) => all + area(ring), 0);
    mean.forEach((one, i) => { sum[i] += one * size; });
    sum[3] += size;
    // Only the shadow is wanted, so the shape itself is drawn out of sight.
    pen.shadowColor = `rgba(${mean.map(Math.round).join()},${strength})`;
    pen.shadowBlur = blur;
    pen.shadowOffsetX = 4000;
    pen.fillStyle = '#000';
    pen.beginPath();
    for (const ring of part.rings) { ring.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo'](256 - 4000 + x * k * p, canvas.height - EDGE * p + y * k * p)); pen.closePath(); }
    pen.fill();
  }
  return sum.slice(0, 3).map((one) => Math.round(one / sum[3])) as unknown as Tint;
}

/** One lamp for all signs. */
export function signs(keep: <T extends { dispose: () => void }>(thing: T) => T, time: { value: number }) {
  const lit = keep(new THREE.ShaderMaterial({
    uniforms: { time },
    vertexShader: /* glsl */`
      attribute vec3 paint; attribute vec3 look; varying vec3 tone; varying float lamp; varying float far;
      uniform float time;
      float chance(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      void main() {
        float power = 1.;
        if (look.y > 2.5) power = .8 + .2 * sin(time * 1.9 + look.z * 6.283);
        else if (look.y > 1.5) { float p = fract(time * .8 - look.z); power = .42 + .7 * smoothstep(0., .12, p) * (1. - smoothstep(.3, .62, p)); }
        else if (look.y > .5) power = chance(floor(time * .9 + look.z * 17.)) > .93 && chance(floor(time * 19.)) > .5 ? .35 : 1.;
        lamp = look.x;
        tone = pow(paint, vec3(2.2)) * mix(1., power * look.x, step(.01, look.x));
        vec4 seen = modelViewMatrix * vec4(position, 1.);
        far = -seen.z;
        gl_Position = projectionMatrix * seen;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 tone; varying float lamp; varying float far;
      void main() {
        float fog = smoothstep(22., 78., far);
        gl_FragColor = vec4(mix(tone, vec3(.003, .0037, .0095), fog * (lamp > .01 ? .45 : 1.)), 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  return {
    /** An empty stand, filled once its drawing is in. Everything hangs on shapes and pictures, so its reflection fills too. */
    raise: () => {
      const shape = keep(new THREE.BufferGeometry()), air = document.createElement('canvas');
      air.width = 512; air.height = Math.round((ROOM.height + EDGE * 2) * 512 / (ROOM.width + EDGE * 2));
      const map = keep(new THREE.CanvasTexture(air));
      map.colorSpace = THREE.SRGBColorSpace;
      const group = new THREE.Group(), body = new THREE.Mesh(shape, lit);
      const glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(ROOM.width + EDGE * 2, ROOM.height + EDGE * 2)), keep(new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      glow.position.set(0, ROOM.height / 2, 0.115);
      body.raycast = glow.raycast = () => undefined;
      group.add(body, glow);
      return {
        group,
        /** Puts the sign up. Answers with the colour of its light, or null when there is none. */
        light: async (id: string): Promise<Tint | null> => {
          const svg = await fetch(`/arcade/signs/${id}.svg`).then((answer) => answer.ok ? answer.text() : '', () => '');
          const drawing = readSign(svg);
          if (!drawing) return null;
          build(drawing, shape);
          const tint = haze(drawing, air);
          map.needsUpdate = true;
          return tint;
        },
      };
    },
  };
}
