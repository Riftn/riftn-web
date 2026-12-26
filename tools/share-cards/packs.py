"""Draw public/packs/<slug>/card.png: the still picture a ready-made pack shows on its share card.

    python3 tools/share-cards/packs.py packs.json

packs.json is a list of {slug, kind, items: [path under public/]} in the pack's own order. The card
renderer cannot read animated WebP, so these are drawn once here. A member's own pack needs no file.
"""
import json
import pathlib
import sys
from PIL import Image

PUBLIC = pathlib.Path(__file__).resolve().parents[2] / 'public'
W, H = 460, 440
GRID = {'emoji': (3, 3, 140), 'sticker': (2, 2, 206), 'gif': (1, 2, 380)}


def still(path):
    """The fullest frame: an animation often starts empty."""
    im = Image.open(path)
    best, most = None, -1
    for number in range(getattr(im, 'n_frames', 1)):
        im.seek(number)
        frame = im.convert('RGBA')
        seen = sum(n * count for n, count in enumerate(frame.getchannel('A').resize((32, 32)).histogram()))
        if seen > most:
            best, most = frame.copy(), seen
    return best


for pack in json.loads(pathlib.Path(sys.argv[1]).read_text()):
    cols, rows, size = GRID[pack['kind']]
    sheet = Image.new('RGBA', (W, H))
    for n, item in enumerate(pack['items'][:cols * rows]):
        im = still(PUBLIC / item)
        scale = min(size / im.width, size / im.height)
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        cx, cy = W * (2 * (n % cols) + 1) // (2 * cols), H * (2 * (n // cols) + 1) // (2 * rows)
        sheet.alpha_composite(im, (cx - im.width // 2, cy - im.height // 2))
    out = PUBLIC / 'packs' / pack['slug'] / 'card.png'
    out.parent.mkdir(exist_ok=True)
    sheet.save(out, optimize=True)
    print(out.relative_to(PUBLIC), out.stat().st_size)
