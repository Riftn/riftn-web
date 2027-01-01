import * as T from 'three';
import { haze } from './light';
import { tossing, TOSS } from './routines';

type Three = [x: number, y: number, z: number];
/** What goes round: so many of it, from when to when in his round, and whether it is a ball, a club or a torch. */
export type Turn = { many: 3 | 5; from: number; to: number; what: 'balls' | 'clubs' | 'fire' };
const PULL = 9.8;

/**
 * Where one of them is, so many seconds into the turn, or null while it is not
 * in the air or in a hand yet. A hand throws every `TOSS` seconds, left and
 * right in turn, and has what it caught for just as long before it throws again.
 */
export function flying(i: number, { many, from, to }: Pick<Turn, 'many' | 'from' | 'to'>, now: number): { at: Three; spin: number } | null {
  const t = now - from, long = to - from, round = many * TOSS, throws = Math.floor((t / TOSS - i) / many) * many + i, since = t - throws * TOSS, air = round - TOSS;
  const palm = (n: number, at: number): Three => { const [x, y, z] = tossing(at, n % 2 === 0); return [x, y + 0.085, z + 0.09]; };
  if (throws < 0 || throws * TOSS > long) { const first = i * TOSS; return t > first - 0.35 && t <= first && throws < 0 ? { at: palm(i, t), spin: 0 } : null; }
  const a = palm(throws, throws * TOSS), b = palm(throws + 1, throws * TOSS + air);
  if (since < air) { const k = since / air; return { at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + PULL / 2 * since * (air - since), a[2] + (b[2] - a[2]) * k], spin: k }; }
  return (throws + many) * TOSS > long ? null : { at: palm(throws + 1, t), spin: 1 };
}

/** Balls, clubs and torches, and the flames on them. */
export function props() {
  const group = new T.Group(), spot = new T.Object3D(), hidden = new T.Matrix4().makeScale(0, 0, 0);
  const paint = (club: boolean) => new T.ShaderMaterial({
    vertexShader: 'varying vec3 vN, vAt, vOn; flat varying int vWhich; void main() { vOn = position; vWhich = gl_InstanceID; vec4 at = instanceMatrix * vec4(position, 1.); vAt = at.xyz; vN = mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: `varying vec3 vN, vAt, vOn; flat varying int vWhich; ${haze}
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), hue = vWhich == 0 ? vec3(.9, .04, .07) : vWhich == 1 ? vec3(.98, .6, .04) : vWhich == 2 ? vec3(.04, .55, .75) : vWhich == 3 ? vec3(.1, .62, .2) : vec3(.6, .1, .75);
        vec3 c = ${club ? 'vOn.y < -.06 ? vec3(.03) : abs(vOn.y - .1) < .035 || vOn.y > .27 ? vec3(.85) : hue' : 'abs(vOn.y) < .009 ? vec3(.9) : hue'};
        float lit = .5 + .35 * n.y + .15 * n.z, glint = pow(max(dot(reflect(-v, n), normalize(vec3(.3, .8, .5))), 0.), 20.);
        gl_FragColor = vec4(hazy(c * lit * vec3(1.05, .95, .85) + vec3(.9, .75, .5) * glint * .5, vAt), 1.);
      }`,
  });
  const balls = new T.InstancedMesh(new T.SphereGeometry(0.046, 16, 12), paint(false), 5);
  const clubs = new T.InstancedMesh(new T.LatheGeometry([[0, -0.2], [0.02, -0.195], [0.022, -0.18], [0.011, -0.165], [0.013, -0.05], [0.026, 0.04], [0.046, 0.13], [0.049, 0.19], [0.036, 0.27], [0.02, 0.305], [0, 0.31]].map(([r, y]) => new T.Vector2(r, y)), 14), paint(true), 3);
  for (const mesh of [balls, clubs]) { mesh.frustumCulled = false; mesh.visible = false; group.add(mesh); }
  return {
    group,
    /** turn: what he juggles right now, if anything. place: from where he stands to where that is in the square. */
    step(now: number, turn: Turn | null, place: (at: Three) => T.Vector3, face: number, mote: (p: T.Vector3, wide: number, r: number, g: number, b: number) => void) {
      balls.visible = turn?.what === 'balls'; clubs.visible = !!turn && !balls.visible; if (!turn) return;
      const mesh = balls.visible ? balls : clubs;
      for (let i = 0; i < mesh.count; i++) {
        const one = i < turn.many ? flying(i, turn, now) : null; if (!one) { mesh.setMatrixAt(i, hidden); continue; }
        // A club turns over twice on its way and lies forwards in the hand.
        spot.position.copy(place(one.at)); spot.rotation.set(1.15 - one.spin * Math.PI * 4, 0, 0); spot.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), face)); spot.updateMatrix(); mesh.setMatrixAt(i, spot.matrix);
        if (turn.what !== 'fire') continue;
        const tip = new T.Vector3(0, 0.3, 0).applyMatrix4(spot.matrix); mote(tip, 0.55, 0.5, 0.2, 0.04);
        for (let k = 0; k < 7; k++) { const life = (now * 2.6 + k / 7 + i * 0.3) % 1, was = flying(i, turn, now - life * 0.1)?.at, trail = was ? place(was).sub(spot.position).multiplyScalar(1.1) : new T.Vector3(); mote(trail.add(tip).add(new T.Vector3(Math.sin(k * 5 + now * 9) * 0.025, life * 0.2, Math.cos(k * 3 + now * 8) * 0.025)), 0.19 * (1 - life) + 0.03, 2.6 * (1 - life), (1.5 - 1.1 * life) * (1 - life), 0.3 * (1 - life)); }
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
