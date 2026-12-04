from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
from PIL import Image

names = "wave clouds stardust sunset aurora blossom chrome galaxy lava lagoon gold neon-rain blue-glass eclipse matrix snowfall koi equalizer dunes fireflies opal outrun moonlight".split()
output = Path('public/today-bar/v3')
output.mkdir(exist_ok=True)
focal = [805,1028,906,1028,1010,480,890,1028,890,920,1030,1015,871,1028,900,904,688,949,1028,905,932,1028,1028]
size = (1820, 240)
renderer = Path(__file__).with_name("render")
frames_count = 120

def render(index):
    name = names[index]
    x = focal[index]
    frames = []
    with subprocess.Popen([str(renderer), str(index), str(frames_count)], stdout=subprocess.PIPE) as process:
        for k in range(frames_count):
            data = process.stdout.read(size[0] * size[1] * 3)
            frames.append(Image.frombytes('RGB', size, data))
        assert process.wait() == 0
    tile = output / (name + '-tile.webp')
    frames[0].crop((x-480, 0, x+480, 240)).resize((720, 180), Image.Resampling.LANCZOS).save(tile, quality=88, method=5)
    with Image.open(tile) as preview:
        assert preview.size == (720, 180)
        preview.load()
    for suffix, dims in [('icon', (180, 180)), ('3x', (1092, 144)), ('4x', (1456, 192))]:
        loop = output / (name + '-' + suffix + '.webp')
        box = (x-120, 0, x+120, 240) if suffix == 'icon' else None
        scaled = [frame.resize(dims, Image.Resampling.LANCZOS, box=box) for frame in frames]
        scaled[0].save(loop, format="WEBP", save_all=True, append_images=scaled[1:],
                       duration=[67, 67, 66]*40, loop=0, quality=82, method=4)
        scaled.clear()
        with Image.open(loop) as motion:
            assert motion.size == dims
            assert motion.is_animated and motion.info["loop"] == 0
            motion.seek(motion.n_frames - 1)
            motion.load()
            assert motion.info["timestamp"] + motion.info["duration"] == 8000
            print(name, suffix, motion.n_frames, loop.stat().st_size, tile.stat().st_size, flush=True)

with ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(render, range(len(names))))
assert len(list(output.glob("*.webp"))) == 92
