"""Grows the trees: a trunk with limbs, and sprays of maple leaves, each drawn with its ribs, its fold and the shade it gives.

    python3 trees.py <folder to write to>
"""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapes import V, Y

OUT = sys.argv[1]
rng = np.random.default_rng(5)

# ---------------------------------------------------------------- four sprays of maple leaves on one sheet
# Half a leaf from the tip to the stalk; the other half is its mirror. Then where the ribs run to.
HALF = ((0, 1), (.075, .8), (.19, .83), (.15, .63), (.2, .5), (.42, .66), (.44, .56), (.7, .62), (.6, .45), (.68, .36), (.44, .22), (.36, .12), (.52, .06), (.42, -.02), (.2, -.08), (.05, -.03))
RIBS = ((0, .96), (.62, .56), (-.62, .56), (.44, .03), (-.44, .03))
S = 256

def leaf(tone, own, curl):
    """One leaf seen from the front. Red and green carry its colour, blue carries how far it has turned, for the page to colour in."""
    at = lambda x, y: (S * (.5 + x * .46), S * (.66 - y * .6))
    wob = rng.normal(0, .022, (len(HALF) * 2, 2)); line = [at(x + a, y + b) for (x, y), (a, b) in zip(HALF + tuple((-x, y) for x, y in reversed(HALF)), wob)]
    shape = Image.new('L', (S, S), 0); ImageDraw.Draw(shape).polygon(line, fill=255); shape = shape.filter(ImageFilter.GaussianBlur(3)).point(lambda v: min(255, max(0, (v - 104) * 6)))
    ribs = Image.new('L', (S, S), 0); pen = ImageDraw.Draw(ribs)
    for x, y in RIBS:
        pen.line([at(0, 0), at(x, y)], fill=255, width=5)
        for t in (.35, .55, .75):
            for side in (-1, 1): a = math.atan2(y, x) + side * .7; pen.line([at(x * t, y * t), at(x * t + math.cos(a) * .2 * (1.1 - t), y * t + math.sin(a) * .2 * (1.1 - t))], fill=130, width=2)
    pen.line([at(0, 0), at(.03, -.42)], fill=255, width=6); stalk = Image.new('L', (S, S), 0); ImageDraw.Draw(stalk).line([at(0, .02), at(.03, -.42)], fill=255, width=6)
    r = np.asarray(ribs.filter(ImageFilter.GaussianBlur(1)), float) / 255; m = np.maximum(np.asarray(shape, float), np.asarray(stalk, float)) / 255
    x = (np.arange(S) / S - .5)[None]; y = (np.arange(S) / S - .5)[:, None]
    # One half leans to the light and the other away from it.
    light = tone * (1 + curl * np.tanh(x * 14)) * (1 - .28 * y) * (.93 + .14 * np.sin(x * 21 + own * 9) * np.sin(y * 17 + own * 5)) * (1 + .5 * r)
    rgb = np.stack([light * .50, light * .62, np.full_like(light, own)], -1); return Image.fromarray((np.dstack([rgb, m]).clip(0, 1) * 255).astype('uint8'), 'RGBA')

side = 1024; sheet = Image.new('RGBA', (side * 2, side * 2), (60, 74, 128, 0))
for c in range(4):
    rgb = np.zeros((side, side, 3), np.float32); rgb[:] = (.2, .25, .5); full = np.zeros((side, side), np.float32); waves = rng.uniform(0, math.tau, 3)
    # Twigs first, so the gaps between the leaves have something in them.
    twigs = Image.new('L', (side, side), 0); pen = ImageDraw.Draw(twigs)
    for i in range(6):
        a = i / 6 * math.tau + rng.normal(0, .3); p = np.array([side / 2, side / 2]); 
        for k in range(7): q = p + side * .052 * np.array([math.cos(a), math.sin(a)]); pen.line([tuple(p), tuple(q)], fill=255, width=10 - k); p = q; a += rng.normal(0, .25)
    t = np.asarray(twigs, np.float32) / 255; rgb[t > .5] = (.10, .085, .5); full = np.maximum(full, t)
    for tone, many, reach in ((.42, 62, .42), (.72, 56, .41), (1.05, 46, .38)):
        for way, far in zip(rng.uniform(0, math.tau, many), rng.uniform(0, 1, many) ** .6):
            far *= side * reach * (.84 + .1 * math.sin(way * 2 + waves[0]) + .1 * math.sin(way * 5 + waves[1])); long = int(side * rng.uniform(.13, .2))
            f = leaf(tone * rng.uniform(.72, 1.25), rng.uniform(.1, .95), rng.uniform(-.3, .3)); f = f.resize((max(8, int(long * rng.uniform(.45, 1))), long), Image.LANCZOS)
            # Tips hang outward, and a little down.
            a = way + rng.normal(0, .7); f = f.rotate(math.degrees(math.atan2(-math.sin(a) - .3, math.cos(a))) - 90, expand=True, resample=Image.BICUBIC)
            x = int(min(max(side / 2 + math.cos(way) * far - f.width / 2, 10), side - f.width - 34)); y = int(min(max(side / 2 + math.sin(way) * far - f.height / 2, 10), side - f.height - 34)); f = np.asarray(f, np.float32) / 255
            # Each lies in front of those before it and takes some of their light.
            shade = np.asarray(Image.fromarray((np.pad(f[..., 3], 24) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255; px, py = max(x - 24, 0), max(y - 10, 0); shade = shade[py - (y - 10):, px - (x - 24):]; h, w = min(shade.shape[0], side - py), min(shade.shape[1], side - px)
            rgb[py:py + h, px:px + w, :2] *= 1 - .5 * shade[:h, :w, None]
            h, w = f.shape[:2]; m = f[..., 3:]; box = rgb[y:y + h, x:x + w]; box += (f[..., :3] - box) * m; old = full[y:y + h, x:x + w]; full[y:y + h, x:x + w] = old + (1 - old) * f[..., 3]
    sheet.paste(Image.fromarray((np.dstack([rgb, full]).clip(0, 1) * 255).astype('uint8'), 'RGBA'), (c % 2 * side, c // 2 * side))
a = np.asarray(sheet).astype(np.float32); solid = a[..., 3:] / 255
# Spread the leaves under the clear parts, or every leaf gets a dark edge from far away.
def halve(v): return (v[::2, ::2] + v[1::2, ::2] + v[::2, 1::2] + v[1::2, 1::2]) / 4
s = halve(solid); c = halve(a[..., :3] * solid) / np.maximum(s, 1e-3); mean = (a[..., :3] * solid).sum((0, 1)) / solid.sum(); k = np.clip(s * 4, 0, 1); c = c * k + mean * (1 - k)
Image.fromarray(np.dstack([c, s * 255]).clip(0, 255).astype('uint8'), 'RGBA').save(f'{OUT}/leaves.png')


rng = np.random.default_rng(12)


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
    ends = np.linspace(radius, radius * (.62 if depth < 2 else .3), steps + 1); low = (0, .25, .42, .6, .8, *range(1, steps + 1)) if depth == 0 else range(steps + 1)  # rings close together at the foot, where the page draws the roots
    tube(out, [line[int(t)] + (line[min(int(t) + 1, steps)] - line[int(t)]) * (t % 1) for t in low], np.interp(low, range(steps + 1), ends), 15 if depth == 0 else 6 if depth == 1 else 4)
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
            # The crown as a whole is an egg standing on its flat end. What sticks out of it is drawn in, but for a few loose sprays.
            whole = c - middle; out_by = np.linalg.norm(whole / (1, 1.12 if whole[1] > 0 else .7, 1)) / reach; loose = rng.random() < .07
            if out_by > .82 and not loose: c = middle + whole * (.82 + (out_by - .82) * .3) / out_by
            if loose: c = heads[head] + (c - heads[head]) * rng.uniform(1.1, 1.4)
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
