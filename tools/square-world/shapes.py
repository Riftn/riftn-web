"""Small kit for building stone things out of numbers. Metres, y up, +z towards whoever is looking."""
import math
import numpy as np

STONE, TRIM, GRANITE, SLATE, COPPER, IRON, GLASS, WOOD, BRONZE, BULB, GRASS = range(11)
V = lambda *c: np.array(c, float)
Y = V(0, 1, 0)


class Kit:
    def __init__(self):
        self.parts = []  # points, triangles, material, uv or None, smooth

    def add(self, points, faces, mat, uv=None, smooth=False):
        tris = []
        for f in faces:
            for i in range(1, len(f) - 1): tris.append((f[0], f[i], f[i + 1]))
        self.parts.append((np.asarray(points, float), np.asarray(tris, int), mat, None if uv is None else np.asarray(uv, float), smooth))

    def patch(self, o, u, v, mat, cell=.8, uv=False):
        """A flat piece from corner o along u and v, cut finely enough to hold the light."""
        o, u, v = map(lambda a: np.asarray(a, float), (o, u, v))
        nu, nv = (max(1, math.ceil(np.linalg.norm(a) / cell)) for a in (u, v))
        p = [o + u * i / nu + v * j / nv for j in range(nv + 1) for i in range(nu + 1)]
        w = [(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)] if uv else None
        self.add(p, [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)], mat, w)

    def box(self, c, s, mat, cell=1.2, skip='', turn=0):
        """c is the middle, s the size. skip leaves out faces nobody sees: b(ack) u(nder) t(op) l r f."""
        x, y, z = np.asarray(s, float) / 2; ca, sa = math.cos(turn), math.sin(turn)
        r = lambda a: V(a[0] * ca + a[2] * sa, a[1], -a[0] * sa + a[2] * ca); c = np.asarray(c, float)
        for name, o, u, v in (('f', (-x, -y, z), (2 * x, 0, 0), (0, 2 * y, 0)), ('b', (x, -y, -z), (-2 * x, 0, 0), (0, 2 * y, 0)), ('r', (x, -y, z), (0, 0, -2 * z), (0, 2 * y, 0)),
                              ('l', (-x, -y, -z), (0, 0, 2 * z), (0, 2 * y, 0)), ('t', (-x, y, z), (2 * x, 0, 0), (0, 0, -2 * z)), ('u', (-x, -y, -z), (2 * x, 0, 0), (0, 0, 2 * z))):
            if name not in skip: self.patch(c + r(o), r(u), r(v), mat, cell)

    def lathe(self, profile, at, seg, mat, dent=None, smooth=True, turn=0):
        """Spins (radius, height) pairs round an upright line. dent(angle) scales the radius, for flutes."""
        p, uv = [], []
        for r, y in profile:
            for i in range(seg + 1):
                a = i / seg * math.tau + turn; q = r * (dent(a) if dent else 1)
                p.append((at[0] + math.sin(a) * q, at[1] + y, at[2] + math.cos(a) * q)); uv.append((a * max(r, .2), y))
        n = seg + 1
        self.add(p, [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(len(profile) - 1) for i in range(seg)], mat, uv, smooth)

    def sweep(self, section, path, mat, closed=False, cell=1.0, smooth=False):
        """Runs a moulding, given as (out, height) pairs, along a line of (x, z) corners. Out is to the right of the way it runs."""
        path = [np.asarray(p, float) for p in path]; n = len(path); ways = []
        for i in range(n if closed else n - 1): d = path[(i + 1) % n] - path[i]; ways.append(d / np.linalg.norm(d))
        side = lambda d: V(-d[1], d[0])
        mitre = []
        for i in range(n):
            a = ways[i - 1] if closed or i else ways[0]; b = ways[i % len(ways)] if closed or i < n - 1 else ways[-1]
            m = side(a) + side(b); m /= max(1e-6, m @ m) / 2; mitre.append(m)
        for i in range(len(ways)):
            j = (i + 1) % n; a, b = path[i], path[j]; steps = max(1, math.ceil(np.linalg.norm(b - a) / cell)); p = []
            for k in range(steps + 1):
                t = k / steps
                for out, y in section: q = (a + mitre[i] * out) * (1 - t) + (b + mitre[j] * out) * t; p.append((q[0], y, q[1]))
            m = len(section)
            self.add(p, [(k * m + s, (k + 1) * m + s, (k + 1) * m + s + 1, k * m + s + 1) for k in range(steps) for s in range(m - 1)], mat, None, smooth)

    def rim(self, outline, section, frame, mat, closed=False):
        """A moulding round an opening. outline is (along, up) pairs on the wall, section (away from the opening, off the wall)."""
        o, u, n = frame; pts = [np.asarray(p, float) for p in outline]; k = len(pts); ways = []
        for i in range(k if closed else k - 1): d = pts[(i + 1) % k] - pts[i]; ways.append(d / max(np.linalg.norm(d), 1e-9))
        p = []
        for i in range(k):
            a = ways[i - 1] if closed or i else ways[0]; b = ways[i % len(ways)] if closed or i < k - 1 else ways[-1]
            m = V(-a[1], a[0]) + V(-b[1], b[0]); m /= max(1e-6, m @ m) / 2
            for away, off in section: q = pts[i] + m * away; p.append(o + u * q[0] + Y * q[1] + n * off)
        m = len(section)
        self.add(p, [(i * m + s, i * m + s + 1, ((i + 1) % k) * m + s + 1, ((i + 1) % k) * m + s) for i in range(k if closed else k - 1) for s in range(m - 1)], mat)

    def wall(self, a, b, y0, y1, holes, mat, cell=.55):
        """A wall from a to b (x, z), seen from its right hand side, with holes cut out: (middle along, bottom, width, height, arched)."""
        a, b = np.asarray(a, float), np.asarray(b, float); long = np.linalg.norm(b - a); u = V((b - a)[0], 0, (b - a)[1]) / long; o = V(a[0], 0, a[1]); n = np.cross(u, Y)
        marks = lambda lo, hi, more: sorted({round(m, 4) for m in [lo, hi, *more]})
        def fine(line):
            out = []
            for p, q in zip(line, line[1:]): k = max(1, math.ceil((q - p) / cell)); out += [p + (q - p) * i / k for i in range(k)]
            return out + [line[-1]]
        us = fine(marks(0, long, [e for c, _, w, _, _ in holes for e in (c - w / 2, c + w / 2)])); vs = fine(marks(y0, y1, [e for _, y, _, h, _ in holes for e in (y, y + h)]))
        points = [o + u * s + Y * t for t in vs for s in us]; k = len(us); faces = []
        for j in range(len(vs) - 1):
            for i in range(k - 1):
                s, t = (us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2
                if not any(abs(s - c) < w / 2 and y < t < y + h for c, y, w, h, _ in holes): faces.append((j * k + i, j * k + i + 1, (j + 1) * k + i + 1, (j + 1) * k + i))
        self.add(points, faces, mat)
        for c, y, w, h, arched in holes:
            if not arched: continue
            r = w / 2; bend = [(c + math.cos(t) * r, y + h - r + math.sin(t) * r) for t in np.linspace(math.pi, 0, 17)]
            for (s0, t0), (s1, t1) in zip(bend, bend[1:]): self.add([o + u * s0 + Y * t0, o + u * s1 + Y * t1, o + u * s1 + Y * (y + h), o + u * s0 + Y * (y + h)], [(0, 1, 2, 3)], mat)
        return o, u, n

    def merged(self, crease=38):
        """Everything as one mesh: points with normals, uv, material, and triangles."""
        P, N, U, M, F = [], [], [], [], []; base = 0; limit = math.cos(math.radians(crease))
        for p, t, mat, uv, smooth in self.parts:
            if not len(t): continue
            c = p[t]; n = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]); area = np.linalg.norm(n, axis=1); keep = area > 1e-9; t, n = t[keep], n[keep]; unit = n / area[keep][:, None]
            if smooth:
                key = np.round(p * 2000).astype(int); _, same = np.unique(key, axis=0, return_inverse=True); same = same.reshape(-1); sums = np.zeros((same.max() + 1, 3)); around = {}
                for f, tri in enumerate(t):
                    for v in tri: around.setdefault(same[v], []).append(f)
            q, qi = {}, []
            for f, tri in enumerate(t):
                for v in tri:
                    if smooth: s = [g for g in around[same[v]] if unit[g] @ unit[f] > limit]; m = n[s].sum(0); m /= np.linalg.norm(m)
                    else: m = unit[f]
                    if uv is None:  # the texture is laid on from whichever side the face looks to
                        x, y, z = p[v]; ax = np.abs(unit[f]); w = (x, -z) if ax[1] > .7 else (x, y) if ax[2] >= ax[0] else (z, y)
                    else: w = uv[v]
                    k = (int(v), *np.round(m, 2), *np.round(w, 3))
                    if k not in q: q[k] = len(q); P.append(p[v]); N.append(m); U.append(w); M.append(mat)
                    qi.append(base + q[k])
            F += qi; base += len(q)
        return np.array(P), np.array(N), np.array(U), np.array(M), np.array(F).reshape(-1, 3)
