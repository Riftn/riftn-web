"""Grows the trees: a trunk with limbs, and clumps of leaves painted from photographed ones.

    python3 trees.py <folder with the downloads> <folder to write to>
"""
import json, math, sys
import numpy as np
from PIL import Image, ImageEnhance
from shapes import V, Y

SOURCE, OUT = sys.argv[1:3]
rng = np.random.default_rng(12)

# ---------------------------------------------------------------- four clumps of leaves on one sheet
leaf = Image.open(f'{SOURCE}/jacaranda_tree/textures/jacaranda_tree_leaves_diff_1k.jpg').convert('RGB')
raw = np.asarray(leaf).astype(float); mask = np.clip((raw.max(-1) - 34) / 46, 0, 1); leaf.putalpha(Image.fromarray((mask * 255).astype('uint8')))
k = 1024 / 330; fronds = [leaf.crop(tuple(int(v * k) for v in b)) for b in ((52, 4, 330, 158), (78, 192, 330, 330))]; fronds[1] = fronds[1].transpose(Image.FLIP_LEFT_RIGHT)
side = 1024; sheet = Image.new('RGBA', (side * 2, side * 2), (44, 58, 26, 0))
for c in range(4):
    clump = Image.new('RGBA', (side, side), (44, 58, 26, 0))
    # A handful of twigs, each with its own leaves, so that no two edges are alike.
    twigs = [(a, side * r) for a, r in zip(rng.uniform(0, math.tau, 13), np.sqrt(rng.uniform(.02, 1, 13)) * .35)]
    for light, many, more in ((.42, 9, 1.1), (.7, 9, 1), (1.02, 7, .85)):
        for way, out in twigs:
            tx, ty = side / 2 + math.cos(way) * out, side / 2 + math.sin(way) * out; tone = light * rng.uniform(.82, 1.12)
            for i in range(many):
                f = fronds[rng.integers(2)]; long = int(side * rng.uniform(.1, .17) * more); f = f.resize((long, max(4, long * f.height // f.width)), Image.LANCZOS)
                f = ImageEnhance.Brightness(f).enhance(tone * rng.uniform(.85, 1.15)); a = way + rng.normal(0, 1.15); r = side * rng.uniform(.0, .13)
                # Leaves hang outward along their twig, and a little down.
                f = f.rotate(math.degrees(math.atan2(-math.sin(a) - .25, math.cos(a))) + rng.uniform(-30, 30), expand=True, resample=Image.BICUBIC)
                x, y = tx + math.cos(a) * r - f.width / 2, ty + math.sin(a) * r - f.height / 2
                x, y = min(max(x, 8), side - f.width - 8), min(max(y, 8), side - f.height - 8); clump.alpha_composite(f, (int(x), int(y)))
    sheet.paste(clump, (c % 2 * side, c // 2 * side))
small = sheet.resize((1024, 1024), Image.LANCZOS); a = np.asarray(small).astype(float)
# Spread the green under the clear parts, or every leaf gets a dark edge from far away.
solid = a[..., 3:] / 255; mean = (a[..., :3] * solid).sum((0, 1)) / solid.sum(); a[..., :3] = a[..., :3] * np.clip(solid * 3, 0, 1) + mean * (1 - np.clip(solid * 3, 0, 1)); Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').save(f'{OUT}/leaves.png')


def tube(out, line, radii, seg):
    line = np.array(line); base = len(out['p']); run = 0
    for i, (p, r) in enumerate(zip(line, radii)):
        d = line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]; d /= np.linalg.norm(d); s = np.cross(d, V(.31, .2, .93)); s /= np.linalg.norm(s); t = np.cross(d, s); run += np.linalg.norm(p - line[i - 1]) if i else 0
        for j in range(seg + 1): a = j / seg * math.tau; n = s * math.cos(a) + t * math.sin(a); out['p'].append(p + n * r); out['n'].append(n); out['u'].append((j / seg * max(1, round(radii[0] * 6)), run / 1.6))
    for i in range(len(line) - 1):
        for j in range(seg): q = base + i * (seg + 1) + j; out['f' if seg > 4 else 'g'] += [(q, q + seg + 1, q + 1), (q + 1, q + seg + 1, q + seg + 2)]


def limb(out, tips, bulbs, start, way, long, radius, depth):
    steps = 5 if depth < 2 else 3; p = np.array(start, float); d = np.array(way, float); line = [p.copy()]
    for i in range(steps): d = d + rng.normal(0, .13, 3) + Y * (.1 if depth else .02); d /= np.linalg.norm(d); p = p + d * long / steps; line.append(p.copy())
    ends = np.linspace(radius, radius * (.62 if depth < 2 else .3), steps + 1); tube(out, line, ends, 9 if depth == 0 else 6 if depth == 1 else 4)
    for i in range(int(long * (16 if depth else 22))):
        t = rng.random() * steps; j = int(t); a = i * 1.9; q = line[j] + (line[j + 1] - line[j]) * (t - j); s = np.cross(d, V(.3, .2, .9)); s /= np.linalg.norm(s); bulbs.append(q + (s * math.cos(a) + np.cross(d, s) * math.sin(a)) * (radius + .05))
    if depth == 3: tips.append(p); return
    many = (5, 3, 3)[depth]; turn = rng.random() * math.tau
    for i in range(many):
        a = turn + i / many * math.tau + rng.normal(0, .22); lean = (.78, .72, .8)[depth] * rng.uniform(.8, 1.15); s = np.cross(d, V(.3, .2, .9)); s /= np.linalg.norm(s); t = np.cross(d, s)
        limb(out, tips, bulbs, p if i else line[-2], d * math.cos(lean) + (s * math.cos(a) + t * math.sin(a)) * math.sin(lean), long * (.8, .68, .66)[depth] * rng.uniform(.82, 1.12), radius * (.5, .55, .5)[depth], depth + 1)
    if depth: tips.append(line[-2])


kinds = []
for variant in range(2):
    out = dict(p=[], n=[], u=[], f=[], g=[])  # f: trunk and great limbs, g: the thin ones the leaves nearly hide
    tips, bulbs = [], []; limb(out, tips, bulbs, (0, -.15, 0), (0, 1, 0), 2.7, .24, 0)
    tips = np.array(tips); middle = np.array([tips[:, 0].mean(), tips[:, 1].mean() - .5, tips[:, 2].mean()]); reach = np.percentile(np.linalg.norm(tips - middle, axis=1), 90)
    cards = []
    for t in tips:
        for _ in range(10):
            c = t + rng.normal(0, .5, 3); n = c - middle; far = np.linalg.norm(n) / reach; n = n / np.linalg.norm(n); c = middle + n * reach * min(far, 1 + .4 * (1 - math.exp((1 - far) / .4))) if far > 1 else c  # no clump floats off by itself
            look = n + rng.normal(0, .5, 3); look /= np.linalg.norm(look)
            s = np.cross(look, Y + rng.normal(0, .35, 3)); s /= np.linalg.norm(s); u = np.cross(s, look); w = rng.uniform(.5, .74); cards.append((c, s * w, u * w, n, min(1, far) ** 1.4, int(rng.integers(4))))
    order = rng.permutation(len(cards)); cards = [cards[i] for i in order]
    kinds.append(dict(p=np.round(out['p'], 3).tolist(), n=np.round(out['n'], 2).tolist(), u=np.round(out['u'], 3).tolist(), f=np.array(out['f']).tolist(), g=np.array(out['g']).tolist(), middle=middle.round(2).tolist(), reach=round(float(reach), 2),
        cards=[[*np.round(np.concatenate(c[:4]), 3).tolist(), round(c[4], 2), c[5]] for c in cards], bulbs=np.round(np.array(bulbs)[rng.permutation(len(bulbs))[:220]], 2).tolist()))
    print('tree', variant, len(out['f']), len(out['g']), 'triangles', len(cards), 'clumps', 'top', round(float(tips[:, 1].max()), 1), 'reach', round(float(reach), 1), len(bulbs))
json.dump(kinds, open(f'{OUT}/trees.json', 'w'))
