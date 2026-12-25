"""Turns the evening sky photograph into ours: later, bluer, and with nothing but colour near the ground.

    python3 sky.py <the_sky_is_on_fire_4k.exr> <folder to write to>
"""
import sys
import bpy, numpy as np
from PIL import Image

SOURCE, OUT = sys.argv[1:3]; W, H = 4096, 2048
def load(path): im = bpy.data.images.load(path); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy()
sky = load(SOURCE)[:H // 2]
high = (1 - (np.arange(H // 2) + .5) / (H // 2))[:, None, None] * 90  # degrees up
# A street lamp stands in the west. The sky beside it goes over it.
soft = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); x = np.arange(W)
over = (soft((x - 640) / 260) * soft((1290 - x) / 260))[None, :, None] * soft((52 - high) / 22); sky = sky * (1 - over) + np.roll(sky, -700, 1) * over
# Houses and hills stand below fourteen degrees. The colour just above them is carried down in their place.
row = lambda d: int((1 - d / 90) * H / 2); wide = np.stack([np.convolve(np.tile(sky[row(24):row(17)].mean(0)[:, i], 3), np.hanning(1500) / np.hanning(1500).sum(), 'same')[W:2 * W] for i in range(3)], -1)[None]
low = soft((high - 13.5) / 7); sky = sky * low + wide * (1 + .5 * np.exp(-high / 4)) * (1 - low)
lum = sky @ np.array([.25, .6, .15]); fire = np.clip((sky[..., 0] / (sky[..., 2] + .01) - 1.0) / 1.2, 0, 1)[..., None]
night = np.array([.05, .085, .23]) * (.3 + .7 * np.exp(-high / 30)); ours = sky * np.array([.12, .1, .17]) * (1 - fire) * .5 + night * lum[..., None] * .6 + sky * np.array([.4, .19, .095]) * fire
ours = np.roll(ours, W // 2 - int(W * .665), 1)  # the sunset goes behind the town hall, a little to the left
turn = (np.arange(W) / W - .5)[None, :, None] * 360; ours += np.array([.85, .3, .09]) * np.exp(-(turn / 38) ** 2 - high / 9) + np.array([.1, .05, .1]) * np.exp(-high / 14)
ours *= np.array([.4, .56, .72]) * (1 - fire) + np.array([1.0, .82, .5]) * fire; out = np.concatenate([ours, np.repeat(ours[-1:] * .4, H // 2, 0)]); im = bpy.data.images.new('sky', W, H, float_buffer=True); im.pixels.foreach_set(np.concatenate([out[::-1], np.ones((H, W, 1))], -1).astype(np.float32).ravel()); im.file_format = 'OPEN_EXR'; im.filepath_raw = f'{OUT}/sky.exr'; im.save()
# The page gets the upper half, square rooted so that the dark part keeps its steps.
Image.fromarray((np.sqrt(np.clip(ours / 2, 0, 1)) * 255 + np.random.default_rng(1).random(ours.shape) * .9).astype(np.uint8)).save(f'{OUT}/sky.png')
print('sky', ours.mean((0, 1)).round(4), np.percentile(ours, 99.9).round(3))
