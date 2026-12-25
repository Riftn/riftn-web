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
    clump = Image.new('RGBA', (side, side), (44, 58, 26, 0)); waves = rng.uniform(0, math.tau, 3)
    # One loose spray: full in the middle, thinner towards a ragged rim, so that one clump runs into the next without an outline.
    for light, many, reach in ((.4, 120, .43), (.68, 110, .41), (1.02, 85, .37)):
        for way, far in zip(rng.uniform(0, math.tau, many), rng.uniform(.0, 1, many) ** .62):
            far *= side * reach * (.8 + .12 * math.sin(way * 2 + waves[0]) + .1 * math.sin(way * 5 + waves[1]) + .06 * math.sin(way * 11 + waves[2])); x, y = side / 2 + math.cos(way) * far, side / 2 + math.sin(way) * far
            f = fronds[rng.integers(2)]; long = int(side * rng.uniform(.075, .135)); f = f.resize((long, max(4, long * f.height // f.width)), Image.LANCZOS)
            f = ImageEnhance.Brightness(f).enhance(light * rng.uniform(.75, 1.2)); a = way + rng.normal(0, .8)
            # Leaves hang outward, and a little down.
            f = f.rotate(math.degrees(math.atan2(-math.sin(a) - .25, math.cos(a))) + rng.uniform(-30, 30), expand=True, resample=Image.BICUBIC)
            x, y = min(max(x - f.width / 2, 8), side - f.width - 8), min(max(y - f.height / 2, 8), side - f.height - 8); clump.alpha_composite(f, (int(x), int(y)))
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
    # A crown is a dozen heads of leaves, not one ball. Each is round by itself, and dark where it meets the next.
    heads = tips[rng.choice(len(tips), 13, replace=False)]
    for _ in range(12): mine = np.linalg.norm(tips[:, None] - heads[None], axis=2).argmin(1); heads = np.array([tips[mine == i].mean(0) if (mine == i).any() else heads[i] for i in range(len(heads))])
    # A twig out on its own joins the nearest head.
    heads = heads[np.bincount(mine, minlength=len(heads)) > 3]; mine = np.linalg.norm(tips[:, None] - heads[None], axis=2).argmin(1); tips = np.array([heads[i] + (t - heads[i]) * min(1, 1.25 / max(np.linalg.norm(t - heads[i]), .01)) for t, i in zip(tips, mine)])
    size = np.array([np.linalg.norm(tips[mine == i] - heads[i], axis=1).mean() * .9 + .75 if (mine == i).any() else 1 for i in range(len(heads))]); spots, ways, cards = [], [], []
    for t, head in zip(tips, mine):
        for _ in range(10):
            c = t + rng.normal(0, .55, 3); n = c - heads[head]; far = np.linalg.norm(n); n = n / far; c = heads[head] + n * size[head] * np.clip(far / size[head], .5, 1) * (1, .82, 1)
            whole = c - middle; whole = whole / np.linalg.norm(whole); n = n * .7 + whole * .4 + Y * .1; spots.append(c); ways.append(n / np.linalg.norm(n))
    spots, ways = np.array(spots), np.array(ways)
    for c, n in zip(spots, ways):
        # How much air there is in front of it.
        to = spots - c; far = np.linalg.norm(to, axis=1) + 1e-6; near = far < 2.6; full = (np.clip((to[near] @ n) / far[near], 0, 1) * (1 - far[near] / 2.6)).sum()
        look = n + rng.normal(0, .5, 3); look /= np.linalg.norm(look)
        s = np.cross(look, Y + rng.normal(0, .35, 3)); s /= np.linalg.norm(s); u = np.cross(s, look); w = rng.uniform(.5, .74); cards.append([c, s * w, u * w, n, full, int(rng.integers(4))])
    full = np.array([card[4] for card in cards]); low, high = np.percentile(full, (6, 88))
    for card in cards: card[4] = float(np.clip(1 - (card[4] - low) / (high - low), 0, 1)) ** 1.3
    order = rng.permutation(len(cards)); cards = [cards[i] for i in order]
    kinds.append(dict(p=np.round(out['p'], 3).tolist(), n=np.round(out['n'], 2).tolist(), u=np.round(out['u'], 3).tolist(), f=np.array(out['f']).tolist(), g=np.array(out['g']).tolist(), middle=middle.round(2).tolist(), reach=round(float(reach), 2),
        cards=[[*np.round(np.concatenate(c[:4]), 3).tolist(), round(c[4], 2), c[5]] for c in cards], bulbs=np.round(np.array(bulbs)[rng.permutation(len(bulbs))[:220]], 2).tolist()))
    print('tree', variant, len(out['f']), len(out['g']), 'triangles', len(cards), 'clumps', 'top', round(float(tips[:, 1].max()), 1), 'reach', round(float(reach), 1), len(bulbs))
json.dump(kinds, open(f'{OUT}/trees.json', 'w'))
