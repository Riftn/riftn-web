from pathlib import Path
from PIL import Image, ImageFilter
import shutil, subprocess
here=Path(__file__).resolve().parent
dest=Path("public/today-bar/v2")
dest.mkdir(parents=True,exist_ok=True)
names="wave clouds stardust sunset aurora blossom chrome galaxy lava lagoon gold neon-rain blue-glass eclipse matrix snowfall koi equalizer dunes fireflies opal outrun moonlight".split()
size=(1456,192)
for idx,name in enumerate(names):
    src=Path("public/today-bar/v1")/(name+".webp")
    out=dest/(name+".webp")
    poster=dest/(name+"-still.webp")
    if name=="sunset":
        shutil.copyfile(here/"sunset.webp",out)
        with Image.open(out) as sun:
            sun.convert("RGB").save(poster,quality=94,method=5)
    else:
        with Image.open(src) as source:
            proc=subprocess.Popen([str(here/"render"),str(idx),str(source.n_frames)],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
            frames=[]
            delays=[]
            for k in range(source.n_frames):
                source.seek(k)
                frame=source.convert("RGB")
                delays.append(source.info["duration"])
                base=frame.resize(size,Image.Resampling.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2.25,percent=58,threshold=3))
                proc.stdin.write(base.tobytes())
                proc.stdin.flush()
                raw=proc.stdout.read(size[0]*size[1]*3)
                assert len(raw)==size[0]*size[1]*3
                frames.append(Image.frombytes("RGB",size,raw))
            proc.stdin.close()
            assert proc.wait(timeout=10)==0
            frames[0].save(poster,quality=94,method=5)
            frames[0].save(out,format="WEBP",save_all=True,append_images=frames[1:],duration=delays,loop=0,quality=83,method=4)
            frames.clear()
    with Image.open(poster) as still,Image.open(out) as check:
        assert still.size==check.size==size and check.is_animated and check.info["loop"]==0
        check.seek(check.n_frames-1)
        check.load()
        assert check.info["timestamp"]+check.info["duration"]==8000
        print(name,check.size,check.n_frames,out.stat().st_size,flush=True)
assert len(list(dest.glob("*.webp")))==46
