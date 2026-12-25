"""Where everything in the square stands. The page keeps its own copy of the walkable ellipse in src/pages/square/ground.ts."""
import math
import numpy as np
from shapes import *

MIDDLE, RX, RZ = -15, 35, 30
HALL = -56.6  # how far away the front wall stands
FIELD = (-60, 60, -68, 28)  # west, east, far, near: what the baked light of the ground covers
CORNERS = [(-2.6, -6, 1.42), (15, -11, 1.05), (-18.5, -13, 1.05), (7, -26, 1), (-10.5, -29, 1), (27, -25, 1), (-31, -27, 1), (21, 5, .95)]
LAMPS = [(-7.6, 6.2), (8.8, 2.4), (-13.2, -4.5), (9.6, -17.2), (-5.2, -19.4), (20.5, -18.6), (-25, -19.5), (15.6, -34.4), (-20.6, -36), (28.6, -14), (-28.6, -8), (13.2, 9.4), (-6.4, -41.6), (6.4, -41.6), (-16.6, 7.6)]
ring = lambda f, a: (math.sin(a) * RX * f, MIDDLE + math.cos(a) * RZ * f)
before = lambda x, z, spare=0: abs(x) < 13.6 + spare and z < -38  # the paved way up to the stairs
LAMPS += [ring(1.07, a) for a in np.arange(16) / 16 * math.tau + .196 if not before(*ring(1.07, a), 1)]
BENCHES = [(*ring(1.075, a), a + math.pi) for a in np.arange(16) / 16 * math.tau + .02 if not before(*ring(1.07, a), 2)]
POTS = [(*ring(1.075, a + d), a) for a in np.arange(16) / 16 * math.tau + .02 for d in (-.05, .05) if not before(*ring(1.07, a), 3)]


def rise(x, z):
    """The lawn lifts towards the trees, and lies flat round the town hall."""
    out = np.hypot(x / RX, (z - MIDDLE) / RZ); s = lambda a, b, t: (lambda q: q * q * (3 - 2 * q))(np.clip((t - a) / (b - a), 0, 1))
    flat = 1 - (1 - s(15, 27, np.abs(x))) * s(34, 42, -z); wave = .28 * np.sin(x * .21 + 1) * np.sin(z * .17) + .16 * np.sin(x * .47 + z * .39)
    return (.16 + 1.5 * s(1.1, 1.9, out) + wave * s(1.08, 1.4, out)) * flat * (out > 1.035)


def trees(roll):
    out = []
    for f, many, size, near in ((1.2, 30, 1.2, 1), (1.42, 34, 1.4, 1), (1.72, 40, 1.8, 0), (2.1, 46, 2.3, 0)):
        for i in range(many):
            a = (i + (.5 if f > 1.3 else 0)) / many * math.tau + (roll() - .5) * .08; x, z = ring(f * (1 + (roll() - .5) * .06), a)
            if abs(x) < 30.5 and z < -44 and z > -78 or before(x, z, 3): continue
            out.append((round(x, 2), round(float(rise(np.array(x), np.array(z))), 2), round(z, 2), round(size * (.88 + roll() * .3), 3), round(roll() * 6.283, 2), near))
    # Bushes fill in under the far trees: the same crowns, sunk into the grass.
    for f, many, size in ((1.6, 46, .72), (1.9, 60, .95)):
        for i in range(many):
            a = i / many * math.tau + roll() * .1; x, z = ring(f * (1 + (roll() - .5) * .07), a); s = size * (.8 + roll() * .4)
            if not (abs(x) < 28 and z < -44): out.append((round(x, 2), round(float(rise(np.array(x), np.array(z))) - 3.3 * s, 2), round(z, 2), round(s, 3), round(roll() * 6.283, 2), 0))
    # A clipped row along the foot of each wing.
    for s in (-1, 1):
        for i in range(8):
            x, z, size = s * (16.3 + i * 1.28), HALL - 1.0 + (roll() - .5) * .15, .3 + roll() * .05; out.append((round(x, 2), round(float(rise(np.array(x), np.array(z))) - 3.3 * size, 2), round(z, 2), round(size, 3), round(roll() * 6.283, 2), 0))
    return out


def ground():
    """Paving out to the kerb, then lawn, as one skin. Returns points and triangles."""
    p, f = [(0, 0, MIDDLE)], []; m = 144; rings = [.5, 1.02, 1.05, *np.linspace(1.09, 2.0, 17), 2.25, 2.7]
    for q in rings:
        for i in range(m): x, z = ring(q, i / m * math.tau); p.append((x, float(rise(np.array(x), np.array(z))), z))
    for i in range(m): f.append((0, 1 + i, 1 + (i + 1) % m))
    for r in range(len(rings) - 1):
        for i in range(m): a, b = 1 + r * m + i, 1 + r * m + (i + 1) % m; f += [(a, a + m, b), (b, a + m, b + m)]
    return np.array(p, float), np.array(f)


def edges(k):
    """The kerb, broken where the way to the stairs goes through it."""
    k_ = [ring(1.03, a) for a in np.linspace(0, math.tau, 241)[:-1]]; run, runs = [], []
    for q in k_ + k_:
        if before(*q): 
            if len(run) > 1: runs.append(run)
            run = []
        else: run.append(q)
    best = max(runs, key=len); section = [(-.02, 0), (-.02, .2), (-.06, .24), (-.52, .24), (-.56, .1)]
    k.sweep(section, best, GRANITE, cell=.8)
    for s in (-1, 1):
        x = s * 13.4; line = [(x, HALL + 1.2), (x, -44.5)] if s > 0 else [(x, -44.5), (x, HALL + 1.2)]; k.sweep([(.24, 0), (.24, .2), (.2, .24), (-.2, .24), (-.24, .1)], line, GRANITE, cell=.8)
    for x, z in LAMPS: k.lathe([(.42, 0), (.42, .12), (.36, .18), (0, .18)], (x, 0 if np.hypot(x / RX, (z - MIDDLE) / RZ) < 1.03 else float(rise(np.array(x), np.array(z))), z), 16, GRANITE, smooth=False)
