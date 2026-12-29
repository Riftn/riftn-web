"""Draws the link pictures in public/og and the guide banners in public/media.

    python3 tools/share-cards/render.py cards.txt public/og [name ...]

One layout for every card: logo top left, a plain headline, one line under it,
the page address at the foot and one large object or picture on the right.
Headline letters are solid white. Nothing is blurred, faded or drawn too small
to read in a phone chat.
"""
import base64, html, io, os, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE = pathlib.Path(__file__).resolve().parent
KIT = ROOT / 'public/brand-kit'
SILK = ['bg-01', 'bg-03', 'bg-05', 'bg-07', 'bg-10', 'bg-12', 'bg-14', 'bg-20', 'bg-22', 'bg-27']
DARK = {'card', 'sparkle', 'sparkles-duo', 'play', 'chart-pie', 'suitcase', 'thumbs-up', 'gamepad'}


def uri(data, kind):
    return f'data:image/{kind};base64,' + base64.b64encode(data).decode()


def icon(name, cache={}):
    if name not in cache:
        im = Image.open(KIT / f'icons/{name}.png').convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox())
        im.thumbnail((1000, 1000), Image.LANCZOS)
        out = io.BytesIO(); im.save(out, 'PNG')
        cache[name] = (uri(out.getvalue(), 'png'), im.width / im.height)
    return cache[name]


def picture(spec):
    crop = focus = None
    if spec.endswith('~'):
        spec, focus = spec[:-1], 'soft'
    elif '#' in spec:
        spec, crop = spec.split('#')
        crop = crop or 'whole'
    elif '@' in spec:
        spec, focus = spec.split('@')
    im = Image.open(ROOT / spec).convert('RGB')
    if crop and crop != 'whole':
        x, y, w, h = map(int, crop.split(','))
        im = im.crop((x, y, x + w, y + h))
    out = io.BytesIO(); im.save(out, 'JPEG', quality=95)
    kind = 'panel' if crop else 'soft' if focus == 'soft' else 'pic'
    fx, fy = focus.split(',') if focus and kind == 'pic' else ('50', '50')
    return uri(out.getvalue(), 'jpeg'), im.width / im.height, fx, fy, kind


CSS = '''*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#060607;overflow:hidden;font-family:Manrope;color:#fff}
.card{position:relative;width:1200px;height:630px;overflow:hidden;background:#060607}
.silk{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5;-webkit-mask:linear-gradient(90deg,transparent 20%,#000 75%)}
.silk.whole{-webkit-mask:none;opacity:.6}
.light{position:absolute;right:-140px;top:-120px;width:960px;height:870px;background:radial-gradient(closest-side,rgba(255,255,255,.27),rgba(255,255,255,.1) 45%,transparent)}
.art{position:absolute;filter:drop-shadow(0 34px 34px rgba(0,0,0,.6))}.lift{filter:brightness(1.4) contrast(1.05) drop-shadow(0 34px 34px rgba(0,0,0,.6))}
.pic{position:absolute;right:0;top:0;height:630px;width:760px;object-fit:cover;-webkit-mask:linear-gradient(90deg,transparent,#000 42%)}
.panel{position:absolute;border-radius:24px;object-fit:cover;box-shadow:0 30px 70px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.16)}
.soft{position:absolute;mix-blend-mode:lighten;-webkit-mask:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent),linear-gradient(transparent,#000 12%,#000 88%,transparent);-webkit-mask-composite:source-in}
.logo{position:absolute;left:64px;top:58px;height:46px}.copy{position:absolute;left:64px;bottom:136px;width:556px}
h1{font-weight:700;letter-spacing:-.04em;line-height:1.02;text-wrap:balance;margin-left:-.04em}
p{font-weight:500;font-size:29px;line-height:1.32;color:#d2d3da;margin-top:24px;letter-spacing:-.01em;text-wrap:pretty}
.url{position:absolute;left:64px;bottom:58px;font-weight:700;font-size:25px;color:#fff;letter-spacing:-.01em}
.scene{position:absolute;inset:0;width:1200px;height:630px;object-fit:cover}.mark{position:absolute;left:40px;top:30px;height:42px}.where{position:absolute;right:40px;top:35px;font-weight:700;font-size:25px;letter-spacing:-.01em}
.brand{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.brand img{height:150px}.brand p{font-size:40px;color:#fff;margin-top:44px;font-weight:500}'''


def page(n, head, line, url, art):
    silk = uri((KIT / f'bg/{SILK[n % len(SILK)]}.jpg').read_bytes(), 'jpeg')
    logo = uri((KIT / 'brand/riftn-logo-white.png').read_bytes(), 'png')
    if art.endswith('!'):
        # The place itself, edge to edge, with the logo and the address in its sky.
        scene = picture(art[:-1])[0]
        return f'<div class="card"><img class="scene" src="{scene}"><img class="mark" src="{logo}"><div class="where">riftn.com/{html.escape(url.strip("/"))}</div></div>'
    if not head:
        return f'<div class="card"><img class="silk whole" src="{silk}"><div class="brand"><img src="{logo}"><p>{html.escape(line)}</p></div></div>'
    if '/' in art:
        src, ratio, fx, fy, kind = picture(art)
        if kind != 'pic':
            w = min(480, 470 * ratio); h = w / ratio
            hero = f'<img class="{kind}" src="{src}" style="width:{w}px;height:{h}px;right:{64 + (480 - w) / 2}px;top:{(630 - h) / 2}px">'
        else:
            hero = f'<img class="pic" src="{src}" style="object-position:{fx}% {fy}%">'
    else:
        src, ratio = icon(art)
        w = min(500, 480 * ratio); h = w / ratio
        hero = f'<img class="art{" lift" if art in DARK else ""}" src="{src}" style="width:{w}px;height:{h}px;right:{60 + (500 - w) / 2}px;top:{(630 - h) / 2}px">'
    foot = f'<div class="url">riftn.com/{html.escape(url.strip('/'))}</div>'.replace('com/<', 'com<') if url else ''
    return f'''<div class="card"><img class="silk" src="{silk}"><div class="light"></div>{hero}<img class="logo" src="{logo}">
<div class="copy"><h1>{html.escape(head)}</h1>{f'<p>{html.escape(line)}</p>' if line else ''}</div>{foot}</div>'''


FIT = '''() => { const h=document.querySelector('h1'); if(!h) return; const p=document.querySelector('p');
 const lines=(e)=>Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight));
 let s=104; for(;s>50;s-=2){h.style.fontSize=s+'px'; if(h.scrollWidth<=h.clientWidth+2 && lines(h)<=3 && h.offsetHeight+(p?p.offsetHeight:0)<=316) break;} return s }'''


def main(spec, out, only):
    rows = [[c.strip() for c in l.split('|')] for l in pathlib.Path(spec).read_text().splitlines() if l.strip() and not l.startswith('#')]
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    fonts = ''.join(f"@font-face{{font-family:Manrope;font-weight:{w};src:url(data:font/ttf;base64,{base64.b64encode((KIT / f'font/manrope-{w}.ttf').read_bytes()).decode()})}}" for w in (500, 700))
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME'))
        tab = browser.new_page(viewport={'width': 1200, 'height': 630})
        tab.set_content(f'<style>{fonts}{CSS}</style><main></main>')
        for n, (name, head, line, url, art) in enumerate(rows):
            if only and name not in only:
                continue
            tab.evaluate("async (h)=>{const m=document.querySelector('main');m.innerHTML=h;await document.fonts.ready;await Promise.all([...m.querySelectorAll('img')].map(i=>i.decode()))}", page(n, head, line, url, art))
            size = tab.evaluate(FIT)
            if size and size <= 50:
                print('headline too long:', name)
            shot = tab.screenshot()
            im = Image.open(io.BytesIO(shot)).convert('RGB')
            if name == 'riftn-share':
                im.save(out / f'{name}.png', optimize=True)
            else:
                im.save(out / f'{name}.jpg', quality=90, optimize=True, progressive=True)
        browser.close()


main(sys.argv[1], sys.argv[2], sys.argv[3:])
