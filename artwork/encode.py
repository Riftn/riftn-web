from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
from PIL import Image

names = "wave clouds stardust sunset aurora blossom chrome galaxy lava lagoon gold neon-rain blue-glass eclipse matrix snowfall koi equalizer dunes fireflies opal outrun moonlight".split()
output = Path('public/today-bar/v2')
size = (1820, 240)
renderer = Path(__file__).with_name("render")
frames_count = 120

def render(index):
    name = names[index]
    still = output / (name + "-still.webp")
    loop = output / (name + ".webp")
    frames = []
    with subprocess.Popen([str(renderer), str(index), str(frames_count)], stdout=subprocess.PIPE) as process:
        for k in range(frames_count):
            data = process.stdout.read(size[0] * size[1] * 3)
            frames.append(Image.frombytes('RGB', size, data))
        assert process.wait() == 0
    frames[0].save(still, quality=94, method=5)
    frames[0].save(loop, format="WEBP", save_all=True, append_images=frames[1:],
                   duration=[67, 67, 66]*40, loop=0, quality=85, method=4)
    frames.clear()
    with Image.open(still) as poster, Image.open(loop) as motion:
        assert poster.size == motion.size == size
        assert motion.is_animated and motion.info["loop"] == 0
        motion.seek(motion.n_frames - 1)
        motion.load()
        assert motion.info["timestamp"] + motion.info["duration"] == 8000
        print(name, motion.size, motion.n_frames, loop.stat().st_size, flush=True)

with ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(render, range(len(names))))
assert len(list(output.glob("*.webp"))) == 46
