"""The town hall, in its own space: the front wall stands at z = 0 and everything in front of it is +z."""
import math
import numpy as np
from shapes import *

BASE, MID, TOP = 2.0, 7.1, 11.4  # floor, line between the storeys, underside of the great cornice
CORNICE = [(0, 0), (.06, 0), (.06, .32), (.12, .32), (.12, .62), (.2, .66), (.2, 1.02), (.34, 1.06), (.34, 1.2), (.78, 1.24), (.84, 1.4), (.98, 1.52), (.98, 1.6), (0, 1.66)]
BELT = [(0, 0), (.1, .02), (.1, .16), (.2, .2), (.24, .34), (0, .38)]
FOOT = [(.34, 0), (.34, .3), (.24, .4), (.24, 1.55), (.3, 1.62), (.3, 1.78), (.12, 1.9), (0, 1.9)]
up = lambda section, y: [(out, high + y) for out, high in section]


def window(k, frame, c, y, w, h, arched, crown=None, glow=1):
    o, u, n = frame; r = w / 2; deep = .42
    outline = [(c + r, y)] + ([(c + math.cos(t) * r, y + h - r + math.sin(t) * r) for t in np.linspace(0, math.pi, 15)] if arched else [(c + r, y + h), (c - r, y + h)]) + [(c - r, y)]
    at = lambda s, t, off: o + u * s + Y * t + n * off
    # Sides of the opening, then the pane, a fan of bars, and stone all round.
    for (s0, t0), (s1, t1) in zip(outline, outline[1:]): k.add([at(s0, t0, 0), at(s1, t1, 0), at(s1, t1, -deep), at(s0, t0, -deep)], [(0, 1, 2, 3)], TRIM)
    k.add([at(c - r, y, 0), at(c + r, y, 0), at(c + r, y, -deep), at(c - r, y, -deep)], [(0, 1, 2, 3)], TRIM)
    pane = [(c + r, y), *outline[1:-1], (c - r, y)]; k.add([at(s, t, -deep + .06) for s, t in pane], [tuple(range(len(pane)))], GLASS, [((s - c) / w + .5 + round(c * 7) % 16, (t - y) / h + glow) for s, t in pane])
    turn = math.atan2(-u[2], u[0]); bar = lambda s, t, a, b: k.box(at(s, t, -deep + .1), (a, b, .07), IRON, 9, 'bu', turn)
    high = h - (r if arched else 0)
    bar(c, y + h / 2, .055, h - .04)
    for i in range(1, max(2, round(high / .85))): bar(c, y + high * i / max(2, round(high / .85)), w, .035)
    for s in (-.5, .5): bar(c + s * r, y + high / 2, .03, high)
    if arched: bar(c, y + high, w, .07)
    k.rim(outline, [(0, 0), (0, .1), (-.1, .13), (-.26, .13), (-.32, .06), (-.32, 0)], frame, TRIM)
    k.box(at(c, y - .13, .12), (w + .9, .2, .36), TRIM, 1, 'b', turn)
    for s in (-1, 1): k.box(at(c + s * (r + .22), y - .38, .08), (.24, .32, .24), TRIM, 1, 'b', turn)
    if arched: k.box(at(c, y + h + .16, .12), (.36, .72, .3), TRIM, 1, 'b', turn)
    if crown:
        k.box(at(c, y + h + .52, .14), (w + 1.1, .16, .46), TRIM, 1, 'b', turn); k.box(at(c, y + h + .4, .1), (w + .8, .12, .3), TRIM, 1, 'b', turn)
        for s in (-1, 1): k.box(at(c + s * (r + .34), y + h + .14, .1), (.2, .5, .28), TRIM, 1, 'b', turn)
        top = [(c - r - .55, y + h + .6), (c + r + .55, y + h + .6)]
        if crown == 'point': top.insert(1, (c, y + h + 1.12))
        else: top[1:1] = [(c + math.cos(t) * (r + .5), y + h + .6 + math.sin(t) * .5) for t in np.linspace(math.pi, 0, 11)[1:-1]]
        k.add([at(s, t, .16) for s, t in top], [tuple(range(len(top)))[::-1]], TRIM); k.rim(top[::-1], [(.02, .16), (.02, .4), (-.14, .44), (-.14, 0)], frame, TRIM)


def column(k, x, y, z, tall, r, flutes=20):
    dent = (lambda a: 1 - .055 * abs(math.sin(a * flutes / 2)) ** .7) if flutes else None
    k.box((x, y + .1, z), (r * 2.9, .2, r * 2.9), TRIM, 1, 'u')
    k.lathe([(r * 1.36, .2), (r * 1.42, .27), (r * 1.36, .34), (r * 1.2, .37), (r * 1.18, .43), (r * 1.27, .48), (r * 1.2, .55), (r * 1.04, .58)], (x, y, z), 28, TRIM)
    body = tall - 1.5 * r - .58; k.lathe([(r * (1.02 - .16 * t ** 1.7), .58 + body * t) for t in np.linspace(0, 1, 15)], (x, y, z), flutes * 4 if flutes else 24, TRIM, dent)
    top = tall - 1.5 * r
    # The head of the column: two rings of leaves opening under a slab.
    k.lathe([(r * .9, top), (r * .98, top + .04), (r * .88, top + .09), (r * .86, top + .4 * r), (r * 1.0, top + .95 * r), (r * 1.18, top + 1.2 * r)], (x, y, z), 24, TRIM)
    for ring, (h, out, count) in enumerate(((.62, 1.16, 8), (1.08, 1.34, 8))):
        for i in range(count):
            a = (i + ring * .5) / count * math.tau; c, s = math.cos(a), math.sin(a); wide = r * .3; p = []
            for t, q, w in ((0, .86, 1), (.45, .98, 1.1), (.8, out - .06, .9), (1, out + .08, .5), (.9, out + .16, .16)):
                for e in (-1, 1): p.append((x + s * q * r + c * e * wide * w, y + top + .08 + t * h * r, z + c * q * r - s * e * wide * w))
            k.add(p, [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(4)], TRIM)
    for sx in (-1, 1):
        for sz in (-1, 1): k.lathe([(0, 0), (r * .22, .02), (r * .22, .1 + r * .2), (0, .12 + r * .2)], (x + sx * r * 1.08, y + top + .92 * r, z + sz * r * 1.08), 8, TRIM)
    k.box((x, y + tall - r * .15, z), (r * 2.75, r * .3, r * 2.75), TRIM, 1)


def pilaster(k, frame, c, y0, y1, w=.95, deep=.3):
    o, u, n = frame; turn = math.atan2(-u[2], u[0]); at = lambda t, off: o + u * c + Y * t + n * off
    # The shaft stops at each band round it: a point hidden inside a band would be black, and darken the stone next to it.
    for a, b in ((y0 + .43, y1 - .825), (y1 - .735, y1 - .32)): k.box(at((a + b) / 2, deep / 2), (w, b - a, deep), TRIM, .8, 'btu', turn)
    for t, h, more in ((y0 + .14, .28, .22), (y0 + .36, .14, .12), (y1 - .08, .16, .3), (y1 - .24, .16, .18), (y1 - .78, .09, .08)): k.box(at(t, deep / 2 + more / 4), (w + more, h, deep + more / 2), TRIM, 1, 'b', turn)


def balustrade(k, path, y, piers=3.1):
    pts = [np.asarray(p, float) for p in path]
    for leg, (a, b) in enumerate(zip(pts, pts[1:])):
        d = b - a; long = np.linalg.norm(d); d /= long; turn = math.atan2(-d[1], d[0]); count = max(1, round(long / piers)); mid = lambda t: a + d * t
        for t, h, w in ((.1, .2, .42), (1.0, .16, .46)): m = mid(long / 2); k.box((m[0], y + t, m[1]), (long, h, w), TRIM, 1.2, '', turn)
        for i in range(1 if leg else 0, count + 1):
            m = mid(long * i / count); k.box((m[0], y + .56, m[1]), (.6, 1.12, .6), TRIM, 1, 'u', turn); k.box((m[0], y + 1.16, m[1]), (.74, .12, .74), TRIM, 1, '', turn)
        for i in range(count):
            gap = long / count - .6; many = max(1, round(gap / .34))
            for j in range(many):
                m = mid(long * i / count + .3 + gap * (j + .5) / many); k.lathe([(.085, .2), (.085, .28), (.05, .32), (.1, .5), (.1, .58), (.045, .8), (.08, .86), (.08, .92)], (m[0], y, m[1]), 7, TRIM)


def urn(k, x, y, z, s=1.0):
    k.lathe([(.26, 0), (.26, .08), (.1, .16), (.09, .3), (.2, .4), (.36, .62), (.4, .86), (.34, .94), (.42, 1.0), (.42, 1.06), (.3, 1.08), (.16, 1.3), (.06, 1.42), (.09, 1.5), (0, 1.58)] if s == 1 else [(q * s, h * s) for q, h in [(.26, 0), (.26, .08), (.1, .16), (.09, .3), (.2, .4), (.36, .62), (.4, .86), (.34, .94), (.42, 1.06), (.16, 1.3), (0, 1.58)]], (x, y, z), 16, TRIM)


def teeth(k, a, b, y, off, out, size=.2):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; long = np.linalg.norm(d); d /= long; n = V(-d[1], d[0]); turn = math.atan2(-d[1], d[0]); many = int(long / (size * 1.9))
    for i in range(many): m = a + d * long * (i + .5) / many + n * (off + out / 2); k.box((m[0], y, m[1]), (size, size * 1.15, out), TRIM, 1, 'bt', turn)


def hall():
    k = Kit(); W, D = 15.2, 15
    # ------------------------------------------------------------ the great block and the wings beside it
    front = [(c, 2.9 + .0, 1.55, 3.35, True) for c in (3.0, 6.35, 24.05, 27.4)] + [(c, 2.9, 1.7, 3.6, True) for c in (10.3, 20.1)] + [(15.2, BASE, 2.9, 4.5, True)]
    upper = [(c, 8.0, 1.35, 2.15, False) for c in (3.0, 6.35, 10.3, 15.2, 20.1, 24.05, 27.4)]
    frame = k.wall((-W, 0), (W, 0), BASE, TOP, front + upper, STONE)
    for c, y, w, h, arched in front[:-1]: window(k, frame, c, y, w, h, arched)
    for i, (c, y, w, h, arched) in enumerate(upper): window(k, frame, c, y, w, h, arched, 'point' if i % 2 else 'round', glow=2)
    door(k, frame, 15.2, BASE, 2.9, 4.5)
    for s in (-1, 1):
        side = k.wall((W, 0), (W, -D), BASE, TOP, [(c, 8.0, 1.35, 2.15, False) for c in (3, 7.5, 12)], STONE) if s > 0 else k.wall((-W, -D), (-W, 0), BASE, TOP, [(c, 8.0, 1.35, 2.15, False) for c in (3, 7.5, 12)], STONE)
        for c in (3, 7.5, 12): window(k, side, c, 8.0, 1.35, 2.15, False, 'point', glow=2)
        for c in (.6, D - .6): pilaster(k, side, c, BASE, TOP)
    for c in (.6, 4.68, 25.72, 29.8): pilaster(k, frame, c, BASE, TOP)
    ring = lambda w, z0, z1: [(-w, z1), (-w, z0), (w, z0), (w, z1)]
    k.sweep(up(FOOT, 0.1), ring(W, 0, -D), GRANITE, cell=.9)
    k.sweep(up(BELT, MID - .1), ring(W, 0, -D), TRIM, cell=.9)
    k.sweep(up(CORNICE, TOP), ring(W, 0, -D), TRIM, cell=.6)
    teeth(k, (-W, 0), (W, 0), TOP + 1.13, .3, .24)
    balustrade(k, [(-W + .1, -D), (-W + .1, -.35), (-9.4, -.35)], TOP + 1.62); balustrade(k, [(9.4, -.35), (W - .1, -.35), (W - .1, -D)], TOP + 1.62)
    for x in (-W + .1, -9.4, 9.4, W - .1): urn(k, x, TOP + 2.84, -.35, 1.15)
    # A low slate roof behind the stone rail.
    eave, ridge = TOP + 1.7, TOP + 4.4
    k.add([(-W + .8, eave, -1), (W - .8, eave, -1), (W - 5, ridge, -D / 2), (-W + 5, ridge, -D / 2), (-W + .8, eave, -D + 1), (W - .8, eave, -D + 1)], [(0, 1, 2, 3), (1, 5, 2), (4, 0, 3), (5, 4, 3, 2)], SLATE)

    for s in (-1, 1):
        x0, x1, z = W, 25.6, -2.2; low = 8.7
        a, b = ((s * x0, z), (s * x1, z)) if s > 0 else ((s * x1, z), (s * x0, z)); long = x1 - x0
        holes = [(long * (i + .5) / 3, 2.9, 1.7, 3.7, True) for i in range(3)]; f = k.wall(a, b, BASE, low, holes, STONE)
        for c, y, w, h, arched in holes: window(k, f, c, y, w, h, arched)
        for i in range(4): pilaster(k, f, min(max(long * i / 3, .5), long - .5), BASE, low, .8)
        end = k.wall((x1, z), (x1, z - 9), BASE, low, [(4.5, 2.9, 1.7, 3.7, True)], STONE) if s > 0 else k.wall((-x1, z - 9), (-x1, z), BASE, low, [(4.5, 2.9, 1.7, 3.7, True)], STONE); window(k, end, 4.5, 2.9, 1.7, 3.7, True)
        path = [(s * x0, z), (s * x1, z), (s * x1, z - 9)]; path = path if s > 0 else path[::-1]
        k.sweep(up(FOOT, .1), path, GRANITE, cell=.9); k.sweep([(q * .7, h * .7 + low) for q, h in CORNICE], path, TRIM, cell=.6); teeth(k, a, b, low + .79, .21, .17, .15)
        rail = [(q[0] - s * (.1 if abs(q[0]) > 20 else 0), q[1] - (.25 if q[1] == z else 0)) for q in path]; balustrade(k, rail, low + 1.14)
        for x in (x1 - .1,): urn(k, s * x, low + 2.36, z - .25)
        k.patch((min(s * x0, s * x1), low + 1.12, z - .1), (long, 0, 0), (0, 0, -9), SLATE, 2)

    # ------------------------------------------------------------ the porch: six columns, the pediment, the stairs
    P, Z = 9.3, 4.6
    for x in (-8.1, -4.95, -1.8, 1.8, 4.95, 8.1): column(k, x, BASE, Z - .75, TOP - BASE, .52)
    for x in (-8.1, 8.1): pilaster(k, frame, x + 15.2, BASE, TOP, 1.05, .36)
    k.sweep(up(CORNICE, TOP), [(-P, 0), (-P, Z), (P, Z), (P, 0)], TRIM, cell=.5); teeth(k, (-P, Z), (P, Z), TOP + 1.13, .3, .24)
    for i in range(6):  # sunk panels in the porch ceiling, with beams between them
        for j in range(2): k.patch((-P + .2 + i * 2 * P / 6, TOP + .3, .2 + j * Z / 2), (2 * P / 6 - .4, 0, 0), (0, 0, Z / 2 - .4), TRIM, .5)
    for i in range(7): k.box((-P + i * 2 * P / 6, TOP + .15, Z / 2), (.4, .3, Z), TRIM, .6, 'tfb')
    for z in (.1, Z / 2, Z - .1): k.box((0, TOP + .15, z), (2 * P, .3, .4 if z == Z / 2 else .2), TRIM, .6, 'tlr')
    peak, foot = TOP + 5.0, TOP + 1.66; E = P + .98
    k.add([(-P, foot, Z - .1), (P, foot, Z - .1), (0, peak - .55, Z - .1)], [(0, 1, 2)], TRIM)
    face = (V(0, 0, 0), V(1, 0, 0), V(0, 0, 1))
    slope = [(E, foot - .02), (0, peak + .35), (-E, foot - .02)]
    k.rim(slope, [(.62, Z - .1), (.62, Z + .08), (.5, Z + .12), (.42, Z + .34), (.3, Z + .38), (.24, Z + .8), (.12, Z + .9), (0, Z + .98), (-.02, Z - .1), (-.02, -6)], face, TRIM)
    k.add([(-E, foot, Z + .9), (0, peak + .36, Z + .9), (0, peak + .36, -7), (-E, foot, -7)], [(3, 2, 1, 0)], SLATE); k.add([(E, foot, Z + .9), (0, peak + .36, Z + .9), (0, peak + .36, -7), (E, foot, -7)], [(0, 1, 2, 3)], SLATE)
    long = math.hypot(E, peak + .35 - foot); tilt = math.atan2(peak + .37 - foot, E)
    for s in (-1, 1):
        for i in range(30):
            t = (i + .5) / 30 * (long - 1.6) + .8; k.box((s * (E - math.cos(tilt) * t), foot + math.sin(tilt) * t - .62, Z + .22), (.2, .2, .24), TRIM, 1, 'bt')
    # A wreath and a shield in the gable.
    for r, w, off in ((1.02, .13, .12), (.8, .05, .08)):
        k.rim([(math.cos(t) * r, foot + 1.32 + math.sin(t) * r) for t in np.linspace(0, math.tau, 41)[:-1]], [(w, Z - .1), (w * .6, Z - .1 + off), (-w * .6, Z - .1 + off), (-w, Z - .1)], face, BRONZE, closed=True)
    for s in (-1, 1):
        for i in range(9):  # long leaves lying out to the corners
            t = i / 9; x = s * (1.5 + t * 4.6); h = .5 * (1 - t) + .16; k.add([(x, foot + .22, Z - .08), (x + s * .5, foot + .22 + h * .3, Z + .1), (x + s * .75, foot + .22 + h, Z - .02), (x + s * .12, foot + .22 + h * .7, Z + .08)], [(0, 1, 2, 3)[::s]], TRIM)
    for x, y in ((0, peak + .3), (-E + .3, foot + .1), (E - .3, foot + .1)): k.box((x, y + .2, Z + .4), (.9, .5, .9), TRIM, 1); x and urn(k, x, y + .42, Z + .4, 1.2)  # none in the middle, it would stand before the clock

    wide, steps, tread = 10.6, 14, .37; deep = Z + 1.0
    k.patch((-wide, BASE, deep), (2 * wide, 0, 0), (0, 0, -deep), GRANITE, .5)
    for i in range(steps):
        y = BASE - BASE / steps * i; z = deep + tread * i
        k.patch((-wide, y - BASE / steps, z), (2 * wide, 0, 0), (0, BASE / steps, 0), GRANITE, .5); k.patch((-wide, y - BASE / steps, z + tread), (2 * wide, 0, 0), (0, 0, -tread), GRANITE, .5)
    for s in (-1, 1):
        x = s * (wide + .75)
        k.box((x, BASE / 2 + .1, deep / 2), (1.5, BASE + .2, deep), GRANITE, .6, 'ub'); k.box((x, BASE + .28, deep / 2), (1.66, .18, deep + .1), TRIM, .8, 'b')
        k.box((x, .72, deep + steps * tread * .5), (1.5, 1.44, steps * tread), GRANITE, .6, 'ub'); k.box((x, 1.53, deep + steps * tread * .5 + .04), (1.66, .18, steps * tread + .16), TRIM, .8, 'b')
    # ------------------------------------------------------------ the tower
    T, z, y = 3.55, -7.5, TOP + 1.6
    box = [(-T, z - T), (-T, z + T), (T, z + T), (T, z - T)]
    k.box((0, y + 1.5, z), (2 * T + .5, 3.0, 2 * T + .5), STONE, .55, 'btu'); k.sweep(up(BELT, y + 3.0), [(q[0] * 1.07, z + (q[1] - z) * 1.07) for q in box], TRIM, cell=.7); y0 = y + 3.3; y1 = y0 + 6.4
    for s, (a, b) in enumerate((((-T, z + T), (T, z + T)), ((T, z + T), (T, z - T)), ((-T, z - T), (-T, z + T)))):
        f = k.wall(a, b, y0, y1, [], STONE, .4)
        for c in (.55, 2 * T - .55): pilaster(k, f, c, y0, y1, .9, .22)
        dial(k, f, T, y0 + 3.35, 1.62)
        k.rim([(T + .8, y0 + .15), (T + .8, y0 + 1.1), (T - .8, y0 + 1.1), (T - .8, y0 + .15)], [(0, 0), (0, .08), (-.14, .1), (-.2, 0)], f, TRIM)
    k.sweep([(q * .8, h * .75 + y1) for q, h in CORNICE], box + [box[0]], TRIM, cell=.5)
    for a, b in (((-T, z + T), (T, z + T)),): teeth(k, a, b, y1 + .85, .24, .18, .17)
    y2 = y1 + 1.24; balustrade(k, [(-T - .1, z - T), (-T - .1, z + T + .1), (T + .1, z + T + .1), (T + .1, z - T)], y2, 3.6)
    for sx in (-1, 1): urn(k, sx * (T + .1), y2 + 1.22, z + T + .1, 1.1)
    # The bell stage: eight openings, a column between each.
    R = 2.55; k.lathe([(R + .5, 0), (R + .5, .9), (R + .3, 1.0), (R + .3, 1.15)], (0, y2, z), 40, TRIM); y3 = y2 + 1.15; tall = 4.3
    for i in range(8):
        a = (i + .5) / 8 * math.tau; column(k, math.sin(a) * (R + .02), y3, z + math.cos(a) * (R + .02), tall, .24, 0)
        a = i / 8 * math.tau; c, s = math.cos(a), math.sin(a); half = R * math.tan(math.pi / 8) - .2; f = (V(0, 0, z), V(c, 0, -s), V(s, 0, c)); inner = R - .35; bend = [(half * .62, 0), *[(math.cos(t) * half * .62, 2.6 + math.sin(t) * half * .62) for t in np.linspace(0, math.pi, 11)], (-half * .62, 0)]
        put = lambda q, h, off: f[0] + f[1] * q + Y * (y3 + h) + f[2] * off
        for (q0, h0), (q1, h1) in zip(bend, bend[1:]):
            edge0, edge1 = (max(-half, min(half, q0 * 1.62)), tall if h0 > 2.6 else h0), (max(-half, min(half, q1 * 1.62)), tall if h1 > 2.6 else h1)
            k.add([put(q0, h0, inner), put(*edge0, inner), put(*edge1, inner), put(q1, h1, inner)], [(0, 1, 2, 3)], STONE); k.add([put(q0, h0, inner), put(q1, h1, inner), put(q1, h1, inner - .5), put(q0, h0, inner - .5)], [(0, 1, 2, 3)], TRIM)
        k.add([put(q, h, inner - .5) for q, h in bend], [tuple(range(len(bend)))], GLASS, [(q / 2 + .5 + 40, h / 5 + 3) for q, h in bend])
        for h in np.arange(.25, 3.1, .33): k.box(put(0, h, inner - .3), (half * 1.2, .05, .24), WOOD, 2, '', a)
        k.rim([(q, h + y3) for q, h in bend], [(0, inner), (0, inner + .08), (-.12, inner + .1), (-.18, inner)], f, TRIM)
    y4 = y3 + tall; k.lathe([(R - .3, -.02), (R + .32, 0), (R + .32, .34), (R + .42, .4), (R + .42, .66), (R + .7, .72), (R + .86, .94), (R + .86, 1.02), (R + .3, 1.1), (R + .2, 1.5)], (0, y4, z), 48, TRIM)
    for i in range(40): a = i / 40 * math.tau; k.box((math.sin(a) * (R + .52), y4 + .58, z + math.cos(a) * (R + .52)), (.17, .16, .2), TRIM, 1, 'bt', a)
    dome = lambda t: (math.cos(t) * (R + .15), 1.45 + math.sin(t) * 3.1); k.lathe([dome(t) for t in np.linspace(0, 1.36, 14)], (0, y4, z), 40, COPPER)
    for i in range(8):
        a = (i + .5) / 8 * math.tau; line = [dome(t) for t in np.linspace(0, 1.36, 12)]; p = []
        for r, h in line:
            for e in (-.09, .09): p += [(math.sin(a) * (r + .1) + math.cos(a) * e, y4 + h + .04, z + math.cos(a) * (r + .1) - math.sin(a) * e)]
        k.add(p, [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(11)], COPPER, smooth=True)
    y5 = y4 + 4.4; k.lathe([(.8, 0), (.8, .3), (.62, .36), (.62, .5)], (0, y5, z), 20, COPPER)
    for i in range(6): a = i / 6 * math.tau; k.lathe([(.07, 0), (.07, 1.2)], (math.sin(a) * .5, y5 + .5, z + math.cos(a) * .5), 6, TRIM)
    k.lathe([(.3, 0), (.34, .5), (.3, 1.15)], (0, y5 + .5, z), 12, BULB); k.lathe([(.72, 1.7), (.74, 1.82), (.5, 2.1), (.2, 2.5), (.08, 3.0), (.05, 3.4), (.16, 3.5), (.18, 3.62), (.05, 3.74), (.03, 5.0), (0, 5.02)], (0, y5, z), 18, COPPER)
    return k


def door(k, frame, c, y, w, h):
    o, u, n = frame; r = w / 2; at = lambda s, t, off: o + u * s + Y * t + n * off; high = h - r
    outline = [(c + r, y)] + [(c + math.cos(t) * r, y + high + math.sin(t) * r) for t in np.linspace(0, math.pi, 17)] + [(c - r, y)]
    for (s0, t0), (s1, t1) in zip(outline, outline[1:]): k.add([at(s0, t0, 0), at(s1, t1, 0), at(s1, t1, -.9), at(s0, t0, -.9)], [(0, 1, 2, 3)], TRIM)
    fan = outline[1:-1]; k.add([at(s, t, -.8) for s, t in fan], [tuple(range(len(fan)))], GLASS, [((s - c) / w + .5, (t - y) / h + 1) for s, t in fan])
    # The doors stand open on a lit hall.
    k.add([at(c - r, y, -.86), at(c + r, y, -.86), at(c + r, y + high, -.86), at(c - r, y + high, -.86)], [(0, 1, 2, 3)], GLASS, [(60, 0), (61, 0), (61, 1), (60, 1)])
    for s in (-1, 1):
        k.box(at(c + s * (r - .34), y + high / 2, -.55), (.12, high, .74), WOOD, 1, 'u')
        for t in (.2, .5, .8): k.box(at(c + s * (r - .42), y + high * t, -.55), (.06, high * .22, .5), WOOD, 1)
    k.box(at(c, y + high, -.72), (w, .2, .2), TRIM, 1); k.rim(outline, [(0, 0), (0, .16), (-.16, .2), (-.42, .2), (-.52, .08), (-.52, 0)], frame, TRIM); k.box(at(c, y + h + .22, .18), (.5, .95, .42), TRIM, 1, 'b')
    # A fan of bars in the round window over the doors.
    fan_ = lambda t, q, side=0: at(c + math.cos(t) * q - math.sin(t) * side, y + high + math.sin(t) * q + math.cos(t) * side, -.76)
    for t in np.linspace(0, math.pi, 8)[1:-1]: k.add([fan_(t, r * .34, -.022), fan_(t, r, -.022), fan_(t, r, .022), fan_(t, r * .34, .022)], [(0, 1, 2, 3)], IRON)
    for a, b in zip(np.linspace(0, math.pi, 13), np.linspace(0, math.pi, 13)[1:]): k.add([fan_(a, r * .31), fan_(a, r * .36), fan_(b, r * .36), fan_(b, r * .31)], [(0, 1, 2, 3)], IRON)


def dial(k, frame, c, y, r):
    o, u, n = frame; circle = lambda q, m=48: [(c + math.cos(t) * q, y + math.sin(t) * q) for t in np.linspace(0, math.tau, m + 1)[:-1]]
    k.rim(circle(r), [(0, .05), (0, .2), (-.1, .26), (-.26, .26), (-.32, .16), (-.36, 0)], frame, TRIM, closed=True)
    face = circle(r); k.add([o + u * s + Y * t + n * .06 for s, t in face], [tuple(range(len(face)))], GLASS, [((s - c) / r / 2 + 80.5, (t - y) / r / 2 + .5) for s, t in face])
    k.box(o + u * c + Y * (y + r + .42) + n * .14, (.5, .6, .36), TRIM, 1, 'b', math.atan2(-u[2], u[0]))


if __name__ == '__main__':
    k = hall(); p, n, u, m, f = k.merged(); print(len(p), 'points', len(f), 'triangles', p.min(0), p.max(0))
