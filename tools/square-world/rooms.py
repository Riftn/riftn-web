"""The inside of the town hall, in its own space: you come in through the doors at z = 0 and walk towards -z."""
import math
import numpy as np
from shapes import Kit, V, Y

WALL, PLASTER, MARBLE, DARK, CHECK, CARPET, GOLD, CLOTH, WALNUT, BULB, STRIP, LEATHER, PARQUET, IRON, LEAF, SCREEN, WARM, PANE, BLACK, EMBER, BOOKS = range(21)
SIDE, END, LAND, STEPS, TREAD, FOOT = 7.5, -24.0, 2.72, 16, .36, -14.9  # half the width of the hall, its far wall, and the great stairs
COLUMN, ROWS = 4.1, (-1.9, -5.5, -9.1, -12.7)
OUTER, FRONT, REAR = 14.1, -1.0, -13.6  # the two side rooms
DOORS = (-3.7, -10.9)
ROUND = 14.2; HEART = END - 1 - math.sqrt(ROUND ** 2 - 2.6 ** 2)  # the chamber, and where its middle is
TIERS, INNER, OUT, SPAN, WAYS = 5, 6.2, 11.4, 2.18, (-1.1, 0, 1.1)
STAGE = HEART - 8.1
TAU = math.tau


class Rooms(Kit):
    def arc(self, section, a0, a1, mat, seg, smooth=True, uv=None):
        """A moulding of (radius, height) corners swept round the middle of the chamber. Angle 0 looks back to the doors."""
        m = len(section); turns = np.linspace(a0, a1, seg + 1); p = [(math.sin(a) * r, y, HEART + math.cos(a) * r) for a in turns for r, y in section]
        along = np.cumsum([0] + [math.hypot(r1 - r0, y1 - y0) for (r0, y0), (r1, y1) in zip(section, section[1:])])
        w = uv or [(a * max(r, 3), d) for a in turns for (r, _), d in zip(section, along)]
        self.add(p, [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(seg) for j in range(m - 1)], mat, w, smooth)

    def ends(self, section, turns, mat):
        for a, way in turns:
            p = [(math.sin(a) * r, y, HEART + math.cos(a) * r) for r, y in section]; self.add(p, [tuple(range(len(p)))[::way]], mat)

    def ring(self, c, R, r, mat, seg=32, sides=5):
        p = [(c[0] + math.sin(i / seg * TAU) * (R + r * math.cos(j / sides * TAU)), c[1] + r * math.sin(j / sides * TAU), c[2] + math.cos(i / seg * TAU) * (R + r * math.cos(j / sides * TAU))) for i in range(seg) for j in range(sides)]
        self.add(p, [(i * sides + j, (i + 1) % seg * sides + j, (i + 1) % seg * sides + (j + 1) % sides, i * sides + (j + 1) % sides) for i in range(seg) for j in range(sides)], mat, None, True)

    def ball(self, c, r, mat, seg=10, rows=6): self.lathe([(r * math.sin(t), -r * math.cos(t)) for t in np.linspace(0, math.pi, rows + 1)], c, seg, mat)

    def rod(self, a, b, r, mat, sides=5):
        a, b = V(*a), V(*b); d = (b - a) / np.linalg.norm(b - a); u = np.cross(d, Y if abs(d[1]) < .9 else V(1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(d, u)
        self.add([q + (u * math.cos(i / sides * TAU) + w * math.sin(i / sides * TAU)) * r for q in (a, b) for i in range(sides)], [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)], mat, None, True)


def pillar(k, x, y, z, tall, r):
    """The columns of the front again, in polished stone with gold leaf on their heads."""
    flutes = 20; dent = lambda a: 1 - .06 * (round(a / TAU * flutes * 2) % 2); top = tall - 1.5 * r
    k.box((x, y + .1, z), (r * 2.9, .2, r * 2.9), MARBLE, 1.1, 'u')
    k.lathe([(r * 1.36, .2), (r * 1.42, .28), (r * 1.34, .35), (r * 1.18, .4), (r * 1.26, .49), (r * 1.04, .58)], (x, y, z), 20, MARBLE)
    k.lathe([(r * (1.02 - .16 * t ** 1.7), .58 + (top - .58) * t) for t in np.linspace(0, 1, 7)], (x, y, z), flutes * 2, PLASTER, dent, turn=0)
    k.lathe([(r * .9, top), (r * .98, top + .05), (r * .87, top + .1), (r * .9, top + .5 * r), (r * 1.18, top + 1.2 * r)], (x, y, z), 14, GOLD)
    for row, (h, out) in enumerate(((.62, 1.18), (1.08, 1.38))):
        for i in range(8):
            a = (i + row * .5) / 8 * TAU; c, s = math.cos(a), math.sin(a); wide = r * .31; p = []
            for t, q, w in ((0, .88, 1), (.55, 1.0, 1.1), (1, out + .08, .55), (.88, out + .17, .16)):
                for e in (-1, 1): p.append((x + s * q * r + c * e * wide * w, y + top + .08 + t * h * r, z + c * q * r - s * e * wide * w))
            k.add(p, [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(3)], GOLD)
    k.box((x, y + tall - r * .15, z), (r * 2.75, r * .3, r * 2.75), GOLD, 2, 't')


def sconce(k, x, y, z, lamps, power=34):
    k.lathe([(.02, 0), (.09, .1), (.12, .3), (0, .31)], (x, y, z), 9, GOLD); k.ball((x, y + .42, z), .12, BULB, 9, 5); lamps.append((x, y + .42, z, power, .13))


def chandelier(k, x, y, z, R, drop, lamps, power, arms=12):
    k.rod((x, y + 1.2, z), (x, y + drop, z), .03, GOLD, 4); k.lathe([(0, -.55), (.16, -.3), (.07, -.1), (.2, .3), (.05, .6), (.05, 1.2), (.12, 1.25), (0, 1.3)], (x, y, z), 9, GOLD)
    for r, up, many in ((R, 0, arms), (R * .58, .62, arms // 2 + 1)):
        k.ring((x, y + up, z), r, .03, GOLD, 30, 4)
        for i in range(many):
            a = (i + .5) / many * TAU; px, pz = x + math.sin(a) * r, z + math.cos(a) * r; k.lathe([(0, 0), (.055, .03), (.03, .1)], (px, y + up + .02, pz), 6, GOLD); k.ball((px, y + up + .2, pz), .1, BULB, 8, 5)
            if i % 2 == 0: k.rod((x, y + up + .32, z), (px, y + up, pz), .015, GOLD, 3)
    lamps += [(x, y - .25, z, power, .35), (x, y + 1, z, power * .45, .3)]


def plant(k, x, z, y=0, s=1.0, seed=1):
    k.lathe([(.16 * s, 0), (.26 * s, .36 * s), (.3 * s, .38 * s), (.3 * s, .46 * s), (.25 * s, .46 * s), (.24 * s, .4 * s), (0, .4 * s)], (x, y, z), 12, LEATHER)
    for i in range(26):
        a = i * 2.399 + seed; lean = .25 + .75 * ((i * 7 + seed * 3) % 11) / 11; long = (.95 - .35 * lean + .12 * (i % 3)) * s; c, sn = math.cos(a), math.sin(a); p = []
        for t, w in ((0, .012), (.35, .05), (.7, .075), (1, .004)):
            r = lean * t ** 1.5 * .62 * s; h = .4 * s + long * t * (1 - .35 * lean * t)
            for e in (-1, 1): p.append((x + sn * r + c * e * w * s, y + h, z + c * r - sn * e * w * s))
        k.add(p, [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(3)], LEAF, None, True)


def arch(k, frame, c, y, w, h, depth, mat=MARBLE, gold=False):
    r = w / 2; line = [(c + r, y)] + [(c + math.cos(t) * r, y + h - r + math.sin(t) * r) for t in np.linspace(0, math.pi, 19)] + [(c - r, y)]
    k.rim(line, [(0, -depth), (0, .06), (-.1, .11), (-.26, .1), (-.32, .03), (-.32, 0)], frame, mat)
    if gold: k.rim(line, [(-.11, .115), (-.14, .14), (-.17, .11)], frame, GOLD)


def nave(k, lamps):
    """The entrance hall."""
    H = 6.3; top = FOOT - STEPS * TREAD; W = 2.9; rise = LAND / STEPS
    k.patch((-SIDE, 0, 0), (2 * SIDE, 0, 0), (0, 0, FOOT - 5.8), CHECK, .5)
    def run(x0, x1, mat, h):
        k.patch((x0, h, -.02), (x1 - x0, 0, 0), (0, 0, FOOT + .02), mat, .6)
        for i in range(STEPS):
            y, z = i * rise, FOOT - i * TREAD + h; k.patch((x0, y, z), (x1 - x0, 0, 0), (0, rise + h, 0), mat, .9); k.patch((x0, y + rise + h, z), (x1 - x0, 0, 0), (0, 0, -TREAD), mat, .9)
        k.patch((x0, LAND + h, top + h), (x1 - x0, 0, 0), (0, 0, END - 1.4 - top), mat, .6)
    run(-1.15, 1.15, CARPET, .02)
    for s in (-1, 1): run(s * 1.2 - .05, s * 1.2 + .05, GOLD, .024)
    for i in range(STEPS):
        y, z = i * rise, FOOT - i * TREAD
        for x0, x1 in ((-W, -1.1), (1.1, W)): k.patch((x0, y, z), (x1 - x0, 0, 0), (0, rise, 0), MARBLE, .9); k.patch((x0, y + rise, z), (x1 - x0, 0, 0), (0, 0, -TREAD), MARBLE, .9)
    k.patch((-SIDE, LAND, top), (2 * SIDE, 0, 0), (0, 0, END - top), MARBLE, .6)
    for s in (-1, 1):
        out = s * W
        # The side of the stairs, its sloping rail on balusters, and a post with a lamp at the foot.
        for i in range(STEPS): z = FOOT - i * TREAD; k.add([(out, 0, z), (out, 0, z - TREAD), (out, (i + 1) * rise, z - TREAD), (out, (i + 1) * rise, z)][::s], [(0, 1, 2, 3)], MARBLE)
        for i in range(STEPS):
            for q in (.25, .75): k.lathe([(.06, 0), (.035, .1), (.075, .32), (.03, .62), (.055, .74 + rise * (q - .25))], (s * (W - .12), (i + 1) * rise, FOOT - (i + q) * TREAD), 6, MARBLE)
        line = [(FOOT, rise + .72), (top, LAND + .9)]
        k.add([(s * (W - .12) + dx, y + dy, z) for z, y in line for dx, dy in ((-.14, 0), (.14, 0), (.14, .14), (-.14, .14))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1)], MARBLE)
        k.box((s * (W - .1), .62, FOOT + .28), (.5, 1.24, .5), MARBLE, 1, 'u'); k.box((s * (W - .1), 1.28, FOOT + .28), (.62, .1, .62), MARBLE)
        k.lathe([(.16, 0), (.06, .14), (.05, .5), (.09, .58), (.04, .66), (.04, 1.15), (.1, 1.2), (0, 1.22)], (s * (W - .1), 1.33, FOOT + .28), 9, GOLD); k.ball((s * (W - .1), 2.75, FOOT + .28), .2, BULB, 12, 8); lamps.append((s * (W - .1), 2.75, FOOT + .28, 60, .2))
        # The edge of the landing beside the stairs.
        a, b = (W - .12, SIDE) if s > 0 else (-SIDE, -W + .12); k.patch((a, 0, top), (b - a, 0, 0), (0, LAND, 0), WALL, .6); k.box(((a + b) / 2, LAND + .97, top - .15), (b - a, .14, .36), MARBLE, 1); k.box(((a + b) / 2, LAND + .08, top - .15), (b - a, .16, .34), MARBLE, 1)
        for i in range(13): k.lathe([(.075, .14), (.045, .3), (.095, .52), (.04, .78), (.07, .92)], (a + (b - a) * (i + .5) / 13, LAND, top - .15), 6, MARBLE)
        for z in ROWS: pillar(k, s * COLUMN, 0, z, H, .36)
        for z in (-.15, -16.3): k.box((s * COLUMN, H / 2, z), (.8, H, .34), PLASTER, .9); k.box((s * COLUMN, .2, z), (.95, .4, .5), MARBLE); k.box((s * COLUMN, H - .2, z), (.95, .4, .48), GOLD)
        # What the columns carry.
        beam = [(-.42, H), (.42, H), (.42, H + .3), (.46, H + .3), (.46, H + .62), (.66, H + .84), (.78, H + .92), (.78, H + 1.0), (.5, H + 1.04), (.5, H + 1.16)]; cuts = np.linspace(0, END, 25); m = len(beam)
        k.add([(s * (COLUMN - o), y, z) for z in cuts for o, y in beam], [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i)[::s] for j in range(24) for i in range(m - 1)], PLASTER)
        k.add([(s * (COLUMN + .42), y, z) for z in cuts for y in (H, H + 1.2)], [(j * 2, j * 2 + 2, j * 2 + 3, j * 2 + 1)[::s] for j in range(24)], PLASTER)
        k.box((s * (COLUMN - .47), H + .47, END / 2), (.02, .05, -END), GOLD, 4); k.box((s * (COLUMN - .35), H + 1.1, END / 2), (.12, .04, -END - .4), STRIP, 9)
        for i in range(56): k.box((s * (COLUMN - .6), H + .74, END * (i + .5) / 56), (.13, .13, .19), PLASTER, 1, 't' + ('r' if s > 0 else 'l'))
        # The aisles: a flat ceiling with beams, and a wall with doors and a niche.
        x0, x1 = sorted((s * (COLUMN + .4), s * SIDE)); k.patch((x0, H + .18, END), (x1 - x0, 0, 0), (0, 0, -END), PLASTER, .7)
        for z in np.arange(-.1, END, -3.6): k.box(((x0 + x1) / 2, H + .08, z), (x1 - x0, .24, .4), PLASTER, 1, 'tlr')
        a, b = ((-SIDE, 0), (-SIDE, END)) if s < 0 else ((SIDE, END), (SIDE, 0)); at = lambda z: -z if s < 0 else z - END
        frame = k.wall(a, b, 0, H + .2, [(at(z), 0., 1.9, 3.6, True) for z in DOORS] + [(at(-7.3), 1.0, 1.4, 2.7, True)], WALL, .6)
        for z in DOORS: arch(k, frame, at(z), 0, 1.9, 3.6, .32)
        arch(k, frame, at(-7.3), 1.0, 1.4, 2.7, .3); k.patch((s * (SIDE + .3), .9, -7.3 + s * 1.0), (0, 0, -s * 2.0), (0, 3, 0), WARM, .7); k.box((s * (SIDE + .1), .96, -7.3), (.9, .08, 1.7), MARBLE)
        k.lathe([(.2, 0), (.1, .08), (.08, .2), (.22, .42), (.27, .62), (.2, .8), (.12, .9), (.17, 1.0), (.12, .98), (0, .9)], (s * (SIDE + .06), 1.0, -7.3), 14, GOLD)
        k.box((s * (SIDE - .03), H - .15, END / 2), (.2, .3, -END), PLASTER, 1)
        for z in (-1.0, -5.5, -9.1, -13.6): sconce(k, s * 7.34, 3.0, z, lamps)
        for z in (-.75, -5.5, -9.1, -13.4): plant(k, s * 6.95, z, 0, 1.15, int(-z))
    # A barrel vault of sunk panels with a gold boss in each.
    R = COLUMN - .42; y0 = H + 1.1; nz, na = 12, 9; dz = -END / nz; P = lambda a, z, r: (-math.cos(a) * r, y0 + math.sin(a) * r, z)
    for i in range(nz):
        for j in range(na):
            a0, a1, z0, z1, e, ea = j / na * math.pi, (j + 1) / na * math.pi, -i * dz, -(i + 1) * dz, .13, .13 / R; last = [P(a0, z0, R), P(a1, z0, R), P(a1, z1, R), P(a0, z1, R)]
            for g, d in ((1, 0), (1.25, .09), (1.9, .09), (2.1, .2)):
                now = [P(a0 + ea * g, z0 - e * g, R + d), P(a1 - ea * g, z0 - e * g, R + d), P(a1 - ea * g, z1 + e * g, R + d), P(a0 + ea * g, z1 + e * g, R + d)]; k.add(last + now, [(4 + q, 4 + (q + 1) % 4, (q + 1) % 4, q) for q in range(4)], PLASTER); last = now
            k.add(last, [(3, 2, 1, 0)], PLASTER); k.ball(P((a0 + a1) / 2, (z0 + z1) / 2, R + .15), .09, GOLD, 6, 4)
    # The doors behind you, standing open on the evening.
    f = k.wall((SIDE, 0), (-SIDE, 0), 0, H + 5, [(SIDE, 0, 2.9, 4.5, True)], WALL, .7); arch(k, f, SIDE, 0, 2.9, 4.5, .5, MARBLE, True)
    k.add([(1.5, 0, .5), (-1.5, 0, .5), (-1.5, 4.6, .5), (1.5, 4.6, .5)], [(0, 1, 2, 3)], PANE, [(0, 0), (1, 0), (1, 1), (0, 1)])
    for s in (-1, 1): k.box((s * 1.36, 1.5, .3), (.1, 3.0, .6), WALNUT, 1.5, 'u')
    # The great arch to the main room.
    w, h = 4.9, 5.0; f = k.wall((-SIDE, END), (SIDE, END), LAND, 12, [(SIDE, LAND, w, h, True)], WALL, .7); arch(k, f, SIDE, LAND, w, h, 1.3, MARBLE, True); k.box((0, LAND + h + .2, END + .16), (.5, .95, .4), MARBLE, 1, 'b')
    for s in (-1, 1):  # banners
        x, n, y1, y0_ = s * 3.55, 21, 8.6, 4.3; fold = lambda t: .05 * math.sin(t * TAU * 2.5)
        k.add([(x + (t - .5) * 1.25, y - (.35 * (1 - abs(2 * t - 1)) if y == y0_ else 0), END + .28 + fold(t)) for t in np.linspace(0, 1, n + 1) for y in (y0_, 6, y1)], [q for i in range(n) for q in ((i * 3, i * 3 + 3, i * 3 + 4, i * 3 + 1), (i * 3 + 1, i * 3 + 4, i * 3 + 5, i * 3 + 2))], CLOTH, None, True)
        for e in (-1, 1): k.add([(x + e * 1.25 * (.5 - q), y - (.35 * 2 * q if y == y0_ else 0), END + .295 + fold(.5 + e * (.5 - q))) for q in (.05, .09) for y in (y0_, y1)], [(0, 2, 3, 1)[::-e]], GOLD)
        k.rod((x - .78, y1, END + .28), (x + .78, y1, END + .28), .04, GOLD)
    for z in (-5.5, -12.0): chandelier(k, 0, 6.9, z, 1.15, 3.4, lamps, 210)
    for s in (-1, 1):
        for z in (-3.7, -10.9, -18): lamps.append((s * 5.8, 5.6, z, 45, .15))


def chamber(k, lamps):
    """The Round Chamber."""
    c = HEART; top = LAND; way = .185; full = TAU; tier, rise = (OUT - INNER) / TIERS, LAND / TIERS
    # A round floor, cut finely enough to hold the light.
    rings = [.01, 1, 2, 3, 4, 5, 5.7, 6.2]; k.arc([(r, 0) for r in rings][::-1], 0, full, CHECK, 56, False); k.arc([(5.6, .012), (5.3, .012)], 0, full, GOLD, 72, False)
    for i in range(TIERS):
        r0, y = INNER + i * tier, (i + 1) * rise
        k.arc([(r0, i * rise), (r0, y - .1)][::-1], -SPAN, SPAN, MARBLE, 80); k.arc([(r0 - .005, y - .1), (r0 - .005, y - .05)][::-1], -SPAN, SPAN, STRIP, 80); k.arc([(r0, y - .05), (r0 - .03, y - .04), (r0 - .03, y), (r0 + .4, y)][::-1], -SPAN, SPAN, MARBLE, 80); k.arc([(r0 + .4, y), (r0 + tier, y)][::-1], -SPAN, SPAN, MARBLE, 80)
        edges = [-SPAN + .03] + [g + e * (.62 / (r0 + .5)) for g in WAYS for e in (-1, 1)] + [SPAN - .03]
        for a0, a1 in zip(edges[::2], edges[1::2]):
            n = max(4, int((a1 - a0) * 11)); at = lambda *q: [(r0 + r, y + h) for r, h in q][::-1]
            k.arc(at((.42, 0), (.42, .34)), a0, a1, WALNUT, n); k.arc(at((.41, .34), (.36, .38), (.37, .45), (.84, .47), (.92, .9), (.985, .92)), a0, a1, CLOTH, n); k.arc(at((.985, .9), (1.0, .985), (1.06, .985), (1.06, 0)), a0, a1, WALNUT, n)
            k.ends([(r0 + r, y + h) for r, h in ((.40, 0), (.36, .44), (.84, .48), (.94, .985), (1.06, .985), (1.06, 0))], ((a0, 1), (a1, -1)), WALNUT)
        for g in WAYS:  # a carpet and a step between two tiers
            w = .55 / (r0 + .5)
            for q in (0, 1): h, r = i * rise + (q + 1) * rise / 2, r0 - .34 + q * .34; k.arc([(r, h - rise / 2), (r, h + .012), (r + .36 + (tier - .34 if q else 0), h + .012)][::-1], g - w, g + w, CARPET, 5, False)
            k.ends([(r0 - .34, i * rise), (r0 - .34, i * rise + rise / 2), (r0, i * rise + rise / 2), (r0, i * rise)], ((g - w, 1), (g + w, -1)), MARBLE)
    side = [(INNER, 0)] + [q for i in range(TIERS) for q in ((INNER + i * tier, (i + 1) * rise), (INNER + (i + 1) * tier, (i + 1) * rise))] + [(ROUND, top), (ROUND, 0)]
    for a, flip in ((-SPAN, -1), (SPAN, 1)):  # the two flat ends of the tiers
        for i in range(TIERS + 1):
            r0 = INNER + i * tier; r1 = r0 + tier if i < TIERS else ROUND; h = min(i + 1, TIERS) * rise; k.add([(math.sin(a) * r, y, c + math.cos(a) * r) for r, y in ((r0, 0), (r1, 0), (r1, h), (r0, h))], [(3, 2, 1, 0)[::flip]], WALL)
        # A rail where the walk ends, high over the floor.
        sa, ca = math.sin(a), math.cos(a); p = lambda r, y: (sa * r, y, c + ca * r); k.rod(p(OUT, top + 1), p(ROUND, top + 1), .05, GOLD); k.rod(p(OUT, top + .55), p(ROUND, top + .55), .025, GOLD)
        for r in (OUT, 12.3, 13.2, 14.1): k.rod(p(r, top), p(r, top + 1), .035, GOLD)
    k.arc([(r, 0) for r in (6.1, 8, 10, 12, ROUND)][::-1], SPAN, full - SPAN, DARK, 40, False); k.arc([(ROUND, 0), (ROUND, 1.4), (ROUND, top)][::-1], SPAN, full - SPAN, WALL, 40)
    k.arc([(11.4, top), (12, top), (13.2, top), (ROUND + .2, top)][::-1], -SPAN, SPAN, MARBLE, 72, False); k.arc([(11.58, top + .012), (12.36, top + .012)][::-1], -SPAN, SPAN, CARPET, 72, False)
    for q in (11.52, 12.36): k.arc([(q, top + .014), (q + .06, top + .014)][::-1], -SPAN, SPAN, GOLD, 72, False)
    k.arc([(ROUND, y) for y in np.linspace(top - .1, 10.2, 10)][::-1], way, full - way, WALL, 84); k.arc([(ROUND, 7.72), (ROUND, 10.2)][::-1], -way, way, WALL, 8)
    # Between the round arch to the hall and the square opening it stands in.
    turns = sorted({-way, way, *(math.asin(2.45 * math.sin(t) / ROUND) for t in np.linspace(-math.pi / 2, math.pi / 2, 25))}); foot = lambda a: top + 2.55 + math.sqrt(max(0, 2.45 ** 2 - (math.sin(a) * ROUND) ** 2)) if abs(math.sin(a) * ROUND) < 2.449 else top
    k.add([(math.sin(a) * ROUND, y, c + math.cos(a) * ROUND) for a in turns for y in (foot(a), 7.74)], [(i * 2 + 2, i * 2, i * 2 + 1, i * 2 + 3) for i in range(len(turns) - 1)], WALL)
    k.arc([(ROUND - .07, top), (ROUND - .07, top + 1), (ROUND - .12, top + 1.1), (ROUND, top + 1.14)][::-1], way, full - way, MARBLE, 84)
    n = 18
    for i in range(n):
        a = (i + .5) / n * full
        if abs(math.pi - a) < .62: continue
        pillar(k, math.sin(a) * 12.95, top if abs(math.pi - a) > math.pi - SPAN else 0, c + math.cos(a) * 12.95, 5.7 if abs(math.pi - a) > math.pi - SPAN else 5.7 + top, .33); b = a + full / n / 2
        if abs(math.pi - b) > .75 and min(b % full, full - b % full) > .3: sconce(k, math.sin(b) * 13.9, top + 2.6, c + math.cos(b) * 13.9, lamps, 26 if i % 2 else 12)
    y = top + 5.7
    k.arc([(ROUND, y), (12.55, y), (12.55, y + .3), (12.5, y + .3), (12.5, y + .62), (12.28, y + .86), (12.16, y + .95), (12.16, y + 1.03), (12.5, y + 1.06), (12.75, y + 1.07), (12.75, y + 1.5)][::-1], 0, full, PLASTER, 84); k.arc([(12.47, y + .44), (12.47, y + .5)][::-1], 0, full, GOLD, 84)
    for i in range(132): a = i / 132 * full; k.box((math.sin(a) * 12.36, y + .75, c + math.cos(a) * 12.36), (.17, .15, .17), PLASTER, 1, 'tf', a)
    k.arc([(12.55, y + 1.09), (12.68, y + 1.09)][::-1], 0, full, STRIP, 84, False)
    # The dome: a band of sunk panels, then glass between bronze ribs, with the real sky behind it.
    base, R, high, edge, many = y + 1.5, 12.75, 9.2, .44, 32; D = lambda t, o=0: ((R + o) * math.cos(t), base + (high + o) * math.sin(t)); at = lambda a, t, o: (math.sin(a) * D(t, o)[0], D(t, o)[1], c + math.cos(a) * D(t, o)[0])
    for i in range(many):
        a0, a1 = i / many * full, (i + 1) / many * full
        for j in range(2):
            u0, u1, da, dt = j * edge / 2, (j + 1) * edge / 2, .018, .03; last = [at(a0, u0, 0), at(a1, u0, 0), at(a1, u1, 0), at(a0, u1, 0)]
            for g, o in ((1, 0), (1.2, .12), (1.9, .12), (2.1, .26)): now = [at(a0 + da * g, u0 + dt * g, o), at(a1 - da * g, u0 + dt * g, o), at(a1 - da * g, u1 - dt * g, o), at(a0 + da * g, u1 - dt * g, o)]; k.add(last + now, [(4 + q, 4 + (q + 1) % 4, (q + 1) % 4, q)[::-1][::-1] for q in range(4)], PLASTER); last = now
            k.add(last, [(3, 2, 1, 0)], PLASTER); k.ball(at((a0 + a1) / 2, (u0 + u1) / 2, .16), .1, GOLD, 6, 4)
    r1, y1 = D(edge); k.arc([(r1 + .1, y1 - .1), (r1 - .14, y1 - .06), (r1 - .2, y1 + .08), (r1 - .1, y1 + .2), (r1 + .1, y1 + .2)][::-1], 0, full, GOLD, 84)
    for i in range(32):
        a = i / 32 * full; big = i % 4 == 0; line = np.linspace(edge, 1.43 if big else 1.2, 11)
        for t0, t1 in zip(line, line[1:]): k.rod(at(a, t0, 0), at(a, t1, 0), .09 if big else .04, IRON, 4)
    for t, w in ((.62, .04), (.8, .05), (1.0, .04), (1.2, .07)): r, h = D(t); k.ring((0, h, c), r, w, IRON, 64, 4)
    r, h = D(1.43); k.ring((0, h, c), r, .2, GOLD, 24, 6)
    # The wall behind the stage: walnut with gold in it, and the great screen.
    k.arc([(ROUND - .6, y_) for y_ in np.linspace(0, 8.42, 9)][::-1], math.pi - .9, math.pi + .9, WALNUT, 44)
    for i in range(37): a = math.pi - .9 + 1.8 * i / 36; k.arc([(ROUND - .6, 0), (ROUND - .7, 0), (ROUND - .7, 8.42), (ROUND - .6, 8.42)][::-1], a - .006, a + .006, GOLD if i % 6 == 0 else WALNUT, 1, False)
    for a in (math.pi - .9, math.pi + .9): k.box((math.sin(a) * (ROUND - .8), 4.2, c + math.cos(a) * (ROUND - .8)), (.9, 8.44, .9), PLASTER, 1, 'u', a)
    wide = .632; seg = 28; k.arc([(ROUND - .95, 2.55), (ROUND - 1.1, 2.55), (ROUND - 1.1, 7.55), (ROUND - .95, 7.55)][::-1], math.pi - .64, math.pi + .64, BLACK, seg)
    turns = np.linspace(math.pi + wide, math.pi - wide, seg + 1); r = ROUND - 1.115; k.add([(math.sin(a) * r, h, c + math.cos(a) * r) for a in turns for h in (2.62, 7.5)], [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(seg)], SCREEN, [(i / seg, v) for i in range(seg + 1) for v in (0, 1)], True)
    for h in (2.5, 7.58): k.arc([(ROUND - 1.05, h - .06), (ROUND - 1.16, h - .06), (ROUND - 1.16, h + .06), (ROUND - 1.05, h + .06)][::-1], math.pi - .645, math.pi + .645, GOLD, 36)


def sofa(k, x, z, turn, wide=2.1, mat=LEATHER):
    ca, sa = math.cos(turn), math.sin(turn); put = lambda dx, y, dz: (x + dx * ca + dz * sa, y, z - dx * sa + dz * ca); n = round(wide / .72)
    k.box(put(0, .2, 0), (wide, .2, .86), mat, 1, 'u', turn); k.box(put(0, .58, -.38), (wide, .72, .2), mat, 1, 'u', turn)
    for s in (-1, 1): k.box(put(s * (wide / 2 + .09), .36, .02), (.19, .5, .9), mat, 1, 'u', turn)
    for i in range(n): dx = ((i + .5) / n - .5) * wide; k.box(put(dx, .385, .07), (wide / n - .03, .17, .74), mat, 1, 'u', turn); k.box(put(dx, .68, -.22), (wide / n - .04, .44, .15), mat, 1, 'u', turn)
    for s in (-1, 1):
        for d in (-1, 1): k.box(put(s * (wide / 2 - .1), .05, d * .34), (.06, .1, .06), WALNUT, 1, 'tu', turn)


def table(k, x, z, w, d, h, mat=WALNUT):
    k.box((x, h - .03, z), (w, .06, d), mat, .8)
    for sx in (-1, 1):
        for sz in (-1, 1): k.box((x + sx * (w / 2 - .08), h / 2 - .03, z + sz * (d / 2 - .08)), (.08, h - .06, .08), mat, 1, 'tu')


def side(k, s, lamps):
    """A room on either side of the hall: the Build Room on the left, the Lounge on the right."""
    tall = 4.9; near, far = SIDE + .32, OUTER; x = lambda v: s * v; mid = (near + far) / 2; deep = FRONT - REAR; middle = (FRONT + REAR) / 2
    x0, x1 = sorted((x(near), x(far))); k.patch((x0, 0, FRONT), (x1 - x0, 0, 0), (0, 0, -deep), PARQUET, .5)
    k.patch((x0, tall, REAR), (x1 - x0, 0, 0), (0, 0, deep), PLASTER, .7)
    for z in np.linspace(FRONT - .2, REAR + .2, 6): k.box((x(mid), tall - .12, z), (far - near, .24, .3), WALNUT, 1, 'tlr')
    # The wall to the hall, seen from in here, with its two doorways.
    a, b = ((-near, REAR), (-near, FRONT)) if s < 0 else ((near, FRONT), (near, REAR)); at = (lambda z: z - REAR) if s < 0 else (lambda z: FRONT - z)
    f = k.wall(a, b, 0, tall, [(at(z), 0., 1.9, 3.6, True) for z in DOORS], WARM, .6)
    for z in DOORS: arch(k, f, at(z), 0, 1.9, 3.6, .02); k.patch((min(x(SIDE - .02), x(near)), .004, z + .95), (near - SIDE + .02, 0, 0), (0, 0, -1.9), MARBLE, .6)
    # The outer wall with three tall windows on the evening.
    a, b = ((-far, FRONT), (-far, REAR)) if s < 0 else ((far, REAR), (far, FRONT)); at = (lambda z: FRONT - z) if s < 0 else (lambda z: z - REAR); windows = (-3.6, -7.3, -11.0)
    f = k.wall(a, b, 0, tall, [(at(z), .95, 1.7, 3.1, True) for z in windows] if s > 0 else [(at(windows[0]), .95, 1.7, 3.1, True), (at(windows[2]), .95, 1.7, 3.1, True)], WARM, .6)
    for z in windows if s > 0 else windows[::2]:
        arch(k, f, at(z), .95, 1.7, 3.1, .35, PLASTER); e = -s; k.add([(x(far + .3), h, z + d) for d, h in ((e * -.9, .9), (e * .9, .9), (e * .9, 4.1), (e * -.9, 4.1))], [(0, 1, 2, 3)[::-1]], PANE, [(2, 0), (3, 0), (3, 1), (2, 1)][::1])
        k.box((x(far + .24), 2.5, z), (.05, 3.1, .05), IRON, 9); k.box((x(far - .06), .92, z), (.34, .07, 2.0), MARBLE); k.box((x(far + .2), .93, z), (.3, .05, 1.7), MARBLE)
        for h in (1.9, 2.9): k.box((x(far + .24), h, z), (.05, .04, 1.7), IRON, 9)
    k.wall((x1, FRONT), (x0, FRONT), 0, tall, [], WARM, .6)
    # The far end: an arch with steps going up to the terrace.
    f = k.wall((x0, REAR), (x1, REAR), 0, tall, [((x1 - x0) / 2, 0, 1.7, 3.0, True)], WARM, .6); arch(k, f, (x1 - x0) / 2, 0, 1.7, 3.0, .1, MARBLE, True); cx = (x0 + x1) / 2
    for i in range(8): k.patch((cx - .85, i * .17, REAR - .25 - i * .3), (1.7, 0, 0), (0, .17, 0), MARBLE, .9); k.patch((cx - .85, (i + 1) * .17, REAR - .25 - i * .3), (1.7, 0, 0), (0, 0, -.3), CARPET, .9)
    k.patch((cx - .85, 0, REAR), (1.7, 0, 0), (0, 0, -.25), MARBLE, .9)
    k.add([(cx - .85, 0, REAR), (cx - .85, 0, REAR - 2.65), (cx - .85, 4.4, REAR - 2.65), (cx - .85, 4.4, REAR)], [(0, 1, 2, 3)[::-1][::-1]], WARM); k.add([(cx + .85, 0, REAR - 2.65), (cx + .85, 0, REAR), (cx + .85, 4.4, REAR), (cx + .85, 4.4, REAR - 2.65)], [(0, 1, 2, 3)], WARM)
    k.add([(cx - .85, 1.3, REAR - 2.65), (cx + .85, 1.3, REAR - 2.65), (cx + .85, 4.4, REAR - 2.65), (cx - .85, 4.4, REAR - 2.65)], [(0, 1, 2, 3)], PANE, [(2, 0), (3, 0), (3, 1), (2, 1)]); k.patch((cx - .85, 4.4, REAR - 2.65), (1.7, 0, 0), (0, 0, 2.65), WARM, .9)
    lamps.append((cx, 3.6, REAR - 1.2, 60, .15))
    for z in (-3.9, -7.3, -10.7):  # a bowl of light on a chain
        k.rod((x(mid), 3.75, z), (x(mid), tall - .2, z), .015, GOLD, 3); k.lathe([(0, -.16), (.3, -.08), (.42, .08), (.4, .1), (0, .0)], (x(mid), 3.6, z), 14, BULB); k.ring((x(mid), 3.69, z), .42, .025, GOLD, 20, 4); lamps.append((x(mid), 3.2, z, 95, .35))
    for z in (-2.0, -5.45, -9.15, -12.6) if s > 0 else (-2.0, -12.6): sconce(k, x(far - .14), 2.5, z, lamps, 18)

    if s < 0:  # ---------------------------------------------- the Build Room
        # The board with everything people have asked for, across the middle of the outer wall.
        k.box((x(far - .08), 2.3, -7.3), (.12, 2.5, 4.2), WALNUT, 1); k.add([(x(far - .15), h, -7.3 + d) for d, h in ((2.0, 1.15), (-2.0, 1.15), (-2.0, 3.45), (2.0, 3.45))], [(0, 1, 2, 3)], SCREEN, [(1, 0), (2, 0), (2, 1), (1, 1)])
        for z in (-4.6, -9.9): table(k, x(mid + .1), z, 1.3, 2.6, .78); [k.box((x(mid + .1 + e * 1.02), .24, z), (.42, .48, 2.3), CLOTH, 1, 'u') for e in (-1, 1)]
        for z in (-4.6, -9.9):  # drawings, a lamp and a model on each table
            for i, (dx, dz, t) in enumerate(((-.2, .6, .2), (.25, .1, -.3), (-.1, -.5, .1), (.2, -.9, .5))): k.box((x(mid + .1) + dx, .786, z + dz), (.42, .008, .3), PLASTER if i % 2 else CLOTH, 1, 'u', t)
            k.lathe([(.1, 0), (.1, .02), (.015, .04), (.015, .5), (.16, .46), (.06, .62), (0, .62)], (x(mid + .1), .78, z + 1.0), 10, GOLD); lamps.append((x(mid + .1), 1.15, z + 1.0, 9, .05))
            for i in range(5): k.box((x(mid + .1) + .1 * (i % 3) - .1, .78 + .09 + .05 * (i % 2), z - .15 - .13 * (i // 2)), (.1, .18 + .1 * (i % 2), .1), WALNUT, 1, 'u')
        k.box((x(near + .2), 1.25, -7.3), (.36, 2.5, 3.6), WALNUT, .9, 'u'); k.add([(x(near + .39), h, -7.3 + d) for d, h in ((-1.7, .15), (1.7, .15), (1.7, 2.35), (-1.7, 2.35))], [(0, 1, 2, 3)], BOOKS, [(0, 0), (3.4, 0), (3.4, 2.2), (0, 2.2)])
        plant(k, x(far - .5), -1.6, 0, 1.3, 5); plant(k, x(far - .5), -13.0, 0, 1.2, 8)
    else:  # --------------------------------------------------- the Lounge
        # A fireplace between the doorways, with a mirror over it.
        fx = x(near); k.box((fx + .22, .62, -6.35), (.44, 1.24, .4), MARBLE, 1, 'u'); k.box((fx + .22, .62, -8.25), (.44, 1.24, .4), MARBLE, 1, 'u'); k.box((fx + .26, 1.33, -7.3), (.6, .18, 2.5), MARBLE, 1); k.box((fx + .2, 1.08, -7.3), (.4, .32, 1.5), MARBLE, 1); k.add([(fx + .04, h, -7.3 + d) for d, h in ((.75, 0), (-.75, 0), (-.75, .95), (.75, .95))], [(0, 1, 2, 3)], EMBER, [(0, 0), (1, 0), (1, 1), (0, 1)])
        for d in (-.3, 0, .28): k.rod((fx + .24, .14, -7.3 + d - .22), (fx + .24, .14 + .08 * abs(d), -7.3 + d + .22), .07, WALNUT, 6)
        k.box((fx + .05, 2.5, -7.3), (.08, 1.7, 1.9), GOLD, 2); k.add([(fx + .1, h, -7.3 + d) for d, h in ((.85, 1.75), (-.85, 1.75), (-.85, 3.25), (.85, 3.25))], [(0, 1, 2, 3)], SCREEN, [(.344, 0), (.656, 0), (.656, 1), (.344, 1)]); lamps.append((fx + .55, .5, -7.3, 70, .2, (1, .42, .14)))
        k.box((x(mid + .1), .012, -7.3), (3.9, .02, 4.6), CLOTH, .7, 'u'); k.box((x(mid + .1), .01, -7.3), (4.1, .012, 4.8), GOLD, 1, 'u')
        for (sx, sz, turn, wide) in SOFAS: sofa(k, sx, sz, turn, wide)
        table(k, x(mid + .1), -7.3, .9, 1.3, .42, MARBLE); k.lathe([(.05, 0), (.1, .1), (.06, .22), (.03, .25)], (x(mid + .1), .42, -7.1), 9, GOLD)
        # The radio on its cabinet, and a bar with glasses at the front.
        rx, rz = RADIO; k.box((rx, .42, rz), (1.5, .84, .5), WALNUT, 1, 'u'); k.box((rx, 1.1, rz), (.86, .5, .32), WALNUT, 1, 'u'); k.box((rx - .14, 1.12, rz - .165), (.46, .36, .01), CLOTH, 1); k.box((rx + .27, 1.2, rz - .17), (.2, .14, .02), STRIP, 1); k.lathe([(.05, 0), (.05, .03), (0, .03)], (rx + .27, .97, rz - .18), 8, GOLD)
        plant(k, x(far - .5), -13.0, 0, 1.3, 3); plant(k, x(near + .6), -13.0, 0, 1.1, 6)


_m = (SIDE + .32 + OUTER) / 2 + .1
SOFAS = ((_m + 1.75, -7.3, -math.pi / 2, 2.9), (_m, -4.75, math.pi, 2.1), (_m, -9.85, 0, 2.1))
RADIO = (_m + .9, -1.35)


def rooms():
    k, lamps = Rooms(), []; nave(k, lamps); chamber(k, lamps); side(k, -1, lamps); side(k, 1, lamps); return k, lamps


if __name__ == '__main__':
    k, lamps = rooms(); p, n, u, m, f = k.merged(); print(len(p), 'points', len(f), 'triangles', p.min(0), p.max(0), len(lamps), 'lamps'); [print(i, (m[f[:, 0]] == i).sum()) for i in range(21)]
