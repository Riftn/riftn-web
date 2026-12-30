// One set of lights per authored route. Golden runs keep their own reward in Gifts.
import { V3, lerp, smooth } from './gfx.js';

export function addTrail(pick, start, end, n, x, height) {
  const line = { size: n, count: 0 };
  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    pick.push({
      s: lerp(start, end, u), x: x(u, i), h: height(u, i), ph: i * .35,
      got: 0, line, prev: i ? pick[pick.length - 1] : null,
    });
  }
}

export function collectAcorn(G, a) {
  if (a.got) return;
  a.got = 1;
  G.nuts(a.gold ? 3 : 1);
  G.combo = (G.comboT > 0 ? G.combo : 0) + 1;
  G.comboT = .9;
  const point = G.S.at(a.s, a.x, a.h);
  G.puffs.burst(point, a.gold ? 12 : 7, 3.4, a.gold ? .17 : .12, .45, 2, [0, 0, 0], 1, .1);

  // The magnet can pull them in out of order. Count distinct pickups in this life.
  const line = a.line;
  if (line && line.size >= 3) {
    if (line.attempt !== G.trailAttempt) {
      line.attempt = G.trailAttempt;
      line.count = 0;
    }
    if (++line.count === line.size) {
      G.link(1);
      G.sfx('bell', .55, 1.25);
      G.trailTime = G.t;
      return;
    }
  }
  G.sfx('acorn', .5, Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, G.combo - 1)] / 12));
}

export function resetTrails(G) {
  G.trailAttempt = (G.trailAttempt || 0) + 1;
  G.trailTime = -1;
  G.combo = G.comboT = 0;
}

const bead = new V3();

// A short string of moving lights traces the actual arc between neighbours.
// Use the game's existing glow batch and only the spare slots in its light rig.
export function lightTrail(G, a, point, lights) {
  const d = a.s - G.pl.s;
  if (d < 0 || d > 45) return;
  const f = smooth(0, 4, d) * (1 - smooth(30, 45, d));
  const pulse = .5 + .5 * Math.cos(G.t * 4 - a.ph * 2.8);
  const last = a.line && a.line.attempt === G.trailAttempt && a.line.count === a.line.size - 1;
  const hot = last || a.gold;
  if (d < 22 && lights.length < 3) {
    const k = f * (1 - smooth(14, 22, d)) * (hot ? 1.6 : 1) * (.85 + .15 * pulse);
    lights.push({ p: point, r: 1.45, c: [.095 * k, .042 * k, .009 * k] });
  }
  if (hot) {
    bead.copy(point);
    bead.z += a.gold ? .85 : .65;
    G.glow.add(bead, .42 + pulse * .18, [2.4 * f, 1.55 * f, .55 * f], 2);
  }

  const b = a.prev;
  if (!b?.point || b.got || a.o || b.o || a.s - b.s > 10 || b.s < G.pl.s + (G.scr ? 9 : 0)) return;
  const n = G.phone ? 3 : 5;
  for (let i = 1; i <= n; i++) {
    const u = i / (n + 1);
    const wave = .5 + .5 * Math.cos(G.t * 4 - (a.ph + (u - 1) * .35) * 2.8);
    bead.lerpVectors(b.point, point, u);
    bead.z -= .13 * Math.sin(u * Math.PI);
    const k = f * (.22 + .65 * wave);
    G.glow.add(bead, .11 + .09 * wave, [k, .56 * k, .16 * k], 1);
  }
}

// On a clean sweep, two arcs of starlight curl out from her paws and drift back.
export function celebrateTrail(G) {
  const age = G.t - G.trailTime;
  if (age >= .85 || G.mode !== 'play') return;
  const p = G.pl;
  for (let i = 0; i < 10; i++) {
    const t = (age - i * .024) / .62;
    if (t <= 0 || t >= 1) continue;
    const arc = Math.sin(t * Math.PI), k = arc * (1 - i / 12);
    for (let side = -1; side <= 1; side += 2) {
      G.S.at(p.s + 1 - t * 4, p.x + side * (.55 + 1.45 * arc), p.h + .35 + 2.15 * t, bead);
      G.glow.add(bead, i ? .24 : .55, [2.8 * k, 1.5 * k, .35 * k], i ? 1 : 2);
    }
  }
}
